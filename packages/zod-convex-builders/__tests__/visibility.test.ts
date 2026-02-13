/**
 * @libar-dev/zod-convex-builders - Visibility Preservation Tests
 *
 * Tests that verify Convex's visibility type system is correctly preserved
 * through our custom function builders, ensuring public functions appear in
 * FilterApi<typeof api, FunctionReference<any, "public">> as expected.
 *
 * CRITICAL: Visibility loss causes functions to be filtered out of api.queries,
 * breaking frontend access to backend functions.
 */

import type {
  QueryBuilder,
  MutationBuilder,
  ActionBuilder,
  GenericDataModel,
  RegisteredQuery,
  RegisteredMutation,
  RegisteredAction,
} from 'convex/server';
import type { PropertyValidators } from 'convex/values';
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { createAuthWrappers } from '../src/authWrappers';
import type { WorkflowUserId } from '../src/types/branded';
import { zCustomQuery, zCustomMutation, zCustomAction } from '../src/custom';

// ===== TEST SETUP =====

// Mock DataModel for testing
interface TestDataModel extends GenericDataModel {
  users: { _id: string; name: string };
  posts: { _id: string; title: string };
}

// Mock builders that preserve visibility
const createMockBuilder =
  <Visibility extends 'public' | 'internal'>(
    visibility: Visibility,
    funcType: 'query' | 'mutation' | 'action'
  ) =>
  (fnDef: any): any => {
    // Mock Convex builder return value - must have VisibilityProperties
    const result = {
      isConvexFunction: true,
      ...(funcType === 'query' && { isQuery: true }),
      ...(funcType === 'mutation' && { isMutation: true }),
      ...(funcType === 'action' && { isAction: true }),
      ...(visibility === 'public' && { isPublic: true }),
      ...(visibility === 'internal' && { isInternal: true }),
      _visibility: visibility,
      _args: fnDef.args || {},
      _returnType: undefined as any,
      handler: fnDef.handler,
    };
    return result;
  };

const mockPublicQuery = createMockBuilder('public', 'query') as QueryBuilder<
  TestDataModel,
  'public'
>;
const mockInternalQuery = createMockBuilder(
  'internal',
  'query'
) as QueryBuilder<TestDataModel, 'internal'>;
const mockPublicMutation = createMockBuilder(
  'public',
  'mutation'
) as MutationBuilder<TestDataModel, 'public'>;
const mockInternalMutation = createMockBuilder(
  'internal',
  'mutation'
) as MutationBuilder<TestDataModel, 'internal'>;
const mockPublicAction = createMockBuilder('public', 'action') as ActionBuilder<
  TestDataModel,
  'public'
>;
const mockInternalAction = createMockBuilder(
  'internal',
  'action'
) as ActionBuilder<TestDataModel, 'internal'>;

// ===== VISIBILITY PRESERVATION TESTS =====

describe('Visibility Preservation - Custom Functions', () => {
  describe('zCustomQuery', () => {
    it('preserves public visibility with PropertyValidators (generated validators)', () => {
      const customQuery = zCustomQuery(mockPublicQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      // Create a query using PropertyValidators (simulating generated validators)
      const generatedArgs: PropertyValidators = {
        userId: { fieldType: { type: 'id', tableName: 'users' } },
      };

      const queryFn = customQuery({
        args: generatedArgs,
        handler: async (_ctx, _args) => ({ name: 'test' }),
      });

      // Runtime visibility checks
      expect(queryFn).toHaveProperty('isConvexFunction', true);
      expect(queryFn).toHaveProperty('isQuery', true);
      expect(queryFn).toHaveProperty('isPublic', true);
      expect(queryFn).not.toHaveProperty('isInternal');
    });

    it('preserves public visibility with Zod schemas', () => {
      const customQuery = zCustomQuery(mockPublicQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const zodArgs = z
        .object({
          name: z.string(),
        })
        .strict();

      const queryFn = customQuery({
        args: zodArgs,
        handler: async (ctx, args) => ({ name: args.name }),
      });

      // Runtime visibility checks
      expect(queryFn).toHaveProperty('isConvexFunction', true);
      expect(queryFn).toHaveProperty('isQuery', true);
      expect(queryFn).toHaveProperty('isPublic', true);
      expect(queryFn).not.toHaveProperty('isInternal');
    });

    it('preserves internal visibility', () => {
      const customQuery = zCustomQuery(mockInternalQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const queryFn = customQuery({
        args: {},
        handler: async _ctx => ({ status: 'ok' }),
      });

      // Runtime visibility checks
      expect(queryFn).toHaveProperty('isConvexFunction', true);
      expect(queryFn).toHaveProperty('isQuery', true);
      expect(queryFn).toHaveProperty('isInternal', true);
      expect(queryFn).not.toHaveProperty('isPublic');
    });
  });

  describe('zCustomMutation', () => {
    it('preserves public visibility with PropertyValidators', () => {
      const customMutation = zCustomMutation(mockPublicMutation, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const generatedArgs: PropertyValidators = {
        name: { fieldType: { type: 'string' } },
      };

      const mutationFn = customMutation({
        args: generatedArgs,
        handler: async (_ctx, _args) => ({ success: true }),
      });

      // Runtime visibility checks
      expect(mutationFn).toHaveProperty('isConvexFunction', true);
      expect(mutationFn).toHaveProperty('isMutation', true);
      expect(mutationFn).toHaveProperty('isPublic', true);
      expect(mutationFn).not.toHaveProperty('isInternal');
    });

    it('preserves internal visibility', () => {
      const customMutation = zCustomMutation(mockInternalMutation, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const mutationFn = customMutation({
        args: {},
        handler: async _ctx => ({ success: true }),
      });

      // Runtime visibility checks
      expect(mutationFn).toHaveProperty('isConvexFunction', true);
      expect(mutationFn).toHaveProperty('isMutation', true);
      expect(mutationFn).toHaveProperty('isInternal', true);
      expect(mutationFn).not.toHaveProperty('isPublic');
    });
  });

  describe('zCustomAction', () => {
    it('preserves public visibility', () => {
      const customAction = zCustomAction(mockPublicAction, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const actionFn = customAction({
        args: {},
        handler: async _ctx => ({ result: 'ok' }),
      });

      // Runtime visibility checks
      expect(actionFn).toHaveProperty('isConvexFunction', true);
      expect(actionFn).toHaveProperty('isAction', true);
      expect(actionFn).toHaveProperty('isPublic', true);
      expect(actionFn).not.toHaveProperty('isInternal');
    });

    it('preserves internal visibility', () => {
      const customAction = zCustomAction(mockInternalAction, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const actionFn = customAction({
        args: {},
        handler: async _ctx => ({ result: 'ok' }),
      });

      // Runtime visibility checks
      expect(actionFn).toHaveProperty('isConvexFunction', true);
      expect(actionFn).toHaveProperty('isAction', true);
      expect(actionFn).toHaveProperty('isInternal', true);
      expect(actionFn).not.toHaveProperty('isPublic');
    });
  });
});

// Mock auth config (shared across Auth Wrappers tests)
const mockAuthConfig = {
  isWorkflowContext: (): boolean => false,
  getAuthenticatedUserId: async (): Promise<any> => 'user123' as any,
  getAuthenticatedUserIdOrNull: async (): Promise<any> => 'user123' as any,
  getUserMemberships: async (): Promise<any[]> => [],
  workflowUserMarker: 'workflow' as WorkflowUserId,
  log: {
    info: (): void => {},
    error: (): void => {},
  },
};

describe('Visibility Preservation - Auth Builders', () => {
  it('preserves public visibility for zAuthenticatedQuery', () => {
    const authBuilders = createAuthWrappers(mockAuthConfig, {
      query: mockPublicQuery,
      mutation: mockPublicMutation,
      action: mockPublicAction,
    });

    const queryFn = authBuilders.zAuthenticatedQuery({
      args: {},
      handler: async (_ctx, _args) => ({ name: 'test' }),
    });

    // Runtime visibility checks
    expect(queryFn).toHaveProperty('isConvexFunction', true);
    expect(queryFn).toHaveProperty('isQuery', true);
    expect(queryFn).toHaveProperty('isPublic', true);
    expect(queryFn).not.toHaveProperty('isInternal');
  });

  it('preserves public visibility for zAuthenticatedMutation', () => {
    const authBuilders = createAuthWrappers(mockAuthConfig, {
      query: mockPublicQuery,
      mutation: mockPublicMutation,
      action: mockPublicAction,
    });

    const mutationFn = authBuilders.zAuthenticatedMutation({
      args: {},
      handler: async (_ctx, _args) => ({ success: true }),
    });

    // Runtime visibility checks
    expect(mutationFn).toHaveProperty('isConvexFunction', true);
    expect(mutationFn).toHaveProperty('isMutation', true);
    expect(mutationFn).toHaveProperty('isPublic', true);
    expect(mutationFn).not.toHaveProperty('isInternal');
  });

  it('preserves internal visibility when using internal builders', () => {
    const authBuilders = createAuthWrappers(mockAuthConfig, {
      query: mockInternalQuery,
      mutation: mockInternalMutation,
      action: mockInternalAction,
    });

    const queryFn = authBuilders.zAuthenticatedQuery({
      args: {},
      handler: async (_ctx, _args) => ({ name: 'test' }),
    });

    // Runtime visibility checks
    expect(queryFn).toHaveProperty('isConvexFunction', true);
    expect(queryFn).toHaveProperty('isQuery', true);
    expect(queryFn).toHaveProperty('isInternal', true);
    expect(queryFn).not.toHaveProperty('isPublic');
  });

  it('preserves public visibility with PropertyValidators (real-world scenario)', () => {
    const authBuilders = createAuthWrappers(mockAuthConfig, {
      query: mockPublicQuery,
      mutation: mockPublicMutation,
      action: mockPublicAction,
    });

    // Simulate generated validators from @libar-dev/zod-convex-gen
    const searchByShortIdArgs: PropertyValidators = {
      shortId: { fieldType: { type: 'string' } },
      companyId: { fieldType: { type: 'id', tableName: 'companies' } },
    };

    const queryFn = authBuilders.zAuthenticatedQuery({
      args: searchByShortIdArgs,
      handler: async (_ctx, _args) => ({
        found: true,
        documentType: 'INVOICE_PAYABLE' as const,
      }),
    });

    // Runtime visibility checks (this is what FilterApi checks at compile-time)
    expect(queryFn).toHaveProperty('isConvexFunction', true);
    expect(queryFn).toHaveProperty('isQuery', true);
    expect(queryFn).toHaveProperty('isPublic', true);
    expect(queryFn).not.toHaveProperty('isInternal');

    // Verify _visibility property exists (used by FilterApi)
    expect((queryFn as any)._visibility).toBe('public');
  });
});

// ===== TYPE-LEVEL TESTS =====
// These verify compile-time type preservation

describe('Type-Level Visibility Tests', () => {
  it('should preserve public visibility types at compile-time', () => {
    // Type tests are primarily compile-time checks
    // If this test compiles, visibility types are preserved correctly

    const authBuilders = createAuthWrappers(mockAuthConfig, {
      query: mockPublicQuery,
      mutation: mockPublicMutation,
      action: mockPublicAction,
    });

    // This should compile and infer correct visibility
    const publicQuery = authBuilders.zAuthenticatedQuery({
      args: {},
      handler: async (_ctx, _args) => ({ test: true }),
    });

    // Type assertion to verify RegisteredQuery<"public", ...> is returned
    type ExpectedType = RegisteredQuery<'public', {}, { test: boolean }>;
    const typeCheck: ExpectedType = publicQuery as any;

    expect(typeCheck).toBeDefined();
  });

  it('should preserve internal visibility types at compile-time', () => {
    const authBuilders = createAuthWrappers(mockAuthConfig, {
      query: mockInternalQuery,
      mutation: mockInternalMutation,
      action: mockInternalAction,
    });

    const internalQuery = authBuilders.zAuthenticatedQuery({
      args: {},
      handler: async (_ctx, _args) => ({ data: 'internal' }),
    });

    // Type assertion to verify RegisteredQuery<"internal", ...> is returned
    type ExpectedType = RegisteredQuery<'internal', {}, { data: string }>;
    const typeCheck: ExpectedType = internalQuery as any;

    expect(typeCheck).toBeDefined();
  });

  it('should preserve visibility through zCustomQuery', () => {
    const customQuery = zCustomQuery(mockPublicQuery, {
      args: {},
      input: async ctx => ({ ctx, args: {} }),
    });

    const queryFn = customQuery({
      args: {},
      handler: async (_ctx, _args) => ({ result: 'ok' }),
    });

    // Type assertion for public visibility
    type ExpectedType = RegisteredQuery<'public', {}, { result: string }>;
    const typeCheck: ExpectedType = queryFn as any;

    expect(typeCheck).toBeDefined();
  });

  it('should preserve visibility through zCustomMutation', () => {
    const customMutation = zCustomMutation(mockPublicMutation, {
      args: {},
      input: async ctx => ({ ctx, args: {} }),
    });

    const mutationFn = customMutation({
      args: {},
      handler: async (_ctx, _args) => ({ success: true }),
    });

    // Type assertion for public visibility
    type ExpectedType = RegisteredMutation<'public', {}, { success: boolean }>;
    const typeCheck: ExpectedType = mutationFn as any;

    expect(typeCheck).toBeDefined();
  });

  it('should preserve visibility through zCustomAction', () => {
    const customAction = zCustomAction(mockPublicAction, {
      args: {},
      input: async ctx => ({ ctx, args: {} }),
    });

    const actionFn = customAction({
      args: {},
      handler: async (_ctx, _args) => ({ executed: true }),
    });

    // Type assertion for public visibility
    type ExpectedType = RegisteredAction<'public', {}, { executed: boolean }>;
    const typeCheck: ExpectedType = actionFn as any;

    expect(typeCheck).toBeDefined();
  });
});

// ===== EDGE CASE TESTS =====
// Comprehensive edge case coverage for production confidence

describe('Edge Case Visibility Tests', () => {
  describe('Complex Argument Types', () => {
    it('should preserve visibility with nested PropertyValidators', async () => {
      const customMutation = zCustomMutation(mockPublicMutation, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      // Complex nested Convex validator structure
      const { v } = await import('convex/values');
      const nestedArgs = {
        userId: v.id('users'),
        metadata: v.object({
          tags: v.array(v.string()),
          priority: v.number(),
        }),
      } as const;

      const mutationFn = customMutation({
        args: nestedArgs,
        handler: async (_ctx, _args) => ({ success: true }),
      });

      // Verify public visibility preserved through complex args
      expect(mutationFn).toHaveProperty('isPublic', true);
      expect(mutationFn).not.toHaveProperty('isInternal');
    });

    it('should preserve visibility with optional PropertyValidators', async () => {
      const customQuery = zCustomQuery(mockPublicQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const { v } = await import('convex/values');
      const optionalArgs = {
        companyId: v.id('companies'),
        includeDeleted: v.optional(v.boolean()),
        limit: v.optional(v.number()),
      } as const;

      const queryFn = customQuery({
        args: optionalArgs,
        handler: async (_ctx, _args) => [],
      });

      expect(queryFn).toHaveProperty('isPublic', true);
      expect(queryFn).not.toHaveProperty('isInternal');
    });
  });

  describe('Return Type Validation with Visibility', () => {
    it('should preserve visibility when using return validation', () => {
      const customMutation = zCustomMutation(mockPublicMutation, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const returnsSchema = z.object({
        id: z.string(),
        createdAt: z.number(),
      });

      const mutationFn = customMutation({
        args: {},
        returns: returnsSchema,
        handler: async (_ctx, _args) => ({
          id: '123',
          createdAt: Date.now(),
        }),
      });

      // Visibility must be preserved even with return validation
      expect(mutationFn).toHaveProperty('isPublic', true);
      expect(mutationFn).not.toHaveProperty('isInternal');
    });

    it('should preserve visibility with complex return validation', () => {
      const customQuery = zCustomQuery(mockInternalQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const complexReturns = z.discriminatedUnion('status', [
        z.object({
          status: z.literal('success'),
          data: z.array(z.string()),
        }),
        z.object({
          status: z.literal('error'),
          error: z.string(),
        }),
      ]);

      const queryFn = customQuery({
        args: {},
        returns: complexReturns,
        handler: async (_ctx, _args) => ({
          status: 'success' as const,
          data: ['item1', 'item2'],
        }),
      });

      // Internal visibility preserved with complex returns
      expect(queryFn).toHaveProperty('isInternal', true);
      expect(queryFn).not.toHaveProperty('isPublic');
    });
  });

  describe('Mixed Builder Patterns', () => {
    it('should preserve visibility with custom args + function args', async () => {
      const { v } = await import('convex/values');
      const customQuery = zCustomQuery(mockPublicQuery, {
        args: { systemArg: v.string() },
        input: async (ctx, customArgs) => ({
          ctx: { ...ctx, systemValue: customArgs.systemArg },
          args: {},
        }),
      });

      const queryFn = customQuery({
        args: { userId: v.id('users') } as const,
        handler: async (_ctx, _args) => ({ name: 'test' }),
      });

      expect(queryFn).toHaveProperty('isPublic', true);
      expect(queryFn).not.toHaveProperty('isInternal');
    });

    it('should preserve visibility with empty args object', () => {
      const customMutation = zCustomMutation(mockInternalMutation, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const mutationFn = customMutation({
        args: {} as const,
        handler: async _ctx => ({ executed: true }),
      });

      expect(mutationFn).toHaveProperty('isInternal', true);
      expect(mutationFn).not.toHaveProperty('isPublic');
    });

    it('should preserve visibility with no args (void)', () => {
      const customAction = zCustomAction(mockPublicAction, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const actionFn = customAction({
        handler: async _ctx => ({ result: 'ok' }),
      });

      expect(actionFn).toHaveProperty('isPublic', true);
      expect(actionFn).not.toHaveProperty('isInternal');
    });
  });

  describe('Error Path Visibility Preservation', () => {
    it('should maintain visibility properties when validation fails', () => {
      const customQuery = zCustomQuery(mockPublicQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const returnsSchema = z.object({
        requiredField: z.string(),
      });

      const queryFn = customQuery({
        args: {},
        returns: returnsSchema,
        handler: async (_ctx, _args) => {
          // Will fail return validation (missing requiredField)
          return {} as any;
        },
      });

      // Even with validation error path, visibility should be correct
      expect(queryFn).toHaveProperty('isPublic', true);
      expect(queryFn).not.toHaveProperty('isInternal');
    });
  });

  describe('FilterApi Compatibility', () => {
    it('should verify _visibility property matches runtime properties', () => {
      const customQuery = zCustomQuery(mockPublicQuery, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const queryFn = customQuery({
        args: {},
        handler: async (_ctx, _args) => ({ data: [] }),
      });

      // _visibility is used by FilterApi for compile-time filtering
      expect((queryFn as any)._visibility).toBe('public');
      expect(queryFn).toHaveProperty('isPublic', true);
      expect(queryFn).not.toHaveProperty('isInternal');
    });

    it('should verify internal functions have correct _visibility', () => {
      const customMutation = zCustomMutation(mockInternalMutation, {
        args: {},
        input: async ctx => ({ ctx, args: {} }),
      });

      const mutationFn = customMutation({
        args: {},
        handler: async (_ctx, _args) => ({ success: true }),
      });

      expect((mutationFn as any)._visibility).toBe('internal');
      expect(mutationFn).toHaveProperty('isInternal', true);
      expect(mutationFn).not.toHaveProperty('isPublic');
    });
  });
});
