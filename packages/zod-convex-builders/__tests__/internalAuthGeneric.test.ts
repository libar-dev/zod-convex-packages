/**
 * @libar-dev/zod-convex-builders - Internal Auth Generic Tests
 *
 * Tests for createGenericInternalBuilders factory that allows projects
 * to define custom context extensions for authentication patterns.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import { v } from 'convex/values';
import { describe, expect, it, vi } from 'vitest';
import {
  createGenericInternalBuilders,
  type GenericContextConfig,
  type ExtendedQueryContext,
} from '../src/internalAuthGeneric';

// Mock types for testing
type TestUserId = string & { __brand: 'TestUserId' };
type TestOrgId = string & { __brand: 'TestOrgId' };

// Custom authentication fields for testing
interface TestAuthFields {
  userId: TestUserId | null;
  orgId: TestOrgId | null;
  permissions: string[];
  isAdmin: boolean;
}

// Minimal builder stub that mimics Convex builder shape
type BuilderConfig = {
  handler: (ctx: any, args: any) => any;
};
type BuilderFunction = (ctx: any, args: any) => Promise<any>;
type Builder = (config: BuilderConfig) => BuilderFunction;

function makeBuilder(): Builder {
  return function builder(config: BuilderConfig): BuilderFunction {
    return async (ctx: any, args: any) => config.handler(ctx, args);
  };
}

// Helper to create mock context config
function createMockContextConfig(
  overrides?: Partial<GenericContextConfig<TestAuthFields>>
): GenericContextConfig<TestAuthFields> {
  return {
    extendContext: (ctx: any): TestAuthFields => {
      // Simulate authentication detection logic
      const isWorkflow = ctx.isWorkflow === true;
      const userId = isWorkflow
        ? ('WORKFLOW_USER' as TestUserId)
        : ctx.userId || null;
      const orgId = ctx.orgId || null;
      const permissions = ctx.permissions || [];
      const isAdmin = isWorkflow || ctx.isAdmin === true;

      return {
        userId,
        orgId,
        permissions,
        isAdmin,
      };
    },
    ...overrides,
  };
}

describe('createGenericInternalBuilders', () => {
  describe('basic functionality', () => {
    it('creates query, mutation, and action builders', () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      expect(builders).toHaveProperty('query');
      expect(builders).toHaveProperty('mutation');
      expect(builders).toHaveProperty('action');
      expect(typeof builders.query).toBe('function');
      expect(typeof builders.mutation).toBe('function');
      expect(typeof builders.action).toBe('function');
    });
  });

  describe('query builder', () => {
    it('extends context with custom fields', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async ctx => ({
          userId: ctx.userId,
          orgId: ctx.orgId,
          permissions: ctx.permissions,
          isAdmin: ctx.isAdmin,
          hasDb: 'db' in ctx,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        {
          db: 'mock-db',
          userId: 'user_123',
          orgId: 'org_456',
          permissions: ['read'],
        },
        {}
      );

      expect(result).toEqual({
        userId: 'user_123',
        orgId: 'org_456',
        permissions: ['read'],
        isAdmin: false,
        hasDb: true,
      });
    });

    it('handles workflow context', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async ctx => ({
          userId: ctx.userId,
          isAdmin: ctx.isAdmin,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn({ isWorkflow: true }, {});

      expect(result).toEqual({
        userId: 'WORKFLOW_USER',
        isAdmin: true,
      });
    });

    it('preserves original context properties', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async ctx => ({
          hasDb: 'db' in ctx,
          hasStorage: 'storage' in ctx,
          hasScheduler: 'scheduler' in ctx,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        { db: 'mock-db', storage: 'mock-storage', scheduler: 'mock-scheduler' },
        {}
      );

      expect(result).toEqual({
        hasDb: true,
        hasStorage: true,
        hasScheduler: true,
      });
    });

    it('works with PropertyValidators args', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {
          id: v.string(),
          includeDeleted: v.optional(v.boolean()),
        },
        handler: async (ctx, args) => ({
          userId: ctx.userId,
          requestedId: args.id,
          includeDeleted: args.includeDeleted ?? false,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        { userId: 'user_123' },
        { id: 'item_456', includeDeleted: true }
      );

      expect(result).toEqual({
        userId: 'user_123',
        requestedId: 'item_456',
        includeDeleted: true,
      });
    });
  });

  describe('mutation builder', () => {
    it('extends context with custom fields', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.mutation({
        args: { data: v.string() },
        handler: async (ctx, args) => ({
          data: args.data,
          userId: ctx.userId,
          orgId: ctx.orgId,
          permissions: ctx.permissions,
          isAdmin: ctx.isAdmin,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        {
          userId: 'user_123',
          orgId: 'org_456',
          permissions: ['read', 'write'],
          isAdmin: true,
        },
        { data: 'test' }
      );

      expect(result).toEqual({
        data: 'test',
        userId: 'user_123',
        orgId: 'org_456',
        permissions: ['read', 'write'],
        isAdmin: true,
      });
    });

    it('handles null values correctly', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.mutation({
        args: {},
        handler: async ctx => ({
          userId: ctx.userId,
          orgId: ctx.orgId,
          hasUser: ctx.userId !== null,
          hasOrg: ctx.orgId !== null,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn({}, {});

      expect(result).toEqual({
        userId: null,
        orgId: null,
        hasUser: false,
        hasOrg: false,
      });
    });
  });

  describe('action builder', () => {
    it('extends context with custom fields', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.action({
        args: {},
        handler: async ctx => ({
          userId: ctx.userId,
          orgId: ctx.orgId,
          permissions: ctx.permissions,
          isAdmin: ctx.isAdmin,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        { userId: 'user_123', orgId: 'org_456', permissions: ['execute'] },
        {}
      );

      expect(result).toEqual({
        userId: 'user_123',
        orgId: 'org_456',
        permissions: ['execute'],
        isAdmin: false,
      });
    });

    it('handles workflow context in actions', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.action({
        args: {},
        handler: async ctx => ({
          userId: ctx.userId,
          isAdmin: ctx.isAdmin,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn({ isWorkflow: true }, {});

      expect(result).toEqual({
        userId: 'WORKFLOW_USER',
        isAdmin: true,
      });
    });
  });

  describe('custom context extensions', () => {
    it('supports different extension patterns', async () => {
      // Test with a different authentication pattern
      interface CustomAuthFields {
        tenantId: string;
        roles: string[];
        features: string[];
      }

      const config: GenericContextConfig<CustomAuthFields> = {
        extendContext: (ctx: any) => ({
          tenantId: ctx.tenantId || 'default',
          roles: ctx.roles || [],
          features: ctx.features || ['basic'],
        }),
      };

      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async ctx => ({
          tenantId: ctx.tenantId,
          roles: ctx.roles,
          features: ctx.features,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        {
          tenantId: 'tenant_123',
          roles: ['admin', 'user'],
          features: ['premium'],
        },
        {}
      );

      expect(result).toEqual({
        tenantId: 'tenant_123',
        roles: ['admin', 'user'],
        features: ['premium'],
      });
    });

    it('supports complex extension functions', async () => {
      const mockExtension = vi.fn().mockReturnValue({
        userId: 'computed_user' as TestUserId,
        orgId: 'computed_org' as TestOrgId,
        permissions: ['computed_permission'],
        isAdmin: true,
      });

      const config: GenericContextConfig<TestAuthFields> = {
        extendContext: mockExtension,
      };

      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async ctx => ({
          userId: ctx.userId,
          orgId: ctx.orgId,
          permissions: ctx.permissions,
          isAdmin: ctx.isAdmin,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn({ db: 'mock-db' }, {});

      expect(mockExtension).toHaveBeenCalledWith(
        expect.objectContaining({ db: 'mock-db' })
      );
      expect(result).toEqual({
        userId: 'computed_user',
        orgId: 'computed_org',
        permissions: ['computed_permission'],
        isAdmin: true,
      });
    });

    it('handles errors in extension functions gracefully', async () => {
      const errorMessage = 'Extension failed';
      const config: GenericContextConfig<TestAuthFields> = {
        extendContext: () => {
          throw new Error(errorMessage);
        },
      };

      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async () => ({ success: true }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      await expect(fn({}, {})).rejects.toThrow(errorMessage);
    });
  });

  describe('type safety', () => {
    it('maintains type safety for extended context', async () => {
      const config = createMockContextConfig();
      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      // Type test - this should compile with proper types
      const fn = builders.query({
        args: {},
        handler: async (ctx: ExtendedQueryContext<TestAuthFields>) => {
          // These properties should exist on the extended context
          const userId: TestUserId | null = ctx.userId;
          const orgId: TestOrgId | null = ctx.orgId;
          const permissions: string[] = ctx.permissions;
          const isAdmin: boolean = ctx.isAdmin;

          return { userId, orgId, permissions, isAdmin };
        },
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        {
          userId: 'user_123',
          orgId: 'org_456',
          permissions: ['read'],
          isAdmin: false,
        },
        {}
      );

      expect(result).toBeDefined();
    });
  });

  describe('integration scenarios', () => {
    it('works with complex authentication scenarios', async () => {
      interface ComplexAuthFields {
        userId: string | null;
        organizationId: string | null;
        teamIds: string[];
        permissions: {
          global: string[];
          organization: string[];
          team: Record<string, string[]>;
        };
        metadata: {
          lastActive: number;
          sessionId: string;
        };
      }

      const config: GenericContextConfig<ComplexAuthFields> = {
        extendContext: (ctx: any) => ({
          userId: ctx.userId || null,
          organizationId: ctx.organizationId || null,
          teamIds: ctx.teamIds || [],
          permissions: ctx.permissions || {
            global: [],
            organization: [],
            team: {},
          },
          metadata: ctx.metadata || {
            lastActive: Date.now(),
            sessionId: 'session_default',
          },
        }),
      };

      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.mutation({
        args: { action: v.string() },
        handler: async (ctx, args) => ({
          action: args.action,
          userId: ctx.userId,
          hasOrgAccess: ctx.organizationId !== null,
          teamCount: ctx.teamIds.length,
          globalPermissions: ctx.permissions.global,
          sessionId: ctx.metadata.sessionId,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await fn(
        {
          userId: 'user_123',
          organizationId: 'org_456',
          teamIds: ['team_1', 'team_2'],
          permissions: {
            global: ['read'],
            organization: ['write'],
            team: { team_1: ['admin'] },
          },
          metadata: {
            lastActive: 1234567890,
            sessionId: 'session_abc',
          },
        },
        { action: 'update' }
      );

      expect(result).toEqual({
        action: 'update',
        userId: 'user_123',
        hasOrgAccess: true,
        teamCount: 2,
        globalPermissions: ['read'],
        sessionId: 'session_abc',
      });
    });

    it('supports minimal context extension', async () => {
      // Test with minimal extension - just adding a single field
      interface MinimalAuthFields {
        authenticated: boolean;
      }

      const config: GenericContextConfig<MinimalAuthFields> = {
        extendContext: (ctx: any) => ({
          authenticated: !!ctx.userId,
        }),
      };

      const builders = createGenericInternalBuilders(config, {
        query: makeBuilder() as any,
        mutation: makeBuilder() as any,
        action: makeBuilder() as any,
      });

      const fn = builders.query({
        args: {},
        handler: async ctx => ({
          authenticated: ctx.authenticated,
        }),
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const authenticatedResult = await fn({ userId: 'user_123' }, {});
      expect(authenticatedResult).toEqual({ authenticated: true });

      const unauthenticatedResult = await fn({}, {});
      expect(unauthenticatedResult).toEqual({ authenticated: false });
    });
  });
});
