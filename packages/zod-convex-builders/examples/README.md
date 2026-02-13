# Examples: @libar-dev/zod-convex-builders

Practical examples demonstrating return validators with the Generated Validators Pattern.

## Files Overview

### 1. `withReturns.ts` - Complete End-to-End Flow

**What it shows**: Full workflow from schema definition → validator generation → function implementation → testing

**Topics covered**:
- Creating Zod schemas in `src/validation-schemas/returns/`
- Running `npm run generate:validators`
- Implementing functions with generated validators
- Testing with VObject types
- Type-only imports vs runtime imports

**Best for**: Understanding the complete pattern from scratch

**Key sections**:
- ✅ Schema definition with type aliases
- ✅ Generated validator integration
- ✅ Function implementation with returns parameter
- ✅ Test patterns for different scenarios

### 2. `testPatterns.ts` - Comprehensive Testing Strategies

**What it shows**: 7 common testing patterns with return validators

**Topics covered**:
1. Simple return types (non-nullable)
2. Nullable returns (`T | null`)
3. Paginated results (`PaginationResult<T>`)
4. Discriminated unions (success/error)
5. Complex nested types
6. Array returns
7. Optional fields

**Best for**: Learning how to test different return type patterns

**Key utilities demonstrated**:
- `unwrapForTest<T>()` - Unwrap validator types
- `isNonNull<T>()` - Type guard for nullable
- `extractPage<T>()` - Extract pagination array
- `isDiscriminatedAs()` - Type guard for unions

### 3. `commonTypes.ts` - Reusable Schema Library

**What it shows**: Common schema patterns you can import and compose

**Topics covered**:
- Success/Error results (discriminated unions)
- Pagination patterns (standard and with counts)
- Creation/Update/Deletion results
- Processing status and progress
- Validation results
- Timestamps and audit metadata
- List/filter results
- Statistics and metrics

**Best for**: Building a schema library for your application

**Usage pattern**:
```typescript
import { PaginationResultSchema } from './common';

export const UsersPaginationResultSchema = PaginationResultSchema(UserDocSchema);
```

## Quick Start

### Option 1: Copy-Paste Approach

1. Copy relevant sections from examples
2. Adapt to your domain
3. Run validator generation
4. Implement functions
5. Write tests using patterns

### Option 2: Import Common Schemas

1. Copy `commonTypes.ts` to your `src/validation-schemas/` directory
2. Import and compose in domain files:
   ```typescript
   import { PaginationResultSchema, ResultSchema } from './common';

   export const UsersPaginationResultSchema = PaginationResultSchema(UserDocSchema);
   export const ProcessUserResultSchema = ResultSchema(
     z.object({ userId: ids.userId() })
   );
   ```

3. Generate validators: `npm run generate:validators`
4. Use in functions with `returns` parameter

### Option 3: Learn by Example

1. Read `withReturns.ts` for complete understanding
2. Reference `testPatterns.ts` when writing tests
3. Use `commonTypes.ts` for schema inspiration

## Common Scenarios

### Scenario 1: Adding Returns to Existing Function

**Current** (no return validator):
```typescript
export const getUser = zAuthenticatedQuery({
  args: getUserArgsFields,
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
  // NO returns - infers unknown
});
```

**Steps**:
1. Create return schema: `src/validation-schemas/returns/users.ts`
2. Generate: `npm run generate:validators`
3. Update function:
   ```typescript
   import { userDocFields, userDocEnums } from './generatedValidators/returns/users';

   export const getUser = zAuthenticatedQuery({
     args: getUserArgsFields,
     handler: async (ctx, args) => {
       return await ctx.db.get(args.userId);
     },
     returns: v.union(v.object({ ...userDocFields, ...userDocEnums }), v.null()),
   });
   ```

### Scenario 2: Testing Nullable Function

See `testPatterns.ts` → "Pattern 2: Nullable Returns" for complete example:

```typescript
import { isNonNull } from '@libar-dev/zod-convex-builders/testUtils';

const result = await t.query(...);

if (isNonNull(result)) {
  const user = result as UserDoc;
  expect(user.name).toBe('John');
} else {
  fail('Expected user to be found');
}
```

### Scenario 3: Testing Paginated Query

See `testPatterns.ts` → "Pattern 3: Paginated Results" for complete example:

```typescript
import { extractPage } from '@libar-dev/zod-convex-builders/testUtils';

const result = (await t.query(...)) as PaginatedResult;
const items = extractPage(result);

expect(items).toHaveLength(10);
expect(items[0].name).toBe('First Item');
```

### Scenario 4: Success/Error Result

See `commonTypes.ts` → "Success/Error Results" + `testPatterns.ts` → "Pattern 4":

```typescript
// Schema (from commonTypes.ts)
export const ProcessFileResultSchema = ResultSchema(
  z.object({ fileId: ids.fileId() })
);

// Test (from testPatterns.ts)
if (isDiscriminatedAs(result, 'success', true)) {
  expect(result.data.fileId).toBeDefined();
} else {
  fail(`Error: ${result.error}`);
}
```

## Benefits of This Pattern

### 1. Memory Optimization ✅
- **90% bundle reduction** (60-65MB → 10-15MB)
- Zero runtime Zod via generated validators
- Proven in production with 56+ table schemas

### 2. Full Type Safety ✅
- Compile-time: TypeScript type checking
- Runtime: Convex validator validation
- Both layers working together

### 3. Developer Experience ✅
- Clear test patterns (no confusion)
- Reusable common schemas (DRY)
- Complete examples (learn by doing)

### 4. Production Ready ✅
- Catches bugs at function boundaries
- Validates both args AND returns
- No performance overhead

## Best Practices

### DO ✅

1. **Always export type aliases**:
   ```typescript
   export const MySchema = z.object(...);
   export type MyType = z.infer<typeof MySchema>; // REQUIRED
   ```

2. **Use type-only imports in functions**:
   ```typescript
   import type { MyType } from '../src/...'; // Erased at compile time
   ```

3. **Import generated validators at runtime**:
   ```typescript
   import { myFields } from './generatedValidators/...'; // Runtime
   ```

4. **Use test utilities for assertions**:
   ```typescript
   import { unwrapForTest, isNonNull } from '@libar-dev/zod-convex-builders/testUtils';
   ```

5. **Compose common schemas**:
   ```typescript
   import { PaginationResultSchema } from './common';
   export const MyPaginatedSchema = PaginationResultSchema(MyItemSchema);
   ```

### DON'T ❌

1. **Don't skip validator generation**:
   ```typescript
   // ❌ Using Zod schemas directly in returns
   returns: zodToConvex(MySchema) // Bundles Zod at runtime!
   ```

2. **Don't manually edit generated files**:
   ```typescript
   // ❌ Editing convex/generatedValidators/*.ts
   // Gets overwritten on npm run generate:validators
   ```

3. **Don't mix runtime Zod imports**:
   ```typescript
   // ❌ In convex/ files:
   import { z } from 'zod'; // Bundles entire library

   // ✅ Correct:
   import type { z } from 'zod'; // Type-only, erased
   ```

4. **Don't use test utilities in production**:
   ```typescript
   // ❌ In convex/ functions:
   import { unwrapForTest } from '@libar-dev/zod-convex-builders/testUtils';

   // ✅ Test files only:
   import { unwrapForTest } from '...'; // In *.test.ts
   ```

## Troubleshooting

### "Property does not exist on VObject"

**Symptom**: TypeScript error in tests accessing result properties

**Solution**: Use type annotation or unwrap helper (see `testPatterns.ts`)

```typescript
// Option 1: Type annotation
const result = (await mutation(...)) as ResultType;

// Option 2: Unwrap helper
const result = unwrapForTest<ResultType>(await mutation(...));
```

### "Bundle size didn't decrease"

**Check**:
1. Schemas in `src/` (outside `convex/`)?
2. Runtime Zod imports (should be `import type`)?
3. Generated validators in `convex/generatedValidators/`?
4. `.convex/` directory clean (delete and rebuild)?

### "Tests fail at runtime but TypeScript passes"

**Cause**: Validator mismatch between schema and implementation

**Solution**:
1. Verify schema matches return type
2. Regenerate validators: `npm run generate:validators`
3. Check Convex codegen: `npx convex codegen`

## Next Steps

1. **Start simple**: Copy `withReturns.ts` pattern for one function
2. **Build library**: Adapt `commonTypes.ts` to your domains
3. **Test thoroughly**: Use `testPatterns.ts` as reference
4. **Scale gradually**: Migrate remaining functions incrementally

## Resources

- **Package README**: `../README.md` - Complete API documentation
- **Getting Started Guide**: `../../../../docs/GETTING_STARTED.md`

## Questions?

- Check package README for API details
- Review examples for usage patterns
- Run `pnpm typecheck` frequently to verify types

---

**Remember**: These patterns achieve **90% memory reduction** while maintaining **full type safety**. The small test utility overhead is worth the massive runtime savings!
