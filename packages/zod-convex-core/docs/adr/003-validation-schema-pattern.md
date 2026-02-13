# ADR 003: Validation Schema Pattern - Structural vs Business Rules

## Status

Implemented

## Context

Convex validators and Zod schemas serve different purposes, leading to confusion about where business logic validation should occur.

### Problem Statement

Developers were mixing structural validation (type shapes) with business validation (refinements, custom logic), causing several issues:

```typescript
// ❌ Anti-pattern: Business logic in structural schema
const UserSchema = z.object({
  email: z.string().email(),
  age: z.number(),
  password: z.string(),
}).refine(
  (data) => data.age >= 18,
  { message: 'Must be 18 or older', path: ['age'] }
).refine(
  (data) => data.password.length >= 8,
  { message: 'Password too short', path: ['password'] }
);

// Problem 1: zodToConvex() drops refinements → Falls back to v.any()
const validator = zodToConvex(UserSchema); // ⚠️ Returns v.any()!

// Problem 2: Business logic can't be serialized to Convex
// Convex validators validate structure only (types, presence)
// Zod refinements contain arbitrary JavaScript logic
```

**Why This Fails:**

1. **Convex Limitation** - Validators only check structure, not business rules
2. **Serialization Boundary** - Can't serialize JavaScript functions to Convex backend
3. **Lost Validation** - Refinements silently dropped during conversion
4. **DX Confusion** - Unclear where validation should happen

### Impact

- **Silent Security Bugs** - Business rules bypassed without warning
- **Runtime Failures** - Data violates business rules despite passing Convex validation
- **Poor Separation** - Mixed concerns in schema definitions
- **Maintenance Burden** - Business logic scattered across schemas and handlers

## Decision

Adopt **separation of concerns pattern**: structural schemas for Convex, business rules at function boundaries.

### Two-Schema Pattern

```typescript
// 1. Structural Schema (for Convex)
//    Contains ONLY: types, optionality, nested shapes
const UserStructuralSchema = z.object({
  email: z.string(),      // Structure: must be string
  age: z.number(),        // Structure: must be number
  password: z.string(),   // Structure: must be string
}).strict();

// 2. Business Rules Schema (for application)
//    Adds: format validation, business constraints, custom logic
const UserBusinessRulesSchema = UserStructuralSchema.extend({})
  .refine(data => data.email.includes('@'), {
    message: 'Invalid email format',
    path: ['email'],
  })
  .refine(data => data.age >= 18, {
    message: 'Must be 18 or older',
    path: ['age'],
  })
  .refine(data => data.password.length >= 8, {
    message: 'Password must be at least 8 characters',
    path: ['password'],
  });
```

### Usage Pattern

```typescript
// Use structural schema for Convex validators
export const createUser = mutation({
  args: zodToConvex(UserStructuralSchema), // ← Convex validation
  handler: async (ctx, args) => {
    // Apply business rules validation
    const validated = UserBusinessRulesSchema.parse(args);

    // Now safe to insert
    await ctx.db.insert('users', validated);
  },
});
```

### Implementation

**Files Modified:**
- `README.md` - Document validation schema pattern (lines 359-421)
- `README.md` - Add "Validation Schema Pattern" section with examples

**Strict Mode Helpers Added:**
- `src/utils.ts` - `ensureStrict()` function (line 289)
- `src/utils.ts` - `createStrictSchema()` function (line 362)

## Consequences

### Positive

**1. Clear Separation of Concerns**

```typescript
// Structural: What shape is the data?
const ArticleStructural = z.object({
  title: z.string(),
  content: z.string(),
  published: z.boolean(),
});

// Business: What are the rules?
const ArticleBusinessRules = ArticleStructural.extend({})
  .refine(d => d.title.length >= 5, 'Title too short')
  .refine(d => d.content.length >= 100, 'Content too short')
  .refine(d => !d.published || d.content.length >= 500, 'Published articles must be detailed');
```

**2. Security by Default (Strict Mode)**

```typescript
import { createStrictSchema } from '@libar-dev/zod-convex-core';

// ✅ Recommended: Use createStrictSchema() for all schemas
const UserSchema = createStrictSchema({
  name: z.string(),
  email: z.string().email(),
});

// Equivalent to:
const UserSchema = z.object({
  name: z.string(),
  email: z.string().email(),
}).strict();

// Rejects unknown fields (prevents data pollution)
UserSchema.parse({ name: 'Alice', email: 'alice@test.com', extra: 'bad' });
// Throws: Unrecognized key(s) in object: 'extra'
```

**3. Explicit Validation Boundaries**

```typescript
// Clear where validation happens
export const createUser = mutation({
  args: zodToConvex(StructuralSchema),  // Boundary 1: Convex entry
  handler: async (ctx, args) => {
    const validated = BusinessSchema.parse(args); // Boundary 2: Business rules
    await ctx.db.insert('users', validated);
  },
});
```

**4. Flexible Business Logic**

```typescript
// Business rules can be context-aware
const UserBusinessRules = UserStructural.extend({})
  .refine(async (data) => {
    const existing = await checkEmailExists(data.email);
    return !existing;
  }, 'Email already registered')
  .refine((data) => {
    return isAllowedDomain(data.email);
  }, 'Email domain not allowed');
```

**5. Better Error Messages**

```typescript
// Structural errors (Convex)
// Error: Invalid type - expected number, got string

// Business errors (Zod)
// Error: Must be 18 or older (path: age)
// Error: Password too short (path: password)
```

**6. Testable Business Logic**

```typescript
// Can test business rules independently
describe('User Business Rules', () => {
  it('rejects underage users', () => {
    const result = UserBusinessRules.safeParse({
      email: 'alice@test.com',
      age: 15,  // Too young
      password: 'password123',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Must be 18 or older');
  });
});
```

### Negative

**1. Requires Two Schemas**

```typescript
// Before: One schema (but broken)
const Schema = z.object({...}).refine(...);

// After: Two schemas (but correct)
const Structural = z.object({...});
const BusinessRules = Structural.extend({}).refine(...);
```

**Mitigation:** Schema composition reduces duplication

**2. Manual Validation at Boundaries**

```typescript
// Must remember to apply business rules
handler: async (ctx, args) => {
  const validated = BusinessRules.parse(args); // Manual step
  // ...
}
```

**Mitigation:**
- Document pattern clearly
- Provide examples
- Could create wrapper functions in future

**3. Learning Curve**

Developers must understand:
- When to use structural vs business schemas
- Where to apply each validation layer
- Why refinements don't work in Convex validators

**Mitigation:**
- Comprehensive documentation
- Clear examples
- Enforce via code review

## Examples

### Example 1: User Registration

```typescript
import { createStrictSchema } from '@libar-dev/zod-convex-core';
import { zodToConvex } from '@libar-dev/zod-convex-core';

// 1. Structural schema (for Convex)
const UserStructural = createStrictSchema({
  email: z.string(),
  password: z.string(),
  name: z.string(),
  age: z.number(),
});

// 2. Business rules schema (for application)
const UserBusinessRules = UserStructural.extend({})
  .refine(
    (data) => data.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
    { message: 'Invalid email format', path: ['email'] }
  )
  .refine(
    (data) => data.password.length >= 12,
    { message: 'Password must be at least 12 characters', path: ['password'] }
  )
  .refine(
    (data) => /[A-Z]/.test(data.password),
    { message: 'Password must contain uppercase letter', path: ['password'] }
  )
  .refine(
    (data) => /[0-9]/.test(data.password),
    { message: 'Password must contain number', path: ['password'] }
  )
  .refine(
    (data) => data.age >= 13,
    { message: 'Must be 13 or older (COPPA compliance)', path: ['age'] }
  );

// 3. Use in mutation
export const registerUser = mutation({
  args: zodToConvex(UserStructural), // ← Structural validation
  handler: async (ctx, args) => {
    // Business rules validation
    const validated = UserBusinessRules.parse(args);

    // Now safe to insert
    const userId = await ctx.db.insert('users', {
      email: validated.email,
      passwordHash: await hashPassword(validated.password),
      name: validated.name,
      age: validated.age,
      createdAt: Date.now(),
    });

    return { userId };
  },
});
```

### Example 2: Article Publishing

```typescript
// Structural schema
const ArticleStructural = createStrictSchema({
  title: z.string(),
  content: z.string(),
  tags: z.array(z.string()),
  published: z.boolean(),
});

// Business rules with conditional logic
const ArticleBusinessRules = ArticleStructural.extend({})
  .refine(
    (data) => data.title.length >= 5 && data.title.length <= 200,
    { message: 'Title must be 5-200 characters', path: ['title'] }
  )
  .refine(
    (data) => data.content.length >= 100,
    { message: 'Content must be at least 100 characters', path: ['content'] }
  )
  .refine(
    (data) => data.tags.length >= 1 && data.tags.length <= 5,
    { message: 'Must have 1-5 tags', path: ['tags'] }
  )
  .refine(
    (data) => {
      // Business rule: Published articles must be detailed
      if (data.published) {
        return data.content.length >= 500;
      }
      return true;
    },
    { message: 'Published articles must have at least 500 characters', path: ['content'] }
  );

export const createArticle = mutation({
  args: zodToConvex(ArticleStructural),
  handler: async (ctx, args) => {
    const validated = ArticleBusinessRules.parse(args);
    return await ctx.db.insert('articles', validated);
  },
});
```

### Example 3: Payment Processing

```typescript
// Structural schema
const PaymentStructural = createStrictSchema({
  amount: z.number(),
  currency: z.string(),
  paymentMethod: z.string(),
  customerId: z.string(),
});

// Business rules with async validation
const PaymentBusinessRules = PaymentStructural.extend({})
  .refine(
    (data) => data.amount > 0,
    { message: 'Amount must be positive', path: ['amount'] }
  )
  .refine(
    (data) => ['USD', 'EUR', 'GBP'].includes(data.currency),
    { message: 'Unsupported currency', path: ['currency'] }
  )
  .refine(
    (data) => ['card', 'paypal', 'stripe'].includes(data.paymentMethod),
    { message: 'Invalid payment method', path: ['paymentMethod'] }
  )
  .refine(
    (data) => {
      // Business rule: Maximum transaction amounts
      const maxAmounts = { USD: 10000, EUR: 9000, GBP: 8000 };
      return data.amount <= maxAmounts[data.currency as keyof typeof maxAmounts];
    },
    { message: 'Amount exceeds maximum for currency', path: ['amount'] }
  );

export const processPayment = mutation({
  args: zodToConvex(PaymentStructural),
  handler: async (ctx, args) => {
    // Apply business rules
    const validated = PaymentBusinessRules.parse(args);

    // Additional async business rule
    const customer = await ctx.db.get(validated.customerId);
    if (!customer) {
      throw new Error('Customer not found');
    }
    if (customer.accountStatus !== 'active') {
      throw new Error('Customer account not active');
    }

    // Process payment
    return await processPaymentExternal(validated);
  },
});
```

### Example 4: Strict Mode Security

```typescript
import { createStrictSchema, ensureStrict } from '@libar-dev/zod-convex-core';

// ✅ Recommended: Use createStrictSchema() by default
const UserSchema = createStrictSchema({
  name: z.string(),
  email: z.string().email(),
});

// This rejects unknown fields (security best practice)
UserSchema.parse({
  name: 'Alice',
  email: 'alice@test.com',
  maliciousField: '<script>alert("xss")</script>', // ❌ Rejected!
});
// Throws: Unrecognized key(s) in object: 'maliciousField'

// Alternative: Ensure existing schema is strict
const ExistingSchema = z.object({
  name: z.string(),
  email: z.string().email(),
});

const StrictSchema = ensureStrict(ExistingSchema);
// Now rejects unknown fields

// Main repo pattern: 416+ schemas use .strict()
// Prevents data pollution from:
// - AI providers (extra metadata fields)
// - External APIs (unexpected fields)
// - Malicious input (XSS, injection attempts)
```

## Alternatives Considered

### Alternative 1: Single Schema with Transform

```typescript
const Schema = z.object({
  email: z.string(),
  age: z.number(),
}).transform((data) => {
  if (data.age < 18) throw new Error('Too young');
  return data;
});
```

**Rejected because:**
- zodToConvex() falls back to v.any() for transforms
- Mixes structural and business concerns
- Transform logic not preserved in Convex validators

### Alternative 2: Validation Wrapper Functions

```typescript
function validateAndInsert(schema: z.ZodSchema, data: unknown) {
  const validated = schema.parse(data);
  return ctx.db.insert(table, validated);
}
```

**Rejected because:**
- Hides validation boundary
- Requires wrapper for every operation
- Less explicit than inline validation
- Doesn't solve structural/business separation

### Alternative 3: Custom Validator Extension

```typescript
// Extend Convex validators with refinement support
v.object({...}).refine((data) => data.age >= 18)
```

**Rejected because:**
- Convex doesn't support custom validator logic
- Would require forking Convex
- Doesn't align with Convex's architecture
- Impossible to serialize functions

## Migration Path

### From Anti-Pattern to Pattern

**Before (Anti-pattern):**
```typescript
// Mixed concerns - refinements lost
const Schema = z.object({
  email: z.string().email(),
  age: z.number(),
}).refine(d => d.age >= 18);

export const mutation = mutation({
  args: zodToConvex(Schema), // ⚠️ Returns v.any()!
  handler: async (ctx, args) => {
    await ctx.db.insert('users', args); // No business validation!
  },
});
```

**After (Pattern):**
```typescript
// Separated concerns - clear boundaries
const Structural = createStrictSchema({
  email: z.string(),
  age: z.number(),
});

const BusinessRules = Structural.extend({})
  .refine(d => d.email.includes('@'), 'Invalid email')
  .refine(d => d.age >= 18, 'Must be 18+');

export const createUser = mutation({
  args: zodToConvex(Structural), // ✅ Structural validation
  handler: async (ctx, args) => {
    const validated = BusinessRules.parse(args); // ✅ Business validation
    await ctx.db.insert('users', validated);
  },
});
```

### Gradual Adoption

```typescript
// Step 1: Add strict mode to existing schemas
const Schema = existingSchema.strict();

// Step 2: Extract business rules to separate schema
const BusinessRules = Schema.extend({})
  .refine(/* existing refinements */);

// Step 3: Apply at boundaries
handler: async (ctx, args) => {
  const validated = BusinessRules.parse(args);
  // ...
}
```

## References

- **Convex Documentation:** [Validators](https://docs.convex.dev/using/types)
- **Zod Documentation:** [Refinements](https://zod.dev/?id=refine)
- **Main Project:** `docs/patterns/validationSchemaPattern.md`
- **Security:** OWASP Input Validation (strict mode prevents injection)

## Related ADRs

- [ADR 001: Const Type Parameters](./001-const-type-parameters.md) - Type inference enhancements
- [ADR 002: Branded Types](./002-branded-types.md) - Compile-time type safety

---

**Decision Date:** 2025-01-17
**Contributors:** Claude Code (AI), Libar AI Team
**Status:** Implemented
