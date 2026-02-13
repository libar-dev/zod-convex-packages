# ADR 002: Branded Types for Compile-Time Safety

## Status

Implemented

## Context

String-based identifiers lack semantic meaning in TypeScript, leading to subtle bugs where semantically different strings are accidentally mixed.

### Problem Statement

Before branded types, all IDs and paths were plain strings:

```typescript
// Before: All strings - easy to mix up
function registerCodec(id: string): string { ... }
function findCodec(id: string): Codec | undefined { ... }
function emitWarning(path: string, depth: number): void { ... }

// Dangerous: Can accidentally pass wrong string type
const codecId = registerCodec('date-codec');
emitWarning(codecId, 5); // ❌ Should be a path, not a codec ID!
// TypeScript allows this - no compile error

const validatorPath = 'user.email';
findCodec(validatorPath); // ❌ Should be a codec ID, not a path!
// TypeScript allows this - no compile error
```

**Real-world failure mode:**
```typescript
// Registry uses string IDs
const codecRegistry = new Map<string, Codec>();

// Later in code...
const userId = '12345';
const codecId = 'date-codec';

// Accidentally use wrong ID
codecRegistry.set(userId, dateCodec); // ❌ Wrong ID type!
// Compiles fine, fails at runtime
```

### Impact

- **Silent Bugs** - Wrong string types passed without compile errors
- **Poor Maintainability** - Hard to track which strings mean what
- **Weak Refactoring** - Can't safely rename or restructure string types
- **No IDE Support** - No autocomplete or type narrowing for string meanings

## Decision

Adopt branded types for all semantically distinct string and number identifiers using TypeScript's branded type pattern.

### Branded Type Pattern

```typescript
// src/types/branded.ts

// Brand types with unique symbols
export type CodecId = string & { __brand: 'CodecId' };
export type ValidatorPath = string & { __brand: 'ValidatorPath' };
export type SchemaDepth = number & { __brand: 'SchemaDepth' };

// Type-safe constructor functions
export const asCodecId = (id: string): CodecId => id as CodecId;
export const asValidatorPath = (path: string): ValidatorPath => path as ValidatorPath;
export const asSchemaDepth = (depth: number): SchemaDepth => depth as SchemaDepth;

// Unwrap functions for runtime use
export const unwrapCodecId = (id: CodecId): string => id as string;
export const unwrapValidatorPath = (path: ValidatorPath): string => path as string;
export const unwrapSchemaDepth = (depth: SchemaDepth): number => depth as number;
```

### Brand Enforcement

The `__brand` property exists **only at compile time** and is erased during TypeScript compilation:

```typescript
// Compile time (TypeScript sees)
type CodecId = string & { __brand: 'CodecId' };

// Runtime (JavaScript sees)
// Just a string - no __brand property exists
```

This provides **zero-cost type safety** - full compile-time checking with no runtime overhead.

### Implementation

**Files Created:**
- `src/types/branded.ts` - Branded type definitions and helpers

**Files Modified:**
- `src/registry.ts` - Use `CodecId` for codec management
- `src/types/errors.ts` - Use `ValidatorPath` in error types
- `src/mapping.ts` - Use `SchemaDepth` for depth tracking
- `src/index.ts` - Export branded types and helpers

## Consequences

### Positive

**1. Compile-Time Safety**

```typescript
// Before (plain strings)
function registerCodec(id: string): string { ... }
const codecId = registerCodec('date-codec');
emitWarning(codecId, 5); // ❌ Compiles but wrong!

// After (branded types)
function registerCodec(id: string): CodecId { ... }
const codecId = registerCodec('date-codec');
emitWarning(codecId, 5); // ✅ Type error!
// Error: Argument of type 'CodecId' is not assignable to parameter of type 'ValidatorPath'
```

**2. Self-Documenting Code**

```typescript
// Before: What kind of string?
function getCodec(id: string): Codec | undefined

// After: Clear semantic meaning
function getCodecById(id: CodecId): Codec | undefined
```

**3. Better IDE Support**

```typescript
// Autocomplete shows: CodecId (not just string)
// Hover reveals: string & { __brand: 'CodecId' }
// Type narrowing works correctly in conditionals
```

**4. Zero Runtime Cost**

- No JavaScript code generated for brands
- No runtime type checking overhead
- Same performance as plain strings/numbers
- Bundle size unchanged

**5. Refactoring Safety**

```typescript
// Can rename CodecId → RegistryKey safely
// TypeScript catches all usages
// String literals would be missed

// Find all CodecId usages: IDE search works
// Impossible with plain strings
```

**6. Prevents String Mixing Bugs**

```typescript
// Registry implementation
const codecRegistry = new Map<CodecId, BaseCodec>();

// Can't accidentally use wrong ID type
const userId = '12345'; // Plain string
codecRegistry.set(userId, codec); // ✅ Type error!

// Must explicitly brand
const codecId = asCodecId('date-codec');
codecRegistry.set(codecId, codec); // ✅ Works
```

### Negative

**1. Explicit Conversion Required**

```typescript
// Must convert from plain strings
const id: string = 'my-codec';
const codecId = asCodecId(id); // Explicit conversion needed
```

**Mitigation:** Helper functions make conversion easy and self-documenting

**2. Slight Verbosity**

```typescript
// Before
return 'date-codec';

// After
return asCodecId('date-codec');
```

**Mitigation:** Type safety benefit outweighs minimal verbosity

**3. Learning Curve**

Developers unfamiliar with branded types need to understand:
- Why explicit conversion is needed
- How brands provide safety
- When to unwrap for runtime use

**Mitigation:**
- Clear documentation with examples
- Helper functions with descriptive names
- JSDoc comments on all branded types

## Examples

### Example 1: Codec Registry Management

```typescript
import {
  registerBaseCodec,
  unregisterCodec,
  getCodecById,
  getAllCodecIds,
  type BaseCodec,
  type CodecId,
} from '@libar-dev/zod-convex-core';

// Register codec with auto-generated ID
const codecId = registerBaseCodec({
  check: (schema) => schema instanceof z.ZodDate,
  toValidator: () => v.float64(),
  fromConvex: (value) => new Date(value),
  toConvex: (value) => value.getTime(),
}); // Returns: CodecId

// Can't pass wrong type
const userId = '12345';
getCodecById(userId); // ✅ Type error!
getCodecById(codecId); // ✅ Works

// Later: Remove codec safely
const removed = unregisterCodec(codecId);
console.log(removed); // true

// List all codecs
const allIds: CodecId[] = getAllCodecIds();
```

### Example 2: Error Handling with ValidatorPath

```typescript
import {
  createConversionError,
  asValidatorPath,
  type ConversionError,
  type ValidatorPath,
} from '@libar-dev/zod-convex-core';

// Create error with type-safe path
const error = createConversionError('DEPTH_LIMIT_EXCEEDED', {
  message: 'Maximum depth exceeded',
  zodType: 'object',
  location: asValidatorPath('user.preferences.notifications.email'),
  depth: 17,
});

// Can't mix path with other string types
const codecId = asCodecId('date-codec');
createConversionError('UNSUPPORTED_TYPE', {
  message: 'Error',
  zodType: 'transform',
  location: codecId, // ✅ Type error! CodecId not assignable to ValidatorPath
});
```

### Example 3: Schema Depth Tracking

```typescript
import { asSchemaDepth, type SchemaDepth } from '@libar-dev/zod-convex-core';

function zodToConvexInternal(
  schema: z.ZodTypeAny,
  options?: ZodToConvexOptions,
  location?: ValidatorPath,
  depth: SchemaDepth = asSchemaDepth(0)
): GenericValidator {
  const maxDepth = options?.maxDepth ?? 16;

  // Branded SchemaDepth ensures type safety
  if (depth >= maxDepth) {
    emitWarning(options, {
      type: 'depth_limit_exceeded',
      message: `Depth ${depth} exceeded`,
      zodType: 'object',
      depth, // Type-safe: depth is SchemaDepth
    });
  }

  // Recursive call with branded depth
  return zodToConvexInternal(
    innerSchema,
    options,
    location,
    asSchemaDepth(depth + 1) // Explicit conversion
  );
}
```

### Example 4: Type-Safe Error Creation

```typescript
// Error types use ValidatorPath for location
export type ConversionError = {
  __brand: 'ConversionError';
  code: ConversionErrorCode;
  message: string;
  zodType: string;
  location?: ValidatorPath; // ← Branded type
  depth?: number;
};

// Factory function enforces type safety
export const createConversionError = (
  code: ConversionErrorCode,
  params: Omit<ConversionError, '__brand' | 'code'>
): ConversionError => ({
  __brand: 'ConversionError' as const,
  code,
  ...params,
});

// Usage
const error = createConversionError('FALLBACK_TO_ANY', {
  message: 'Transform has no registered codec',
  zodType: 'transform',
  location: asValidatorPath('user.data'), // Must be ValidatorPath
});
```

## Alternatives Considered

### Alternative 1: Enums for IDs

```typescript
enum CodecIdType {
  DATE = 'date-codec',
  BIGINT = 'bigint-codec',
}
```

**Rejected because:**
- Can't add IDs dynamically (registerBaseCodec wouldn't work)
- Requires pre-declaring all possible IDs
- No type safety for custom user IDs
- Brittle for extensible systems

### Alternative 2: Wrapper Classes

```typescript
class CodecId {
  constructor(private readonly value: string) {}
  toString(): string { return this.value; }
}
```

**Rejected because:**
- Runtime overhead (object allocation)
- Larger bundle size
- Performance cost for simple ID operations
- Adds complexity without significant benefit

### Alternative 3: Symbol-Based Branding

```typescript
const CODEC_ID_BRAND = Symbol('CodecId');
type CodecId = string & { [CODEC_ID_BRAND]: true };
```

**Rejected because:**
- More complex than `__brand` pattern
- Less readable error messages
- No practical advantage over `__brand`
- Industry standard is `__brand` (simpler)

### Alternative 4: Validation Functions

```typescript
function isCodecId(value: unknown): value is CodecId {
  return typeof value === 'string' && isValidCodecId(value);
}
```

**Rejected because:**
- Runtime validation overhead
- Requires maintaining validation logic
- Can't prevent mixing at compile time
- Branded types provide compile-time safety with zero runtime cost

## Migration Path

### For Existing Code (Backward Compatible)

No breaking changes - internal types enhanced, public API unchanged:

```typescript
// Basic usage (backward compatible)
const codecId = registerBaseCodec(codec); // Returns CodecId
unregisterCodec(codecId); // Type-safe CodecId

// Enhanced type safety with branded types
const safeCodecId: CodecId = asCodecId('date-codec');

// 100% backward compatible
```

### For New Code (Best Practices)

Use branded types for maximum safety:

```typescript
import {
  asCodecId,
  asValidatorPath,
  asSchemaDepth,
  type CodecId,
  type ValidatorPath,
  type SchemaDepth,
} from '@libar-dev/zod-convex-core';

// ✅ Best: Use branded types in signatures
function processCodec(id: CodecId): void { ... }
function validatePath(path: ValidatorPath): void { ... }

// ✅ Good: Convert at boundaries
const rawId = 'my-codec';
const codecId = asCodecId(rawId);
processCodec(codecId);

// ⚠️ Avoid: Don't use plain strings for branded values
function processCodec(id: string): void { ... } // Less safe
```

## References

- **TypeScript Handbook:** [Branded Types Pattern](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)
- **Effective TypeScript:** Item 37 - Use Brands to Make Nominal Types
- **Main Project:** `@libar-dev/core` package uses same branded type pattern for consistency

## Related ADRs

- [ADR 001: Const Type Parameters](./001-const-type-parameters.md) - Literal type preservation
- [ADR 003: Validation Schema Pattern](./003-validation-schema-pattern.md) - Structural vs business rules

---

**Decision Date:** 2025-01-17
**Contributors:** Claude Code (AI), Libar AI Team
**Status:** Implemented
