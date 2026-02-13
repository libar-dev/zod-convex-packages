/**
 * @libar-dev/zod-convex-builders - Authentication Wrappers Tests
 *
 * Comprehensive tests for createAuthWrappers factory and all authentication-aware builders.
 * Tests cover workflow contexts, authentication flows, role verification, and error handling.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAuthWrappers, type AuthConfig } from '../src/authWrappers';
import type { GenericDataModel } from 'convex/server';
import type { WorkflowUserId } from '../src/types/branded';

// Minimal builder stub that mimics Convex builder shape
function makeBuilder(): (config: {
  handler: (ctx: any, args: any) => any;
}) => (ctx: any, args: any) => Promise<any> {
  return function builder(config: { handler: (ctx: any, args: any) => any }) {
    return async (ctx: any, args: any) => config.handler(ctx, args);
  };
}

// Mock types for testing
type TestUserId = string & { __brand: 'TestUserId' };
type TestMembership = {
  companyId: string;
  role: 'admin' | 'member';
};

// Test helper to create mock AuthConfig
function createMockAuthConfig(
  overrides?: Partial<AuthConfig<GenericDataModel, TestUserId, TestMembership>>
): AuthConfig<GenericDataModel, TestUserId, TestMembership> {
  const logInfo = vi.fn();
  const logError = vi.fn();

  return {
    isWorkflowContext: (ctx: any): boolean => ctx.isWorkflow === true,
    getAuthenticatedUserId: async (ctx: any): Promise<TestUserId> => {
      if (ctx.userId === undefined) {
        throw new Error('User not authenticated');
      }
      return ctx.userId as TestUserId;
    },
    getAuthenticatedUserIdOrNull: async (
      ctx: any
    ): Promise<TestUserId | null> => {
      return (ctx.userId as TestUserId | null) || null;
    },
    getUserMemberships: async (
      _ctx: any,
      userId: TestUserId
    ): Promise<TestMembership[]> => {
      // Mock membership lookup
      if (userId === 'admin-user') {
        return [
          { companyId: 'company-1', role: 'admin' as const },
        ] as TestMembership[];
      }
      if (userId === 'regular-user') {
        return [
          { companyId: 'company-1', role: 'member' as const },
        ] as TestMembership[];
      }
      return [] as TestMembership[];
    },
    workflowUserMarker: 'WORKFLOW_USER' as WorkflowUserId,
    log: {
      info: logInfo,
      error: logError,
    },
    ...overrides,
  };
}

describe('createAuthWrappers factory', () => {
  it('creates builders with minimal config (no admin builders)', () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Standard builders should exist
    expect(builders.zAuthenticatedQuery).toBeDefined();
    expect(builders.zAuthenticatedMutation).toBeDefined();
    expect(builders.zAuthenticatedAction).toBeDefined();
    expect(builders.zOptionalAuthQuery).toBeDefined();
    expect(builders.zOptionalAuthMutation).toBeDefined();

    // Admin builders should NOT exist (no isAdminRole provided)
    expect(builders.zAdminQuery).toBeUndefined();
    expect(builders.zAdminMutation).toBeUndefined();
  });

  it('creates admin builders when isAdminRole is provided', () => {
    const config = createMockAuthConfig({
      isAdminRole: (membership: TestMembership) => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Admin builders should exist
    expect(builders.zAdminQuery).toBeDefined();
    expect(builders.zAdminMutation).toBeDefined();
  });

  it('uses custom error constructor for admin access errors', async () => {
    class CustomAuthError extends Error {
      constructor(message: string) {
        super(`[AUTH] ${message}`);
        this.name = 'CustomAuthError';
      }
    }

    const config = createMockAuthConfig({
      errorConstructor: CustomAuthError,
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminQuery exists
    if (!builders.zAdminQuery) {
      throw new Error('zAdminQuery should exist when isAdminRole is provided');
    }

    const fn = builders.zAdminQuery({
      args: z.object({}),
      handler: async ctx => ({ userId: ctx.userId }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    // Regular user (non-admin) should throw custom error
    await expect(() => fn({ userId: 'regular-user' }, {})).rejects.toThrow(
      CustomAuthError
    );
    await expect(() => fn({ userId: 'regular-user' }, {})).rejects.toThrow(
      '[AUTH] Admin access required'
    );
  });
});

describe('zAuthenticatedQuery', () => {
  it('handles workflow context and injects workflow user marker', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.memberships).toEqual([]);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAuthenticatedQuery',
        event: 'WorkflowContext_Detected',
      })
    );
  });

  it('authenticates standard context and injects userId + memberships', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        membershipCount: ctx.memberships.length,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ userId: 'admin-user' }, {});

    expect(result.userId).toBe('admin-user');
    expect(result.membershipCount).toBe(1);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAuthenticatedQuery',
        event: 'Authentication_Successful',
        userId: 'admin-user',
        membershipCount: 1,
      })
    );
  });

  it('throws error when authentication fails', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedQuery({
      args: z.object({}),
      handler: async ctx => ({ userId: ctx.userId }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    // Unauthenticated context (no userId)
    await expect(() => fn({}, {})).rejects.toThrow('User not authenticated');
  });

  it('preserves original context properties', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedQuery({
      args: z.object({}),
      handler: async ctx => ({
        hasDb: 'db' in ctx,
        hasStorage: 'storage' in ctx,
        hasUserId: 'userId' in ctx,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn(
      { userId: 'admin-user', db: 'mock-db', storage: 'mock-storage' },
      {}
    );

    expect(result.hasDb).toBe(true);
    expect(result.hasStorage).toBe(true);
    expect(result.hasUserId).toBe(true);
  });
});

describe('zAuthenticatedMutation', () => {
  it('handles workflow context correctly', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedMutation({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.memberships).toEqual([]);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAuthenticatedMutation',
        event: 'WorkflowContext_Detected',
      })
    );
  });

  it('authenticates and injects userId + memberships', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedMutation({
      args: z.object({ name: z.string() }),
      handler: async (ctx, args) => ({
        name: args.name,
        userId: ctx.userId,
        membershipCount: ctx.memberships.length,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ userId: 'regular-user' }, { name: 'Test' });

    expect(result.userId).toBe('regular-user');
    expect(result.membershipCount).toBe(1);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAuthenticatedMutation',
        event: 'Authentication_Successful',
      })
    );
  });

  it('throws on authentication failure', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedMutation({
      args: z.object({}),
      handler: async ctx => ({ userId: ctx.userId }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    await expect(() => fn({}, {})).rejects.toThrow('User not authenticated');
  });
});

describe('zAuthenticatedAction', () => {
  it('handles workflow context for actions', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedAction({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.memberships).toEqual([]);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAuthenticatedAction',
        event: 'WorkflowContext_Detected',
      })
    );
  });

  it('sets userId to null for non-workflow action contexts', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedAction({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({}, {});

    // Actions get userId: null for non-workflow contexts
    expect(result.userId).toBeNull();
    expect(result.memberships).toEqual([]);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAuthenticatedAction',
        event: 'Action_Context_Prepared',
      })
    );
  });
});

describe('zOptionalAuthQuery', () => {
  it('handles workflow context', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zOptionalAuthQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.memberships).toEqual([]);
  });

  it('returns userId and memberships for authenticated user', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zOptionalAuthQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        membershipCount: ctx.memberships?.length || 0,
        authenticated: ctx.userId !== null,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ userId: 'admin-user' }, {});

    expect(result.userId).toBe('admin-user');
    expect(result.membershipCount).toBe(1);
    expect(result.authenticated).toBe(true);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zOptionalAuthQuery',
        event: 'OptionalAuth_Processed',
        authenticated: true,
      })
    );
  });

  it('returns null userId and memberships for unauthenticated user', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zOptionalAuthQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
        authenticated: ctx.userId !== null,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({}, {});

    expect(result.userId).toBeNull();
    expect(result.memberships).toBeNull();
    expect(result.authenticated).toBe(false);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zOptionalAuthQuery',
        event: 'OptionalAuth_Processed',
        authenticated: false,
      })
    );
  });
});

describe('zOptionalAuthMutation', () => {
  it('handles workflow context', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zOptionalAuthMutation({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.memberships).toEqual([]);
  });

  it('handles authenticated user', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zOptionalAuthMutation({
      args: z.object({ data: z.string() }),
      handler: async (ctx, args) => ({
        data: args.data,
        userId: ctx.userId,
        authenticated: ctx.userId !== null,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ userId: 'regular-user' }, { data: 'test' });

    expect(result.userId).toBe('regular-user');
    expect(result.authenticated).toBe(true);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zOptionalAuthMutation',
        event: 'OptionalAuth_Processed',
        authenticated: true,
      })
    );
  });

  it('handles unauthenticated user', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zOptionalAuthMutation({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        authenticated: ctx.userId !== null,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({}, {});

    expect(result.userId).toBeNull();
    expect(result.authenticated).toBe(false);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zOptionalAuthMutation',
        event: 'OptionalAuth_Processed',
        authenticated: false,
      })
    );
  });
});

describe('zAdminQuery (optional)', () => {
  it('grants admin access automatically for workflow contexts', async () => {
    const config = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminQuery exists
    if (!builders.zAdminQuery) {
      throw new Error('zAdminQuery should exist when isAdminRole is provided');
    }

    const fn = builders.zAdminQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        isAdmin: ctx.isAdmin,
        memberships: ctx.memberships,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.isAdmin).toBe(true);
    expect(result.memberships).toEqual([]);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAdminQuery',
        event: 'WorkflowContext_Admin_Access',
      })
    );
  });

  it('verifies admin role successfully for admin user', async () => {
    const config = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminQuery exists
    if (!builders.zAdminQuery) {
      throw new Error('zAdminQuery should exist when isAdminRole is provided');
    }

    const fn = builders.zAdminQuery({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        isAdmin: ctx.isAdmin,
        membershipCount: ctx.memberships.length,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ userId: 'admin-user' }, {});

    expect(result.userId).toBe('admin-user');
    expect(result.isAdmin).toBe(true);
    expect(result.membershipCount).toBe(1);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAdminQuery',
        event: 'AdminAuth_Successful',
      })
    );
  });

  it('denies access for non-admin user and throws error', async () => {
    const config = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminQuery exists
    if (!builders.zAdminQuery) {
      throw new Error('zAdminQuery should exist when isAdminRole is provided');
    }

    const fn = builders.zAdminQuery({
      args: z.object({}),
      handler: async ctx => ({ userId: ctx.userId }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    // Regular user (non-admin) should be denied
    await expect(() => fn({ userId: 'regular-user' }, {})).rejects.toThrow(
      'Admin access required'
    );

    expect(config.log.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAdminQuery',
        event: 'AdminAccess_Denied',
        userId: 'regular-user',
      })
    );
  });

  it('is only created when isAdminRole is provided in config', () => {
    const configWithoutAdmin = createMockAuthConfig();
    const buildersWithoutAdmin = createAuthWrappers(configWithoutAdmin, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    expect(buildersWithoutAdmin.zAdminQuery).toBeUndefined();

    const configWithAdmin = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const buildersWithAdmin = createAuthWrappers(configWithAdmin, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    expect(buildersWithAdmin.zAdminQuery).toBeDefined();
  });
});

describe('zAdminMutation (optional)', () => {
  it('grants admin access for workflow contexts', async () => {
    const config = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminMutation exists
    if (!builders.zAdminMutation) {
      throw new Error(
        'zAdminMutation should exist when isAdminRole is provided'
      );
    }

    const fn = builders.zAdminMutation({
      args: z.object({}),
      handler: async ctx => ({
        userId: ctx.userId,
        isAdmin: ctx.isAdmin,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ isWorkflow: true }, {});

    expect(result.userId).toBe('WORKFLOW_USER');
    expect(result.isAdmin).toBe(true);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAdminMutation',
        event: 'WorkflowContext_Admin_Access',
      })
    );
  });

  it('verifies admin role successfully', async () => {
    const config = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminMutation exists
    if (!builders.zAdminMutation) {
      throw new Error(
        'zAdminMutation should exist when isAdminRole is provided'
      );
    }

    const fn = builders.zAdminMutation({
      args: z.object({ action: z.string() }),
      handler: async (ctx, args) => ({
        action: args.action,
        userId: ctx.userId,
        isAdmin: ctx.isAdmin,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ userId: 'admin-user' }, { action: 'delete' });

    expect(result.userId).toBe('admin-user');
    expect(result.isAdmin).toBe(true);
    expect(config.log.info).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAdminMutation',
        event: 'AdminAuth_Successful',
      })
    );
  });

  it('denies access for non-admin user', async () => {
    const config = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type guard: isAdminRole is provided, so zAdminMutation exists
    if (!builders.zAdminMutation) {
      throw new Error(
        'zAdminMutation should exist when isAdminRole is provided'
      );
    }

    const fn = builders.zAdminMutation({
      args: z.object({}),
      handler: async ctx => ({ userId: ctx.userId }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    await expect(() => fn({ userId: 'regular-user' }, {})).rejects.toThrow(
      'Admin access required'
    );

    expect(config.log.error).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        component: 'zAdminMutation',
        event: 'AdminAccess_Denied',
      })
    );
  });
});

describe('Integration scenarios', () => {
  it('creates all standard builders correctly', () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const builderNames = Object.keys(builders);
    expect(builderNames).toContain('zAuthenticatedQuery');
    expect(builderNames).toContain('zAuthenticatedMutation');
    expect(builderNames).toContain('zAuthenticatedAction');
    expect(builderNames).toContain('zOptionalAuthQuery');
    expect(builderNames).toContain('zOptionalAuthMutation');
    expect(builderNames).toHaveLength(5); // No admin builders
  });

  it('creates admin builders only when isAdminRole is provided', () => {
    const configWithAdmin = createMockAuthConfig({
      isAdminRole: membership => membership.role === 'admin',
    });
    const buildersWithAdmin = createAuthWrappers(configWithAdmin, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const builderNames = Object.keys(buildersWithAdmin);
    expect(builderNames).toContain('zAdminQuery');
    expect(builderNames).toContain('zAdminMutation');
    expect(builderNames).toHaveLength(7); // All builders including admin
  });

  it('handles empty memberships array correctly', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    const fn = builders.zAuthenticatedQuery({
      args: z.object({}),
      handler: async ctx => ({
        membershipCount: ctx.memberships.length,
        hasMemberships: ctx.memberships.length > 0,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    // User with no memberships
    const result = await fn({ userId: 'no-membership-user' }, {});

    expect(result.membershipCount).toBe(0);
    expect(result.hasMemberships).toBe(false);
  });

  it('preserves context type safety across all builders', async () => {
    const config = createMockAuthConfig();
    const builders = createAuthWrappers(config, {
      query: makeBuilder() as any,
      mutation: makeBuilder() as any,
      action: makeBuilder() as any,
    });

    // Type-safety test: all builders should preserve original context + add auth fields
    const queryFn = builders.zAuthenticatedQuery({
      args: z.object({}),
      handler: async ctx => ({
        hasDb: 'db' in ctx,
        hasUserId: 'userId' in ctx,
        hasMemberships: 'memberships' in ctx,
      }),
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await queryFn({ userId: 'admin-user', db: 'mock-db' }, {});

    expect(result.hasDb).toBe(true);
    expect(result.hasUserId).toBe(true);
    expect(result.hasMemberships).toBe(true);
  });
});
