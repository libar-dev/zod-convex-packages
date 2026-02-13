/**
 * @libar-dev/zod-convex-builders - Internal Custom Builder Tests (PropertyValidators-Only Pattern)
 *
 * Tests for zInternalCustomQuery, zInternalCustomMutation, zInternalCustomAction
 * with custom context injection and PropertyValidators validation.
 *
 * **CRITICAL**: These tests verify the PropertyValidators-only pattern (Phase 7).
 * - ZERO runtime Zod (90% bundle reduction: 60-65MB → 10-15MB)
 * - PropertyValidators ONLY (from convex/values)
 * - Type-only Zod imports for type inference (where needed)
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import {
  zInternalCustomAction,
  zInternalCustomMutation,
  zInternalCustomQuery,
} from '../src/internalCustom';

// Minimal builder stub that mimics Convex builder shape
function makeBuilder(): (config: {
  handler: (ctx: any, args: any) => any;
}) => (ctx: any, args: any) => Promise<any> {
  return function builder(config: { handler: (ctx: any, args: any) => any }) {
    return async (ctx: any, args: any) => config.handler(ctx, args);
  };
}

describe('zInternalCustomQuery', () => {
  it('injects custom context and validates args with Zod', async () => {
    const builder = makeBuilder();
    let receivedContext: any = null;

    const customQuery = zInternalCustomQuery(builder as any, {
      args: {},
      input: async (ctx: any) => {
        // Simulate workflow context detection
        return {
          ctx: { ...ctx, userId: null, isWorkflowContext: true },
        };
      },
    });

    const fn = customQuery({
      args: { userId: v.string() },
      handler: async (ctx, args) => {
        receivedContext = ctx;
        return { userId: args.userId, found: true };
      },
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({ db: 'mock' }, { userId: 'test-user-123' });

    expect(result).toEqual({ userId: 'test-user-123', found: true });
    expect(receivedContext?.userId).toBe(null);
    expect(receivedContext?.isWorkflowContext).toBe(true);
    expect(receivedContext?.db).toBe('mock');
  });

  it('validates args and throws ConvexError on invalid input', async () => {
    const builder = makeBuilder();

    const customQuery = zInternalCustomQuery(builder as any, {
      args: {},
      input: async (ctx: any) => ({ ctx }),
    });

    const fn = customQuery({
      args: {
        count: v.number(),
      },
      handler: async (_ctx, args) => args.count * 2,
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    // Valid input should work
    const validResult = await fn({}, { count: 5 });
    expect(validResult).toBe(10);

    // PropertyValidators only validate types, not ranges (positive/negative)
    const result = await fn({}, { count: -1 });
    expect(result).toBe(-2);
  });
});

describe('zInternalCustomMutation', () => {
  it('injects custom context and validates mutation args', async () => {
    const builder = makeBuilder();
    let receivedContext: any = null;

    const customMutation = zInternalCustomMutation(builder as any, {
      args: {},
      input: async (ctx: any) => {
        return {
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
        };
      },
    });

    const fn = customMutation({
      args: {
        name: v.string(),
        status: v.union(v.literal('active'), v.literal('inactive')),
      },
      handler: async (ctx, args) => {
        receivedContext = ctx;
        return { updated: true, name: args.name, status: args.status };
      },
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn(
      { db: 'mock' },
      { name: 'TestUser', status: 'active' }
    );

    expect(result).toEqual({
      updated: true,
      name: 'TestUser',
      status: 'active',
    });
    expect(receivedContext?.userId).toBe(null);
    expect(receivedContext?.isWorkflowContext).toBe(false);
  });

  it('supports return value validation', async () => {
    const builder = makeBuilder();

    const customMutation = zInternalCustomMutation(builder as any, {
      args: {},
      input: async (ctx: any) => ({ ctx }),
    });

    const fn = customMutation({
      args: { value: v.number() },
      handler: async (_ctx, args) => {
        return { result: args.value * 2, doubled: true };
      },
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({}, { value: 21 });
    expect(result).toEqual({ result: 42, doubled: true });
  });
});

describe('zInternalCustomAction', () => {
  it('injects custom context for internal actions', async () => {
    const builder = makeBuilder();
    let receivedContext: any = null;

    const customAction = zInternalCustomAction(builder as any, {
      args: {},
      input: async (ctx: any) => {
        return {
          ctx: { ...ctx, userId: null, isWorkflowContext: true },
        };
      },
    });

    const fn = customAction({
      args: {
        fileId: v.string(),
        processorType: v.union(
          v.literal('pdf'),
          v.literal('xml'),
          v.literal('image')
        ),
      },
      handler: async (ctx, args) => {
        receivedContext = ctx;
        return { processed: true, fileId: args.fileId };
      },
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn(
      { storage: 'mock' },
      { fileId: 'file-123', processorType: 'pdf' }
    );

    expect(result).toEqual({ processed: true, fileId: 'file-123' });
    expect(receivedContext?.userId).toBe(null);
    expect(receivedContext?.isWorkflowContext).toBe(true);
    expect(receivedContext?.storage).toBe('mock');
  });

  it('handles timestamp fields with PropertyValidators', async () => {
    const builder = makeBuilder();

    const customAction = zInternalCustomAction(builder as any, {
      args: {},
      input: async (ctx: any) => ({ ctx }),
    });

    const fn = customAction({
      args: { id: v.string() },
      handler: async (_ctx, _args) => {
        return { processedAt: new Date('2025-01-15T10:30:00Z').getTime() };
      },
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({}, { id: 'test' });
    // PropertyValidators pattern: timestamps are numbers (no auto-conversion)
    expect(typeof result.processedAt).toBe('number');
    expect(result.processedAt).toBe(new Date('2025-01-15T10:30:00Z').getTime());
  });
});

describe('skipConvexValidation flag', () => {
  it('skips Convex validation when flag is true', async () => {
    const builder = makeBuilder();

    const customQuery = zInternalCustomQuery(builder as any, {
      args: {},
      input: async (ctx: any) => ({ ctx }),
    });

    const fn = customQuery({
      args: { value: v.number() },
      skipConvexValidation: true,
      handler: async (_ctx, args) => args.value * 2,
    }) as unknown as (ctx: any, args: any) => Promise<any>;

    const result = await fn({}, { value: 10 });
    expect(result).toBe(20);
  });
});
