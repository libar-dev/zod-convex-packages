# Architecture & Two-Stage Conversion

## Overview

The generator uses a **two-stage conversion approach** that guarantees perfect parity with runtime behavior while eliminating Zod from the production bundle.

## The Memory Problem

Convex enforces a **64MB memory limit** during deployment and runtime. When using Zod at runtime:

| Component | Memory Usage |
|-----------|--------------|
| Table schemas | ~27MB |
| Function arguments | ~18MB |
| Complex unions | ~10MB |
| Shared validators | ~7MB |
| **Total** | ~62MB of 64MB limit |

This leaves only ~2MB for business logic, preventing schema growth.

## Two-Stage Conversion

```
┌─────────────────────────────────────────────────────────────────────┐
│ Stage 1: Runtime Conversion (build-time)                            │
│                                                                     │
│   Zod Schema  ──────►  @libar-dev/zod-convex-core  ──────►  Runtime │
│   (source)              zodToConvex()                      Validator│
└──────────────────────────────────────────────────────────┬──────────┘
                                                           │
┌──────────────────────────────────────────────────────────▼──────────┐
│ Stage 2: Code Serialization                                         │
│                                                                     │
│   Runtime Validator  ──────►  Introspection  ──────►  TypeScript    │
│   (in-memory)                 .kind, .fields          Source Code   │
└─────────────────────────────────────────────────────────────────────┘
```

### Stage 1: Runtime Conversion

Uses `@libar-dev/zod-convex-core` to convert Zod schemas to Convex validators:

```typescript
import { zodToConvex } from '@libar-dev/zod-convex-core';

// Same conversion that would happen at runtime
const runtimeValidator = zodToConvex(zodSchema);
```

**Why this matters**: The same battle-tested conversion code runs at build-time, guaranteeing identical behavior.

### Stage 2: Code Serialization

Introspects the runtime validator object and serializes to TypeScript:

```typescript
// Convex validators are fully introspectable
const kind = validator.kind;       // 'string', 'object', 'union', etc.
const fields = validator.fields;   // For objects
const members = validator.members; // For unions
const element = validator.element; // For arrays

// Serialize to TypeScript code
const code = serializeValidator(validator);
```

## Why Not AST Parsing?

Direct AST parsing of Zod schemas fails for complex types:

**Problems with AST approach**:
- Zod uses private APIs that change between versions
- Complex types (`z.record`, discriminated unions) have hidden implementation details
- Optional/nullable semantics are complex to parse from source
- Requires reimplementing all Zod conversion logic
- Brittle across Zod version updates

**Two-stage advantages**:
- Uses the **same conversion** the app would use at runtime
- Leverages **battle-tested** zod-convex-core package
- Guarantees **100% parity** with runtime behavior
- Handles **all Zod types** without exceptions
- **Zero maintenance** - benefits from package updates automatically

## Memory Impact

**Before (Runtime Zod)**:
```typescript
// convex/schema.ts - bundles Zod at runtime!
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { UsersTableSchema } from '../src/table-schemas/users';

export default defineSchema({
  users: defineTable(zodToConvex(UsersTableSchema)), // ~62MB
});
```

**After (Build-Time Generation)**:
```typescript
// convex/schema.ts - pure Convex validators
import { usersFields, usersEnums } from './generatedValidators/users';

export default defineSchema({
  users: defineTable({ ...usersFields, ...usersEnums }), // ~10-15MB
});
```

**Results**:
- Table schemas: 90% reduction (27MB → 3MB)
- Complete system: 75-83% reduction (62MB → 10-15MB)

## Nested Structure Extraction

### TS2589 Prevention

The `zodToConvex()` function uses 4 levels of recursive conditional types. When validators contain deeply nested inline structures (depth 3+), TypeScript's ~50 level type depth limit can be exceeded.

### Automatic Extraction

Objects/unions at depth ≥ `maxInlineDepth` are automatically extracted:

**Before (causes TS2589)**:
```typescript
export const reportFields = {
  config: v.object({
    dateRange: v.object({
      startDate: v.string(),
      endDate: v.string(),
      preset: v.optional(v.union(...)), // Depth 3+ triggers error
    }),
  }),
};
```

**After (auto-extracted)**:
```typescript
// Extracted validators (deepest-first)
export const reportConfigDateRangeFields = {
  startDate: v.string(),
  endDate: v.string(),
  preset: v.optional(v.union(...)),
};
export const reportConfigDateRangeObject = v.object(reportConfigDateRangeFields);

// Main schema references extracted validator
export const reportFields = {
  config: v.object({
    dateRange: reportConfigDateRangeObject,
  }),
};
```

### Extraction Configuration

| Option | Default | Description |
|--------|---------|-------------|
| `maxInlineDepth` | `2` | Maximum nesting before extraction |
| `extractUnions` | `true` | Extract deeply nested unions |
| `minFieldsForExtraction` | `3` | Minimum fields to trigger extraction |

**Profiles**:
```json
// Aggressive (fewer TS2589, more exports)
{ "maxInlineDepth": 1, "minFieldsForExtraction": 2 }

// Balanced (default)
{ "maxInlineDepth": 2, "minFieldsForExtraction": 3 }

// Conservative (minimal extraction)
{ "maxInlineDepth": 3, "extractUnions": false }
```

For complete TS2589 prevention patterns including usage guidelines, see **[TS2589 Usage Guide](ts2589-usage.md)**.

## Loader System

The generator uses a multi-loader strategy for TypeScript support:

| Priority | Loader | Description |
|----------|--------|-------------|
| 1 | **tsx** | Fastest, most reliable |
| 2 | **ts-node** | Battle-tested alternative |
| 3 | **esbuild** | Fast compilation |
| 4 | **swc** | Rust-based speed |
| 5 | **node-native** | Fallback (JS only) |

### Auto-Detection

```typescript
// TSX environment
process.env.TSX → Uses tsx loader

// ts-node environment
process.env.TS_NODE_VERSION → Uses ts-node loader

// Otherwise tries loaders in priority order
```

### Manual Selection

```bash
npx zod-convex-gen --loader tsx
npx zod-convex-gen --loader esbuild
```

## File Generation

### Output Structure

For each schema, the generator produces:

```typescript
// Field definitions
export const usersFields = { ... };

// Enum fields (separated)
export const usersEnums = { ... };

// Composed validators
export const usersObject = v.object({ ...usersFields, ...usersEnums });
export const usersArray = v.array(usersObject);
export const usersRecord = v.record(v.string(), usersObject);
```

### Directory Preservation

When enabled (`preserveDirectoryStructure: true`), input structure is mirrored:

```
src/validation-schemas/users.ts    → convex/generatedValidators/validation-schemas/users.ts
src/table-schemas/users.ts         → convex/generatedValidators/users.ts
```

Kebab-case directories are converted to camelCase for Convex compatibility:
- `ai-chat/` → `aiChat/`
- `function-args/` → `functionArgs/`

### Manifest System

The generator maintains `.manifest.json` for tracking:

```json
{
  "version": "1.0",
  "files": [
    {
      "sourceFile": "src/table-schemas/users.ts",
      "outputFile": "users.ts",
      "schemas": ["users"]
    }
  ]
}
```

**Auto-cleanup**: When source files are deleted, stale outputs are removed automatically.
