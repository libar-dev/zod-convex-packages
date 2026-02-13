# ADR 001: Const Type Parameters for Literal Type Preservation

## Status

Implemented

## Context

TypeScript's standard generic type parameters widen literal types during inference, causing developer experience issues in schema conversion.

### Problem Statement

When converting Zod schemas to Convex validators, literal types were being widened:

```typescript
// Before const generics
const schema = z.object({
  role: z.literal('admin'),
  status: z.enum(['active', 'inactive'] as const),
});

const validator = zodToConvex(schema);
// Inferred types:
// - role: string (widened from 'admin')
// - status: string (widened from 'active' | 'inactive')
```

This widening caused:
1. **Poor Autocomplete** - IDE couldn't suggest specific literal values
2. **Weaker Type Checking** - Accepted any string instead of specific values
3. **DX Degradation** - Lost precision in discriminated unions and enums

### Root Cause

Standard generic signatures without `const` allow TypeScript to widen literal types:

```typescript
// Standard generics (before)
function zodToConvex<Z extends z.ZodTypeAny>(schema: Z): ...
```

TypeScript infers `Z` as the base type (`ZodString`, `ZodEnum`, etc.) rather than preserving the specific literal values in the schema definition.

## Decision

Adopt const type parameters (TypeScript 5.0+) for all conversion functions to preserve literal types through the conversion pipeline.

### Implementation

```typescript
// Enhanced signatures with const generics
export function zodToConvex<const Z extends z.ZodTypeAny | ZodValidator>(
  zod: Z,
  options?: ZodToConvexOptions
): ...

export function zodToConvexFields<const Z extends ZodValidator | z.ZodRawShape>(
  zod: Z,
  options?: ZodToConvexOptions
): ...
```

The `const` modifier instructs TypeScript to:
- Preserve exact literal types in schema definitions
- Maintain discriminated union precision
- Keep enum values as literal unions instead of widening to `string`

### Files Modified

- `src/mapping.ts` - Added `const` to `zodToConvex()` and `zodToConvexFields()` signatures
  - Line 1219: `export function zodToConvex<const Z extends ...>`
  - Line 1319: `export function zodToConvexFields<const Z extends ...>`

## Consequences

### Positive

**1. Improved Autocomplete**
```typescript
const RoleSchema = z.object({
  role: z.literal('admin'),
  permissions: z.enum(['read', 'write', 'delete'] as const),
});

const validator = zodToConvex(RoleSchema);
// Now autocomplete suggests: 'admin' (not string)
// permissions: 'read' | 'write' | 'delete' (not string)
```

**2. Stricter Type Checking**
```typescript
// Before: Accepts any string
type Inferred = z.infer<typeof schema>;
const user: Inferred = { role: 'invalid' }; // No error

// After: Rejects invalid literals
const user: Inferred = { role: 'invalid' }; // Type error!
const user: Inferred = { role: 'admin' };    // OK
```

**3. Better Discriminated Union Support**
```typescript
const EventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('click'), x: z.number() }),
  z.object({ type: z.literal('keypress'), key: z.string() }),
]);

const validator = zodToConvex(EventSchema);
// TypeScript now narrows correctly based on 'type' discriminator
```

**4. Zero Runtime Cost**
- `const` is a compile-time directive only
- No additional JavaScript code generated
- No performance impact

**5. Backward Compatible**
- Existing code continues to work
- Type inference automatically improves
- No API changes required

### Negative

**1. TypeScript Version Requirement**
- Requires TypeScript 5.0+ (released March 2023)
- Already a documented peer dependency: `"typescript": ">=5.5.0"`
- **Mitigation:** TypeScript 5.0 widely adopted (2+ years old)

**2. Slight Type Complexity Increase**
- Generic signatures slightly more complex
- Type errors may be more verbose in edge cases
- **Mitigation:** Better DX outweighs complexity cost

**3. Narrower Type Inference**
- Some generic utilities may need explicit type parameters
- Rare edge cases where widening was desired
- **Mitigation:** Can still widen explicitly with type assertions if needed

## Examples

### Example 1: Literal Preservation in Schemas

```typescript
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { z } from 'zod';

// Define schema with specific literals
const UserSchema = z.object({
  role: z.literal('admin'),
  status: z.enum(['active', 'inactive', 'suspended'] as const),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

const validator = zodToConvex(UserSchema);

// Before const generics:
// - role: string
// - status: string
// - level: number

// After const generics:
// - role: 'admin'
// - status: 'active' | 'inactive' | 'suspended'
// - level: 1 | 2 | 3

// IDE autocomplete now suggests exact values
```

### Example 2: Discriminated Union Narrowing

```typescript
const PaymentSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('card'),
    cardNumber: z.string(),
    cvv: z.string(),
  }),
  z.object({
    method: z.literal('paypal'),
    email: z.string(),
  }),
  z.object({
    method: z.literal('crypto'),
    walletAddress: z.string(),
  }),
]);

const validator = zodToConvex(PaymentSchema);

// TypeScript now correctly narrows based on 'method' field:
function processPayment(payment: z.infer<typeof PaymentSchema>) {
  if (payment.method === 'card') {
    // TypeScript knows: payment.cardNumber exists
    console.log(payment.cardNumber); // ✓ No error
  } else if (payment.method === 'paypal') {
    // TypeScript knows: payment.email exists
    console.log(payment.email); // ✓ No error
  }
}
```

### Example 3: Enum Value Preservation

```typescript
const PrioritySchema = z.object({
  level: z.enum(['low', 'medium', 'high', 'urgent']),
});

const validator = zodToConvex(PrioritySchema);

// Before: level typed as string
// After: level typed as 'low' | 'medium' | 'high' | 'urgent'

// Enables exhaustive switch checks:
function handlePriority(priority: z.infer<typeof PrioritySchema>) {
  switch (priority.level) {
    case 'low':
      return 1;
    case 'medium':
      return 2;
    case 'high':
      return 3;
    case 'urgent':
      return 4;
    // TypeScript ensures all cases handled (no default needed)
  }
}
```

### Example 4: Hybrid Table Pattern with Better Inference

```typescript
import { defineTable } from 'convex/server';
import { v } from 'convex/values';

const UserBaseSchema = z.object({
  name: z.string(),
  email: z.string().email(),
});

export const users = defineTable({
  ...zodToConvexFields(UserBaseSchema.shape),

  // Literal types preserved in Zod fields
  accountType: v.union(
    v.literal('free'),
    v.literal('pro'),
    v.literal('enterprise')
  ),
});

// TypeScript infers exact literal types for accountType
```

## Alternatives Considered

### Alternative 1: Manual Type Assertions

**Approach:** Require users to assert literal types manually

```typescript
const schema = z.object({
  role: z.literal('admin' as const),
});
```

**Rejected because:**
- Burdens users with boilerplate
- Easy to forget `as const`
- Defeats purpose of inference

### Alternative 2: Type Utilities

**Approach:** Provide utility types for manual literal preservation

```typescript
type PreserveLiterals<T> = ...;
const validator = zodToConvex(schema) as PreserveLiterals<typeof schema>;
```

**Rejected because:**
- Requires manual intervention
- Complex utility type implementation
- Brittle across Zod versions

### Alternative 3: Separate Functions

**Approach:** Provide `zodToConvexStrict()` alongside standard version

```typescript
const validator1 = zodToConvex(schema);      // Standard (widened)
const validator2 = zodToConvexStrict(schema); // Preserves literals
```

**Rejected because:**
- API fragmentation
- Confusion about which to use
- `const` provides same benefit without API split

## Migration Path

### For Existing Code (Automatic Upgrade)

No changes required - existing code automatically benefits:

```typescript
// Existing code
const validator = zodToConvex(schema);

// With const generics:
// - Same code
// - Better type inference (automatic)
// - No breaking changes
```

### For New Code (Best Practices)

Follow these patterns to maximize const generics benefits:

```typescript
// ✅ Best: Use z.literal() for discriminators
const schema = z.object({
  type: z.literal('user'),
  status: z.enum(['active', 'inactive'] as const),
});

// ✅ Good: Discriminated unions with literals
const schema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), content: z.string() }),
  z.object({ kind: z.literal('image'), url: z.string() }),
]);

// ⚠️ Avoid: Runtime strings (literals won't be preserved)
const roleType = 'admin'; // Runtime value
const schema = z.object({
  role: z.literal(roleType), // Widened to string
});
```

## References

- **TypeScript 5.0 Release Notes:** [const type parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#const-type-parameters)
- **Zod v4 Discriminated Unions:** Enhanced with literal type preservation
- **Implementation PR:** Phase 1 - Foundation Enhancement

## Related ADRs

- [ADR 002: Branded Types](./002-branded-types.md) - Type safety without runtime cost
- [ADR 003: Validation Schema Pattern](./003-validation-schema-pattern.md) - Structural vs business rules

---

**Decision Date:** 2025-01-17
**Contributors:** Claude Code (AI), Libar AI Team
**Status:** Implemented
