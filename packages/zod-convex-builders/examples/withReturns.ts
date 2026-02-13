/**
 * Complete Example: Using Return Validators with Generated Validators Pattern
 *
 * This example demonstrates the complete flow from schema definition
 * to function implementation to testing, using the Generated Validators
 * Pattern for 90% memory reduction.
 *
 * @packageDocumentation
 */

// =============================================================================
// STEP 1: Define Zod Schema (src/validation-schemas/returns/users.ts)
// =============================================================================

import { z } from 'zod';
import { createIdValidators } from '@libar-dev/zod-convex-ids';

const ids = createIdValidators({
  user: 'users',
  company: 'companies',
} as const);

/**
 * User document return schema
 *
 * CRITICAL: Must export both schema AND type alias
 */
export const UserDocSchema = z
  .object({
    _id: ids.userId(),
    _creationTime: z.number(),
    companyId: ids.companyId(),
    name: z.string(),
    email: z.string().email(),
    role: z.enum(['admin', 'user', 'viewer']),
    createdAt: z.number(),
    lastLogin: z.number().optional(),
  })
  .strict();

// REQUIRED: Export type alias for type-only imports
export type UserDoc = z.infer<typeof UserDocSchema>;

/**
 * User creation result
 */
export const UserCreationResultSchema = z
  .object({
    userId: ids.userId(),
    created: z.boolean(),
  })
  .strict();

export type UserCreationResult = z.infer<typeof UserCreationResultSchema>;

/**
 * Users list result (pagination)
 */
export const UsersListResultSchema = z
  .object({
    page: z.array(UserDocSchema),
    isDone: z.boolean(),
    continueCursor: z.string().nullable(),
  })
  .strict();

export type UsersListResult = z.infer<typeof UsersListResultSchema>;

// =============================================================================
// STEP 2: Generate Validators
// =============================================================================

// Run: npm run generate:validators
//
// This creates: convex/generatedValidators/returns/users.ts
//
// Generated file contains:
// - userDocFields = { _id: v.id('users'), _creationTime: v.float64(), ... }
// - userDocEnums = { role: v.union(v.literal('admin'), ...) }
// - userCreationResultFields = { userId: v.id('users'), created: v.boolean() }
// - usersListResultFields = { page: v.array(...), isDone: v.boolean(), ... }

// =============================================================================
// STEP 3: Implement Convex Functions (convex/users.ts)
// =============================================================================

import { v } from 'convex/values';
import type { PaginationResult } from 'convex/server';
import { createAuthWrappers } from '@libar-dev/zod-convex-builders';
import { query, mutation } from './_generated/server';
import type { Id } from './_generated/dataModel';

// Type-only imports (zero runtime cost)
import type {
  UserDoc as UserDocType,
  UserCreationResult as UserCreationResultType,
  UsersListResult as UsersListResultType,
} from '../src/validation-schemas/returns/users';

// Runtime validators (generated, zero Zod)
import {
  userDocFields,
  userDocEnums,
  userCreationResultFields,
  usersListResultFields,
} from './generatedValidators/returns/users';

// Configure auth wrappers once
const authWrappers = createAuthWrappers(
  {
    /* auth config */
  },
  { query, mutation, action }
);

const { zAuthenticatedQuery, zAuthenticatedMutation } = authWrappers;

/**
 * Get user by ID
 *
 * Returns: UserDoc | null
 */
export const getUserById = zAuthenticatedQuery({
  args: {
    userId: v.id('users'),
  },
  handler: async (
    ctx,
    args: { userId: Id<'users'> }
  ): Promise<UserDocType | null> => {
    const user = await ctx.db.get(args.userId);

    // Verify company access
    if (user && user.companyId !== ctx.companyId) {
      return null;
    }

    return user;
  },
  // Return validator with nullable
  returns: v.union(
    v.object({
      ...userDocFields,
      ...userDocEnums,
    }),
    v.null()
  ),
});

/**
 * Create new user
 *
 * Returns: UserCreationResult
 */
export const createUser = zAuthenticatedMutation({
  args: {
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal('admin'), v.literal('user'), v.literal('viewer')),
  },
  handler: async (
    ctx,
    args: { name: string; email: string; role: 'admin' | 'user' | 'viewer' }
  ): Promise<UserCreationResultType> => {
    const userId = await ctx.db.insert('users', {
      companyId: ctx.companyId,
      name: args.name,
      email: args.email,
      role: args.role,
      createdAt: Date.now(),
    });

    return {
      userId,
      created: true,
    };
  },
  // Return validator
  returns: v.object(userCreationResultFields),
});

/**
 * List users for company (paginated)
 *
 * Returns: PaginationResult<UserDoc>
 */
export const listUsers = zAuthenticatedQuery({
  args: {
    companyId: v.id('companies'),
    paginationOpts: v.object({
      numItems: v.number(),
      cursor: v.optional(v.string()),
    }),
  },
  handler: async (
    ctx,
    args: {
      companyId: Id<'companies'>;
      paginationOpts: { numItems: number; cursor?: string };
    }
  ): Promise<PaginationResult<UserDocType>> => {
    return await ctx.db
      .query('users')
      .withIndex('by_company', q => q.eq('companyId', args.companyId))
      .order('desc')
      .paginate(args.paginationOpts);
  },
  // Pagination result validator
  returns: v.object(usersListResultFields),
});

// =============================================================================
// STEP 4: Testing (convex/users.test.ts)
// =============================================================================

import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import {
  unwrapForTest,
  isNonNull,
  extractPage,
} from '@libar-dev/zod-convex-builders/testUtils';

// Import types for test assertions
import type {
  UserDoc,
  UserCreationResult,
  UsersListResult,
} from '../src/validation-schemas/returns/users';

describe('users', () => {
  describe('getUserById', () => {
    it('should return user when found', async () => {
      const t = convexTest(schema);

      // Create test user
      const userId = await t.run(async ctx => {
        return await ctx.db.insert('users', {
          companyId: 'company123' as Id<'companies'>,
          name: 'John Doe',
          email: 'john@example.com',
          role: 'user',
          createdAt: Date.now(),
        });
      });

      // Query user
      const result = (await t.query(api.users.getUserById, {
        userId,
      })) as UserDoc | null;

      // Assert
      expect(isNonNull(result)).toBe(true);
      if (isNonNull(result)) {
        const user = result as UserDoc;
        expect(user._id).toBe(userId);
        expect(user.name).toBe('John Doe');
        expect(user.email).toBe('john@example.com');
        expect(user.role).toBe('user');
      }
    });

    it('should return null when not found', async () => {
      const t = convexTest(schema);

      const result = await t.query(api.users.getUserById, {
        userId: 'missing123;users' as Id<'users'>,
      });

      expect(result).toBeNull();
    });
  });

  describe('createUser', () => {
    it('should create user and return result', async () => {
      const t = convexTest(schema);

      // Option 1: Type annotation (recommended)
      const result = (await t.mutation(api.users.createUser, {
        name: 'Jane Smith',
        email: 'jane@example.com',
        role: 'admin',
      })) as UserCreationResult;

      expect(result.userId).toBeDefined();
      expect(result.created).toBe(true);

      // Verify user was created
      const user = await t.run(async ctx => {
        return await ctx.db.get(result.userId);
      });

      expect(user).not.toBeNull();
      expect(user?.name).toBe('Jane Smith');
    });

    it('using unwrap helper', async () => {
      const t = convexTest(schema);

      // Option 2: Unwrap helper
      const result = unwrapForTest<UserCreationResult>(
        await t.mutation(api.users.createUser, {
          name: 'Bob Wilson',
          email: 'bob@example.com',
          role: 'viewer',
        })
      );

      expect(result.userId).toBeDefined();
      expect(result.created).toBe(true);
    });
  });

  describe('listUsers', () => {
    it('should return paginated users', async () => {
      const t = convexTest(schema);

      // Create test users
      const companyId = 'company123' as Id<'companies'>;
      await t.run(async ctx => {
        for (let i = 0; i < 5; i++) {
          await ctx.db.insert('users', {
            companyId,
            name: `User ${i}`,
            email: `user${i}@example.com`,
            role: 'user',
            createdAt: Date.now() - i * 1000,
          });
        }
      });

      // Query users
      const result = (await t.query(api.users.listUsers, {
        companyId,
        paginationOpts: { numItems: 3 },
      })) as UsersListResult;

      // Assert pagination structure
      expect(result.page).toHaveLength(3);
      expect(result.isDone).toBe(false);
      expect(result.continueCursor).toBeDefined();

      // Extract page for easier assertions
      const users = extractPage(result);
      expect(users[0].name).toBe('User 0');
      expect(users[0].role).toBe('user');
    });

    it('should handle empty results', async () => {
      const t = convexTest(schema);

      const result = (await t.query(api.users.listUsers, {
        companyId: 'empty123' as Id<'companies'>,
        paginationOpts: { numItems: 10 },
      })) as UsersListResult;

      expect(result.page).toHaveLength(0);
      expect(result.isDone).toBe(true);
      expect(result.continueCursor).toBeNull();
    });
  });
});

// =============================================================================
// Key Takeaways
// =============================================================================

/*

1. SCHEMA DEFINITION:
   - Create Zod schemas in src/validation-schemas/returns/
   - Export BOTH schema AND type alias
   - Use .strict() for security

2. VALIDATOR GENERATION:
   - Run: npm run generate:validators
   - Creates convex/generatedValidators/returns/*.ts
   - 90% memory reduction (no runtime Zod)

3. FUNCTION IMPLEMENTATION:
   - Import types via `import type` (compile-time only)
   - Import validators from generatedValidators/ (runtime)
   - Add returns parameter with v.object(...)

4. TESTING:
   - Use type annotations: `as UserDoc`
   - Or unwrap helpers: `unwrapForTest<UserDoc>(...)`
   - Test utilities handle VObject types
   - Runtime validation still active!

5. BENEFITS:
   - Full type safety (compile-time + runtime)
   - 90% bundle size reduction
   - Zero Zod at runtime
   - Clean test patterns

*/
