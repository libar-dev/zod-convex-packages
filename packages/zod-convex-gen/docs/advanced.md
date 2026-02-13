# Advanced Features

## Auto-Composition

The generator automatically creates composed validators for every schema:

```typescript
// For schema "UserProfile"
export const userProfileFields = { ... };               // Field definitions
export const userProfileObject = v.object(userProfileFields);     // Object validator
export const userProfileArray = v.array(userProfileObject);        // Array validator
export const userProfileRecord = v.record(v.string(), userProfileObject); // Record validator
```

### Benefits

- Eliminates ~800 lines of manual composition boilerplate
- Prevents TS2589 type instantiation depth errors
- Consistent naming across all schemas
- Zero configuration required

### Usage

```typescript
import { userProfileArray } from '../generatedValidators/users';

export const listUsers = query({
  returns: userProfileArray,  // Pre-composed, no TS2589 errors
  handler: async (ctx) => {...}
});
```

## Manifest System

The generator maintains `.manifest.json` for source-to-output tracking:

```json
{
  "version": "1.0",
  "generatedAt": "2025-01-15T10:30:00.000Z",
  "config": {
    "input": ["src/table-schemas"],
    "output": "convex/generatedValidators"
  },
  "files": [
    {
      "sourceFile": "src/table-schemas/users.ts",
      "outputFile": "users.ts",
      "schemas": ["users"]
    }
  ]
}
```

### Auto-Cleanup

When source files are deleted, stale outputs are removed automatically:

```bash
# Delete source schema
rm src/table-schemas/oldFeature.ts

# Run generator - automatically removes orphaned validator
npx zod-convex-gen
# Output: 🗑️  Removed stale: oldFeature.ts
```

### Manual Stale Detection

```bash
# Find stale files
npx zod-convex-gen clean --stale

# Preview what would be deleted
npx zod-convex-gen clean --stale --dry-run

# Delete stale files
npx zod-convex-gen clean --stale --force
```

## Nested Structure Extraction

### Configuration

```json
{
  "maxInlineDepth": 2,
  "extractUnions": true,
  "minFieldsForExtraction": 3
}
```

### Decision Logic

1. **Depth Check**: If `currentDepth < maxInlineDepth` → Stay inline
2. **Union Flag**: If `kind === 'union' && !extractUnions` → Stay inline
3. **Size Check**: If `kind === 'object' && size < minFieldsForExtraction` → Stay inline
4. **Otherwise** → Extract

### Naming Convention

Extracted validators follow path-based PascalCase naming:

| Base Schema | Nested Path | Generated Name |
|-------------|-------------|----------------|
| `report` | `['config']` | `reportConfig` |
| `report` | `['config', 'dateRange']` | `reportConfigDateRange` |
| `data` | `['items', '0']` | `dataItemsItem0` |

### Configuration Profiles

```json
// Aggressive (fewer TS2589, more exports)
{ "maxInlineDepth": 1, "extractUnions": true, "minFieldsForExtraction": 2 }

// Balanced (default)
{ "maxInlineDepth": 2, "extractUnions": true, "minFieldsForExtraction": 3 }

// Conservative (minimal extraction)
{ "maxInlineDepth": 3, "extractUnions": false, "minFieldsForExtraction": 5 }
```

## Multiple Input Directories

Process schemas from multiple locations:

```json
{
  "input": [
    "src/table-schemas",
    "src/validation-schemas",
    "src/shared-schemas"
  ],
  "output": "convex/generatedValidators"
}
```

### Directory Structure Preservation

With `preserveDirectoryStructure: true` (default):

```
src/table-schemas/users.ts        → convex/generatedValidators/users.ts
src/validation-schemas/api.ts     → convex/generatedValidators/validation-schemas/api.ts
```

### Convex Path Compatibility

Kebab-case directories are auto-converted to camelCase:

| Source | Output |
|--------|--------|
| `ai-chat/` | `aiChat/` |
| `function-args/` | `functionArgs/` |
| `user-management/` | `userManagement/` |

## Single File Output

Generate all validators in one file:

```json
{
  "outputMode": "single"
}
```

Output: `convex/generatedValidators/index.ts` containing all schemas.

## Custom Table Name Transform

```json
{
  "tableNameTransform": "snake_case"
}
```

| Transform | Input | Output |
|-----------|-------|--------|
| `camelCase` | `UsersTableSchema` | `users` |
| `kebab-case` | `UserProfileTableSchema` | `user-profile` |
| `snake_case` | `UserProfileTableSchema` | `user_profile` |
| `none` | `UsersTableSchema` | `UsersTable` |

## Loader Configuration

### Explicit Selection

```bash
npx zod-convex-gen --loader esbuild
```

### Environment Detection

The generator auto-detects when running under specific loaders:

```typescript
process.env.TSX           // Uses tsx
process.env.TS_NODE_VERSION  // Uses ts-node
```

### Loader Installation

```bash
# Recommended
npm install --save-dev tsx

# Alternatives
npm install --save-dev ts-node
npm install --save-dev esbuild
npm install --save-dev @swc/core
```

## Verbosity Levels

| Level | Description |
|-------|-------------|
| `silent` | Errors only |
| `quiet` | Summary + warnings (default) |
| `normal` | All progress |
| `verbose` | Full diagnostic output |

```bash
npx zod-convex-gen --verbose
npx zod-convex-gen --errors-only  # silent mode
```

## Build Integration

### Pre-build Hook

```json
{
  "scripts": {
    "prebuild": "zod-convex-gen",
    "build": "convex build"
  }
}
```

### CI Validation

```bash
# Validate without writing
npx zod-convex-gen --dry-run

# Exit code 0 = valid, 1 = errors
```

### Git Hooks (lint-staged)

```json
{
  "lint-staged": {
    "src/table-schemas/**/*.ts": "zod-convex-gen"
  }
}
```

## Programmatic API

```typescript
import { ValidatorGenerator, loadConfig } from '@libar-dev/zod-convex-gen';

const config = await loadConfig({
  input: 'src/schemas',
  output: 'convex/validators',
});

const generator = new ValidatorGenerator({
  ...config,
  onProgress: (message) => console.log(message),
  onWarning: (message) => console.warn(message),
});

await generator.generate();
```

### Configuration Loading

```typescript
import { loadConfig, DEFAULT_CONFIG } from '@libar-dev/zod-convex-gen';

// Load from file with overrides
const config = await loadConfig(
  { input: 'custom/path' },  // CLI overrides
  'zod-convex-gen.json'       // Config file path
);

// Use defaults
console.log(DEFAULT_CONFIG.input);  // 'src/table-schemas'
```

### Serialization Utilities

```typescript
import {
  serializeValidator,
  serializeWithExtraction
} from '@libar-dev/zod-convex-gen';

// Serialize single validator
const code = serializeValidator(convexValidator);

// Serialize with automatic extraction
const { mainCode, extractions } = serializeWithExtraction(
  convexValidator,
  { maxInlineDepth: 2 }
);
```
