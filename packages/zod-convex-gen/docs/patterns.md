# Patterns & Best Practices

## Schema Organization

### Directory Structure

```
src/
├── table-schemas/           # Database table schemas
│   ├── users.ts
│   ├── products.ts
│   └── orders.ts
└── validation-schemas/      # Function argument schemas
    ├── api/
    │   └── createUser.ts
    └── operations/
        └── processOrder.ts
```

**Key rules**:
- Keep schemas in `src/` (NOT `convex/`) to avoid bundling Zod at runtime
- One schema per file, matching table/function name
- Use consistent naming: `{Name}TableSchema` or `{Name}ArgsSchema`

### Naming Conventions

```typescript
// ✅ Correct - matches *TableSchema pattern
export const UsersTableSchema = z.object({...});
export const ProductsTableSchema = z.object({...});

// ❌ Wrong - doesn't match default pattern
export const UserSchema = z.object({...});
export const users = z.object({...});
export default z.object({...});
```

Custom pattern (in config):
```json
{ "schemaPattern": "*Schema" }
```

## Hybrid Validation Pattern

The recommended approach separates runtime validators from TypeScript types.

### Schema File (Source of Truth)

```typescript
// src/validation-schemas/createUser.ts
import { z } from 'zod';

// 1. Define schema (for generator)
export const CreateUserArgsSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  role: z.enum(['admin', 'user']),
}).strict();

// 2. Export type alias (for consumers) - REQUIRED
export type CreateUserArgs = z.infer<typeof CreateUserArgsSchema>;
```

### Consumer File (Convex Function)

```typescript
// convex/mutations/createUser.ts
import type { CreateUserArgs } from '../../src/validation-schemas/createUser';
import { createUserArgsFields } from '../generatedValidators/createUser';

export const createUser = mutation({
  args: createUserArgsFields,                    // Runtime: Generated validators
  handler: async (ctx, args: CreateUserArgs) => { // Types: Type alias
    // Full type safety, zero Zod in bundle
  }
});
```

### Why Type Aliases?

Type-only imports (`import type`) are erased at compile time. Using `z.infer<typeof Schema>` with a type-only import fails because `typeof` requires a runtime value.

```typescript
// ❌ BREAKS - typeof needs runtime value
import type { CreateUserArgsSchema } from '...';
handler: async (ctx, args: z.infer<typeof CreateUserArgsSchema>) => {...}

// ✅ WORKS - type alias is pure type
import type { CreateUserArgs } from '...';
handler: async (ctx, args: CreateUserArgs) => {...}
```

## Complex Types

### Discriminated Unions

```typescript
// Source schema
export const StatusTableSchema = z.object({
  status: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('pending'),
      queuedAt: z.number(),
    }),
    z.object({
      type: z.literal('approved'),
      approvedBy: z.string(),
      approvedAt: z.number(),
    }),
  ]),
}).strict();
```

Generated output:
```typescript
export const statusFields = {
  status: v.union(
    v.object({ type: v.literal('pending'), queuedAt: v.float64() }),
    v.object({ type: v.literal('approved'), approvedBy: v.string(), approvedAt: v.float64() })
  ),
};
```

### Nested Objects

```typescript
export const UserProfileSchema = z.object({
  preferences: z.object({
    theme: z.enum(['light', 'dark']),
    notifications: z.object({
      email: z.boolean(),
      push: z.boolean(),
    }),
  }),
}).strict();
```

### Optional and Nullable

```typescript
export const ProfileSchema = z.object({
  bio: z.string().optional(),           // Optional field
  avatar: z.string().nullable(),         // Nullable field
  banner: z.string().optional().nullable(), // Both
}).strict();
```

Generated:
```typescript
export const profileFields = {
  bio: v.optional(v.string()),
  avatar: v.union(v.string(), v.null()),
  banner: v.optional(v.union(v.string(), v.null())),
};
```

### Records

```typescript
export const SettingsSchema = z.object({
  metadata: z.record(z.string(), z.any()),
  preferences: z.record(z.string(), z.boolean()),
}).strict();
```

Generated:
```typescript
export const settingsFields = {
  metadata: v.record(v.string(), v.any()),
  preferences: v.record(v.string(), v.boolean()),
};
```

## Development Workflow

### Watch Mode (Recommended)

```bash
# Terminal 1: Watch mode
npx zod-convex-gen --watch

# Terminal 2: Convex dev server
npx convex dev
```

Changes to schema files auto-regenerate validators (~500ms debounce).

### Build Order

Always follow this order:

```bash
# 1. Generate validators
npx zod-convex-gen

# 2. Generate Convex types
npx convex codegen

# 3. TypeScript validation
npx tsc --noEmit
```

### Package.json Scripts

```json
{
  "scripts": {
    "generate:validators": "zod-convex-gen",
    "dev:validators": "zod-convex-gen --watch",
    "predev": "npm run generate:validators",
    "prebuild": "npm run generate:validators"
  }
}
```

## Avoiding Collisions

### Problem

Multiple schemas with same base name cause collision:

```
src/validation-schemas/api/getById.ts       → getByIdArgsFields
src/validation-schemas/operations/getById.ts → getByIdArgsFields  # COLLISION!
```

### Solutions

1. **Use context-aware names**:
   ```typescript
   export const ApiGetByIdArgsSchema = z.object({...});
   export const OperationsGetByIdArgsSchema = z.object({...});
   ```

2. **Enable directory preservation**:
   ```json
   { "preserveDirectoryStructure": true }
   ```

3. **Exclude barrel files**:
   ```json
   { "exclude": ["index.ts"] }
   ```

### Collision Detection

The generator fails fast on collisions:

```
❌ DUPLICATE VALIDATOR DETECTED
Validator name: "getByIdArgsFields"

First occurrence:  src/validation-schemas/api/getById.ts
Second occurrence: src/validation-schemas/operations/getById.ts

🔧 Fix: Rename one schema to be unique.
Suggestions:
  - "GetByIdArgsSchema" → "ApiGetByIdArgsSchema"
  - "GetByIdArgsSchema" → "OperationsGetByIdArgsSchema"
```

## Schema Security

### Always Use `.strict()`

```typescript
// ✅ Secure - rejects extra fields
export const UserSchema = z.object({
  email: z.string(),
  role: z.enum(['user', 'admin']),
}).strict();

// ❌ Insecure - accepts any extra fields
export const UserSchema = z.object({
  email: z.string(),
  role: z.enum(['user', 'admin']),
});
```

### Don't Edit Generated Files

Generated files are overwritten on regeneration. Add this to `.eslintrc`:

```json
{
  "ignorePatterns": ["convex/generatedValidators/**"]
}
```

### Validate Input Directories

Don't place schemas in `convex/` - they'll bundle Zod at runtime:

```
✅ src/table-schemas/users.ts     → Zod stays out of bundle
❌ convex/schemas/users.ts        → Zod included in bundle!
```
