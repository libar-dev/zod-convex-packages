# Getting Started with @libar-dev/zod-convex

This guide walks you through setting up zod-convex for different use cases, from simple prototyping to production-ready applications.

## Prerequisites

- Node.js 20+
- TypeScript 5.5+
- Convex project initialized (`npx convex dev`)
- Zod v4 (`zod@^4.1.0`)

## Journey 1: Development & Prototyping

Best for quick iteration when memory optimization isn't critical.

### Installation

```bash
npm install @libar-dev/zod-convex-core zod@^4
```

### Basic Setup

**Step 1:** Create your first schema

```typescript
// src/schemas/user.ts
import { z } from 'zod';

export const CreateUserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  role: z.enum(['admin', 'user', 'guest']),
}).strict();

export type CreateUser = z.infer<typeof CreateUserSchema>;
```

**Step 2:** Use in Convex functions

```typescript
// convex/users.ts
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { mutation, query } from './_generated/server';
import { CreateUserSchema } from '../src/schemas/user';

export const createUser = mutation({
  args: zodToConvex(CreateUserSchema),
  handler: async (ctx, args) => {
    // args is fully typed: { name: string; email: string; role: 'admin' | 'user' | 'guest' }
    return await ctx.db.insert('users', {
      ...args,
      createdAt: Date.now(),
    });
  },
});
```

**Step 3:** Define table schema

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from 'convex/server';
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { z } from 'zod';

const UserTableSchema = z.object({
  name: z.string(),
  email: z.string(),
  role: z.enum(['admin', 'user', 'guest']),
  createdAt: z.number(),
}).strict();

export default defineSchema({
  users: defineTable(zodToConvex(UserTableSchema))
    .index('by_email', ['email']),
});
```

### Adding ID References

```bash
npm install @libar-dev/zod-convex-ids
```

```typescript
import { zid } from '@libar-dev/zod-convex-ids';
import { z } from 'zod';

const PostSchema = z.object({
  title: z.string(),
  content: z.string(),
  authorId: zid('users'),  // Type-safe: Id<'users'>
}).strict();
```

---

## Journey 2: Production Optimization

Best for production apps that need memory optimization (90% reduction).

### Installation

```bash
# Runtime dependencies
npm install @libar-dev/zod-convex-core @libar-dev/zod-convex-ids zod@^4

# Build-time tools (dev dependencies)
npm install -D @libar-dev/zod-convex-gen tsx
```

### Setup

**Step 1:** Create schema directory

```bash
mkdir -p src/table-schemas
```

**Step 2:** Define schemas with type aliases

```typescript
// src/table-schemas/users.ts
import { z } from 'zod';

export const UsersTableSchema = z.object({
  name: z.string(),
  email: z.string().email(),
  role: z.enum(['admin', 'user', 'guest']),
  createdAt: z.number(),
}).strict();

// IMPORTANT: Export type alias for hybrid pattern
export type User = z.infer<typeof UsersTableSchema>;
```

```typescript
// src/table-schemas/posts.ts
import { z } from 'zod';
import { zid } from '@libar-dev/zod-convex-ids';

export const PostsTableSchema = z.object({
  title: z.string(),
  content: z.string(),
  authorId: zid('users'),
  publishedAt: z.number().optional(),
}).strict();

export type Post = z.infer<typeof PostsTableSchema>;
```

**Step 3:** Generate validators

```bash
npx zod-convex-gen
```

This creates `convex/generatedValidators/`:

```typescript
// convex/generatedValidators/users.ts (auto-generated)
import { v } from 'convex/values';

export const usersFields = {
  name: v.string(),
  email: v.string(),
  createdAt: v.float64(),
};

export const usersEnums = {
  role: v.union(v.literal('admin'), v.literal('user'), v.literal('guest')),
};

export const usersObject = v.object({ ...usersFields, ...usersEnums });
```

**Step 4:** Use generated validators (zero runtime Zod)

```typescript
// convex/users.ts
import type { User } from '../src/table-schemas/users';
import { usersFields, usersEnums } from './generatedValidators/users';
import { mutation } from './_generated/server';

export const createUser = mutation({
  args: { ...usersFields, ...usersEnums },  // No Zod at runtime!
  handler: async (ctx, args: User) => {
    return await ctx.db.insert('users', {
      ...args,
      createdAt: Date.now(),
    });
  },
});
```

**Step 5:** Add to build scripts

```json
// package.json
{
  "scripts": {
    "generate:validators": "zod-convex-gen",
    "dev": "npm run generate:validators && convex dev",
    "build": "npm run generate:validators && convex deploy"
  }
}
```

### Development Workflow

Use watch mode during development:

```bash
# Terminal 1: Watch schemas and regenerate
npx zod-convex-gen --watch

# Terminal 2: Convex dev server
npx convex dev
```

---

## Journey 3: Full-Featured Application

Best for apps needing authentication, HTTP endpoints, and comprehensive type safety.

### Installation

```bash
# Runtime dependencies
npm install @libar-dev/zod-convex-builders @libar-dev/zod-convex-ids zod@^4

# Build-time tools
npm install -D @libar-dev/zod-convex-gen tsx
```

### Setup Authentication Wrappers

**Step 1:** Create auth configuration

```typescript
// convex/auth.ts
import { createAuthWrappers } from '@libar-dev/zod-convex-builders';
import { query, mutation, action } from './_generated/server';
import type { DataModel } from './_generated/dataModel';

// Define your user ID type (branded for type safety)
type UserId = string & { readonly _brand: 'UserId' };
type WorkflowUserId = string & { readonly _brand: 'WorkflowUserId' };

// Create auth wrappers
export const {
  zAuthenticatedQuery,
  zAuthenticatedMutation,
  zAuthenticatedAction,
  zOptionalAuthQuery,
  zOptionalAuthMutation,
} = createAuthWrappers<DataModel, UserId>(
  {
    isWorkflowContext: (ctx) => {
      // Detect workflow-initiated calls (e.g., via scheduler args)
      return false; // Implement based on your workflow pattern
    },
    getAuthenticatedUserId: async (ctx) => {
      const identity = await ctx.auth.getUserIdentity();
      if (!identity) throw new Error('Not authenticated');
      return identity.subject as UserId;
    },
    getAuthenticatedUserIdOrNull: async (ctx) => {
      const identity = await ctx.auth.getUserIdentity();
      return identity ? (identity.subject as UserId) : null;
    },
    getUserMemberships: async (ctx, userId) => {
      // Return user's memberships for multi-tenant apps
      return []; // Implement based on your data model
    },
    workflowUserMarker: '__workflow__' as WorkflowUserId,
    log: {
      info: (_ctx, data) => console.log(data),
      error: (_ctx, data) => console.error(data),
    },
  },
  { query, mutation, action }
);
```

**Step 2:** Define validation schemas

```typescript
// src/validation-schemas/getUser.ts
import { z } from 'zod';
import { createIdValidators } from '@libar-dev/zod-convex-ids';

const ids = createIdValidators({ user: 'users' } as const);

export const GetUserArgsSchema = z.object({
  userId: ids.userId(),
}).strict();

export type GetUserArgs = z.infer<typeof GetUserArgsSchema>;
```

**Step 3:** Generate validators

```bash
npx zod-convex-gen -i src/validation-schemas -o convex/generatedValidators
```

**Step 4:** Use authenticated wrappers

```typescript
// convex/users.ts
import type { GetUserArgs } from '../src/validation-schemas/getUser';
import { getUserArgsFields } from './generatedValidators/getUser';
import { zAuthenticatedQuery, zOptionalAuthQuery } from './auth';

// Requires authentication
export const getProfile = zAuthenticatedQuery({
  args: getUserArgsFields,
  handler: async (ctx, args: GetUserArgs) => {
    // ctx.userId is typed and guaranteed present
    return await ctx.db.get(args.userId);
  },
});

// Optional authentication
export const getPublicProfile = zOptionalAuthQuery({
  args: getUserArgsFields,
  handler: async (ctx, args: GetUserArgs) => {
    // ctx.userId may be null
    const user = await ctx.db.get(args.userId);
    if (!user) return null;

    // Return limited data for unauthenticated requests
    if (!ctx.userId) {
      return { name: user.name };
    }

    return user;
  },
});
```

**Step 5:** Create HTTP endpoints

HTTP authentication wrappers require separate setup with `createHttpAuthWrappers`:

```typescript
// convex/httpAuth.ts
import { createHttpAuthWrappers } from '@libar-dev/zod-convex-builders';
import { httpAction } from './_generated/server';
import type { DataModel } from './_generated/dataModel';

type UserId = string & { readonly _brand: 'UserId' };

export const { httpAuthenticatedAction } =
  createHttpAuthWrappers<DataModel, UserId>(
    {
      getUserIdFromIdentity: (subject) => subject as UserId,
      getUserMemberships: async (ctx, userId) => {
        return []; // Implement based on your data model
      },
      cors: {
        fallbackOrigin: 'http://localhost:3000',
      },
      log: {
        info: (_ctx, data) => console.log(data),
        error: (_ctx, data) => console.error(data),
      },
    },
    httpAction
  );
```

```typescript
// convex/http.ts
import { httpRouter } from 'convex/server';
import { httpAuthenticatedAction } from './httpAuth';

const http = httpRouter();

// Authenticated endpoint — receives raw Request, not PropertyValidators args
http.route({
  path: '/api/user',
  method: 'GET',
  handler: httpAuthenticatedAction({
    handler: async (ctx, request) => {
      // ctx.userId is typed and guaranteed present
      return new Response(JSON.stringify({ userId: ctx.userId }));
    },
  }),
});

export default http;
```

---

## Common Patterns

### Schema Organization

Recommended directory structure:

```
src/
├── table-schemas/      # Schemas for defineTable()
│   ├── users.ts
│   ├── posts.ts
│   └── comments.ts
├── validation-schemas/ # Schemas for function args
│   ├── createUser.ts
│   ├── updatePost.ts
│   └── deleteComment.ts
convex/
├── generatedValidators/ # Auto-generated (don't edit)
│   ├── users.ts
│   ├── posts.ts
│   └── ...
├── schema.ts
└── users.ts
```

### Naming Conventions

| Schema Type | Naming Pattern | Example |
|-------------|---------------|---------|
| Table schemas | `*TableSchema` | `UsersTableSchema` |
| Args schemas | `*ArgsSchema` | `CreateUserArgsSchema` |
| Response schemas | `*ResponseSchema` | `UserResponseSchema` |

### Build Order

Always follow this order:

```bash
# 1. Generate Convex validators from Zod schemas
npx zod-convex-gen

# 2. Generate Convex types
npx convex codegen

# 3. TypeScript compilation (for verification)
npx tsc --noEmit
```

---

## Next Steps

- [Package Combinations Reference](./PACKAGE_COMBINATIONS.md)
- [Core API Reference](../packages/zod-convex-core/README.md)
- [Generator CLI Reference](../packages/zod-convex-gen/README.md)
- [Builders Documentation](../packages/zod-convex-builders/README.md)
- [TS2589 Troubleshooting](../packages/zod-convex-gen/docs/ts2589-usage.md)
