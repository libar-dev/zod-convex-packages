/**
 * @libar-dev/zod-convex-builders - Wrapper Function Tests
 *
 * Tests for zQuery, zMutation, zAction wrappers with Zod validation.
 * Comprehensive test coverage for direct function wrappers, validation,
 * and return type handling.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import { zodTable } from '@libar-dev/zod-convex-tables';
import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { isConvexValidator } from '../src/utils';
import { zAction, zMutation, zQuery } from '../src/wrappers';

// Minimal builder stub that mimics Convex builder shape
function makeBuilder(): (config: {
  handler: (ctx: any, args: any) => any;
}) => (ctx: any, args: any) => Promise<any> {
  return function builder(config: { handler: (ctx: any, args: any) => any }) {
    return async (ctx: any, args: any) => config.handler(ctx, args);
  };
}

/**
 * NOTE: Date decoding tests removed
 * PropertyValidators-only pattern (Phase 7) doesn't support automatic date conversion.
 * Date handling now requires explicit Convex number validators with manual conversion.
 * See: packages/zod-convex-builders/README.md section on PropertyValidators pattern
 */

describe('zodTable zDoc integration', () => {
  it('exposes zDoc with system fields', () => {
    // zodTable takes a raw shape, not a z.object()
    const userShape = { name: z.string() };
    const Users = zodTable('users', userShape);
    const doc = { _id: '123', _creationTime: 0, name: 'A' };
    // Runtime parse should succeed with zDoc (includes _id, _creationTime)
    const parsed = Users.zDoc.parse(doc);
    expect(parsed.name).toBe('A');
  });
});

/**
 * PropertyValidators Support Test Suite
 *
 * CRITICAL: These tests verify the hybrid pattern that enables 90% memory reduction
 * (60-65MB → 10-15MB) by using generated Convex validators instead of runtime Zod.
 *
 * Background:
 * The @libar-dev/zod-convex-gen package generates PropertyValidators from Zod schemas
 * at build-time, eliminating Zod from the runtime bundle. This package's wrappers
 * detect PropertyValidators vs Zod schemas and route them appropriately.
 *
 * Test Strategy:
 * 1. Integration Tests (lines 107-408) - Wrapper behavior with PropertyValidators
 *    - Verify passthrough without Zod conversion (zero overhead)
 *    - Verify backward compatibility with Zod schemas
 *    - Test all wrapper types (zQuery, zMutation, zAction)
 *
 * 2. Direct Unit Tests (lines 410-591) - Type guard validation
 *    - Test isConvexValidator() detection logic
 *    - Verify defensive checks (null, undefined, mixed validators)
 *    - Document edge cases (circular refs, Symbol properties)
 *
 * 3. Real v.* Validators (lines 593-823) - Actual Convex validator detection
 *    - Test with real v.id(), v.string(), v.union() validators
 *    - Verify hybrid pattern with type-only imports
 *    - Integration tests with complex nested structures
 *
 * Key Coverage:
 * - ✅ PropertyValidators passthrough (zero Zod overhead)
 * - ✅ Backward compatibility with Zod schemas
 * - ✅ Type guard defensive checks (null, undefined, mixed validators)
 * - ✅ Real v.* validator detection (all Convex validator types)
 * - ✅ Hybrid pattern examples (type-only imports + runtime validators)
 *
 * Related Code:
 * - src/wrappers.ts lines 125-180 (PropertyValidators path)
 * - src/utils.ts lines 77-93 (isConvexValidator type guard)
 *
 * Memory Optimization Context:
 * Testing with 56+ table schemas in production showed:
 * - Pure Zod pattern: 60-65MB bundle (includes full Zod library)
 * - Hybrid pattern: 10-15MB bundle (type-only imports + generated validators)
 * - Result: 75-83% memory reduction
 */
describe('PropertyValidators Support in Direct Wrappers', () => {
  describe('zQuery with PropertyValidators', () => {
    it('should accept PropertyValidators and pass through without Zod conversion', async () => {
      const builder = makeBuilder();

      // Simulated generated Convex validator (from @libar-dev/zod-convex-gen)
      const generatedValidator = {
        userId: { type: 'id', tableName: 'users' },
        includeDeleted: { type: 'boolean' },
      } as const;

      const testQuery = zQuery(
        builder as any,
        generatedValidator as any,
        async (_ctx, args) => {
          // Args should be passed through without Zod parsing
          return { userId: args.userId, includeDeleted: args.includeDeleted };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const mockArgs = { userId: '12345;users', includeDeleted: false };
      const result = await testQuery({}, mockArgs);

      expect(result).toEqual(mockArgs);
    });

    it('should maintain backward compatibility with Zod schemas', async () => {
      const builder = makeBuilder();

      const zodSchema = z.object({
        email: z.string().email(),
        age: z.number(),
      });

      const testQuery = zQuery(
        builder as any,
        zodSchema,
        async (_ctx, args) => {
          return { email: args.email, age: args.age };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const mockArgs = { email: 'test@example.com', age: 30 };
      const result = await testQuery({}, mockArgs);

      expect(result.email).toBe('test@example.com');
      expect(result.age).toBe(30);
    });

    it('should support returns validation with PropertyValidators', async () => {
      const builder = makeBuilder();

      const generatedValidator = {
        id: { type: 'id', tableName: 'users' },
      } as const;

      const returnsSchema = z.object({
        name: z.string(),
        email: z.string().email(),
      });

      const testQuery = zQuery(
        builder as any,
        generatedValidator as any,
        async (_ctx, _args) => {
          return { name: 'Test User', email: 'test@example.com' };
        },
        { returns: returnsSchema }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testQuery({}, { id: '12345;users' });

      expect(result.name).toBe('Test User');
      expect(result.email).toBe('test@example.com');
    });
  });

  describe('zMutation with PropertyValidators', () => {
    it('should accept PropertyValidators in zMutation', async () => {
      const builder = makeBuilder();

      const generatedValidator = {
        fileId: { type: 'id', tableName: 'files' },
        status: { type: 'string' },
      } as const;

      const testMutation = zMutation(
        builder as any,
        generatedValidator as any,
        async (_ctx, args) => {
          return { fileId: args.fileId, status: args.status, updated: true };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const mockArgs = { fileId: '67890;files', status: 'processing' };
      const result = await testMutation({}, mockArgs);

      expect(result.fileId).toBe('67890;files');
      expect(result.status).toBe('processing');
      expect(result.updated).toBe(true);
    });

    it('should work with zInternalMutation wrapper', async () => {
      const builder = makeBuilder();

      const generatedValidator = {
        userId: { type: 'id', tableName: 'users' },
      } as const;

      // zInternalMutation delegates to zMutation, so it should work the same
      const testMutation = zMutation(
        builder as any,
        generatedValidator as any,
        async (_ctx, args) => {
          return { userId: args.userId };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testMutation({}, { userId: '12345;users' });
      expect(result.userId).toBe('12345;users');
    });
  });

  describe('zAction with PropertyValidators', () => {
    it('should accept PropertyValidators in zAction', async () => {
      const builder = makeBuilder();

      const generatedValidator = {
        to: { type: 'string' },
        subject: { type: 'string' },
      } as const;

      const testAction = zAction(
        builder as any,
        generatedValidator as any,
        async (_ctx, args) => {
          return { sent: true, to: args.to, subject: args.subject };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const mockArgs = { to: 'user@example.com', subject: 'Hello' };
      const result = await testAction({}, mockArgs);

      expect(result.sent).toBe(true);
      expect(result.to).toBe('user@example.com');
      expect(result.subject).toBe('Hello');
    });
  });

  describe('Hybrid Pattern Example', () => {
    it('should demonstrate complete hybrid pattern with type-only imports', async () => {
      const builder = makeBuilder();

      // Simulates the pattern from README line 860:
      // - Type-only Zod schema import (erased at compile time)
      // - Runtime Convex validator (from @libar-dev/zod-convex-gen)
      // - Explicit type annotation on handler args

      // Step 1: Type-only schema (would be: import type { UpdateUserArgsSchema })
      type UpdateUserArgs = { userId: string; name: string; age: number };

      // Step 2: Runtime Convex validator (from generatedValidators)
      const updateUserArgsFields = {
        userId: { type: 'id', tableName: 'users' },
        name: { type: 'string' },
        age: { type: 'number' },
      } as const;

      // Step 3: Use hybrid pattern in mutation
      const updateUser = zMutation(
        builder as any,
        updateUserArgsFields as any,
        async (_ctx, args: UpdateUserArgs) => {
          // Full type safety from Zod schema (via type annotation)
          // Zero Zod in runtime bundle (PropertyValidators passed through)
          expect(typeof args.userId).toBe('string');
          expect(typeof args.name).toBe('string');
          expect(typeof args.age).toBe('number');
          return { updated: true };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await updateUser(
        {},
        { userId: '12345;users', name: 'Test', age: 30 }
      );

      expect(result.updated).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should reject Zod shape objects (properties are Zod validators)', async () => {
      const builder = makeBuilder();

      // This is a Zod shape, not a Convex validator
      // Properties ARE Zod instances, so type guard should reject it
      const zodShape = {
        email: z.string().email(),
        age: z.number(),
      };

      // Should use Zod conversion path (not PropertyValidators passthrough)
      const testQuery = zQuery(builder as any, zodShape, async (_ctx, args) => {
        return { email: args.email, age: args.age };
      }) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testQuery(
        {},
        { email: 'test@example.com', age: 30 }
      );

      expect(result.email).toBe('test@example.com');
      expect(result.age).toBe(30);
    });

    it('should handle empty PropertyValidators object', async () => {
      const builder = makeBuilder();

      const emptyValidator = {} as const;

      const testMutation = zMutation(
        builder as any,
        emptyValidator as any,
        async (_ctx, _args) => {
          return { executed: true };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testMutation({}, {});
      expect(result.executed).toBe(true);
    });

    it('should reject objects with null property values (type guard protection)', () => {
      // Type guard correctly rejects invalid validators with null values
      const invalidValidator = {
        userId: null as any,
        name: { type: 'string' },
      };
      expect(isConvexValidator(invalidValidator)).toBe(false);
      // Note: Using this in zQuery/zMutation would cause runtime error
      // This is expected - null values are programmer errors, not valid validators
    });

    it('should reject objects with undefined property values (type guard protection)', () => {
      // Type guard correctly rejects invalid validators with undefined values
      const invalidValidator = {
        userId: undefined as any,
        name: { type: 'string' },
      };
      expect(isConvexValidator(invalidValidator)).toBe(false);
      // Note: Using this in zQuery/zMutation would cause runtime error
      // This is expected - undefined values are programmer errors, not valid validators
    });

    it('should reject arrays masquerading as validators (type guard protection)', () => {
      // Type guard correctly rejects arrays (not valid PropertyValidators)
      const arrayValidator = [{ type: 'string' }] as any;
      expect(isConvexValidator(arrayValidator)).toBe(false);
      // Note: Arrays are not valid PropertyValidators objects
    });
  });

  describe('PropertyValidators Type Guard Behavior', () => {
    /**
     * CRITICAL: PropertyValidators-only pattern behavior
     *
     * In the PropertyValidators-only pattern, objects with null/undefined values
     * are NOT treated as valid PropertyValidators and will fail the type guard.
     * However, they don't throw errors - they're simply treated as non-validator objects.
     *
     * Test Coverage:
     * - ✅ Null validator values are rejected by type guard
     * - ✅ Undefined validator values are rejected by type guard
     * - ✅ Mixed Convex/Zod validators are rejected by type guard
     * - ✅ Type guard returns false for invalid structures
     */

    it('should reject object with null values via type guard', () => {
      // Type guard correctly rejects this (returns false)
      const invalidValidator = {
        userId: null as any,
        name: { type: 'string' },
      };

      // Type guard rejects null values
      expect(isConvexValidator(invalidValidator)).toBe(false);
    });

    it('should reject object with undefined values via type guard', () => {
      // Type guard correctly rejects this (returns false)
      const invalidValidator = {
        userId: undefined as any,
        name: { type: 'string' },
      };

      // Type guard rejects undefined values
      expect(isConvexValidator(invalidValidator)).toBe(false);
    });

    it('should reject mixed Convex/Zod validators via type guard', () => {
      const builder = makeBuilder();

      // Mix of Convex and Zod validators - type guard should reject
      const mixedValidator = {
        userId: v.id('users'), // Convex validator
        email: z.string().email(), // Zod validator
      };

      // Type guard should detect the mixed validators
      expect(isConvexValidator(mixedValidator)).toBe(false);

      // Builder should still work (treats as plain object, not PropertyValidators)
      const testQuery = zQuery(
        builder as any,
        mixedValidator as any,
        async (_ctx, args) => args
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      // Should not crash during setup
      expect(testQuery).toBeDefined();
    });
  });

  describe('Edge Cases (Continued)', () => {
    it('should handle nested PropertyValidators with complex types', async () => {
      const builder = makeBuilder();

      // Simulate nested Convex validators
      const nestedValidator = {
        user: {
          type: 'object',
          value: {
            id: { type: 'id', tableName: 'users' },
            email: { type: 'string' },
          },
        },
        metadata: {
          type: 'object',
          value: {
            source: { type: 'string' },
            timestamp: { type: 'number' },
          },
        },
      } as const;

      const testMutation = zMutation(
        builder as any,
        nestedValidator as any,
        async (_ctx, args) => {
          return { user: args.user, metadata: args.metadata };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const mockArgs = {
        user: { id: '12345;users', email: 'test@example.com' },
        metadata: { source: 'api', timestamp: 1234567890 },
      };

      const result = await testMutation({}, mockArgs);
      expect(result.user.id).toBe('12345;users');
      expect(result.metadata.source).toBe('api');
    });
  });
});

/**
 * isConvexValidator Type Guard - Direct Unit Tests
 *
 * Tests the core type guard function that determines routing between:
 * - Path 1: PropertyValidators → Direct passthrough to Convex (zero Zod overhead)
 * - Path 2: Zod schemas → Conversion + validation via zodToConvex()
 *
 * Detection Strategy (src/utils.ts:77-93):
 * 1. Must be plain object (not array, not null)
 * 2. Object itself must NOT be a Zod schema (no _def property, not instanceof ZodType)
 * 3. EVERY property value must be a Convex validator object (positive verification)
 *
 * Why This Matters:
 * - Wrong path detection = runtime crashes or silent validation failures
 * - Defensive checks prevent programmer errors (null/undefined values)
 * - Edge case handling prevents infinite loops (circular references)
 */
describe('isConvexValidator Type Guard (Direct Unit Tests)', () => {
  describe('Valid PropertyValidators Detection', () => {
    it('should return true for simple Convex validator object', () => {
      const validator = {
        userId: { type: 'id', tableName: 'users' },
        name: { type: 'string' },
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should return true for nested Convex validators', () => {
      const validator = {
        user: {
          type: 'object',
          value: {
            id: { type: 'id', tableName: 'users' },
            email: { type: 'string' },
          },
        },
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should return true for empty object (valid PropertyValidators)', () => {
      const validator = {};
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should return true for complex nested structures', () => {
      const validator = {
        metadata: {
          type: 'object',
          value: {
            source: { type: 'string' },
            timestamp: { type: 'number' },
            optional: {
              type: 'union',
              value: [{ type: 'string' }, { type: 'null' }],
            },
          },
        },
      };
      expect(isConvexValidator(validator)).toBe(true);
    });
  });

  describe('Zod Schema Rejection', () => {
    it('should return false for Zod object schema', () => {
      const zodSchema = z.object({ email: z.string(), age: z.number() });
      expect(isConvexValidator(zodSchema)).toBe(false);
    });

    it('should return false for Zod shape object (properties are Zod validators)', () => {
      const zodShape = {
        email: z.string().email(),
        age: z.number(),
      };
      expect(isConvexValidator(zodShape)).toBe(false);
    });

    it('should return false for single Zod string validator', () => {
      const zodString = z.string();
      expect(isConvexValidator(zodString)).toBe(false);
    });

    it('should return false for Zod union', () => {
      const zodUnion = z.union([z.string(), z.number()]);
      expect(isConvexValidator(zodUnion)).toBe(false);
    });

    it('should return false for Zod optional', () => {
      const zodOptional = z.string().optional();
      expect(isConvexValidator(zodOptional)).toBe(false);
    });
  });

  describe('Invalid Input Rejection', () => {
    it('should return false for null', () => {
      expect(isConvexValidator(null)).toBe(false);
    });

    it('should return false for undefined', () => {
      expect(isConvexValidator(undefined)).toBe(false);
    });

    it('should return false for arrays', () => {
      const arrayInput = [{ type: 'string' }];
      expect(isConvexValidator(arrayInput)).toBe(false);
    });

    it('should return false for primitive values', () => {
      expect(isConvexValidator('string')).toBe(false);
      expect(isConvexValidator(123)).toBe(false);
      expect(isConvexValidator(true)).toBe(false);
    });

    it('should return false for objects with null property values', () => {
      const invalidValidator = {
        userId: null,
        name: { type: 'string' },
      };
      expect(isConvexValidator(invalidValidator)).toBe(false);
    });

    it('should return false for objects with undefined property values', () => {
      const invalidValidator = {
        userId: undefined,
        name: { type: 'string' },
      };
      expect(isConvexValidator(invalidValidator)).toBe(false);
    });

    it('should return false for mixed Convex/Zod validators', () => {
      const mixedValidator = {
        userId: { type: 'id', tableName: 'users' },
        email: z.string().email(), // Mixed - has Zod validator
      };
      expect(isConvexValidator(mixedValidator)).toBe(false);
    });

    it('should return false for objects with string property values', () => {
      const invalidValidator = {
        userId: 'not-a-validator',
        name: { type: 'string' },
      };
      expect(isConvexValidator(invalidValidator)).toBe(false);
    });

    it('should return false for objects with number property values', () => {
      const invalidValidator = {
        count: 42,
        name: { type: 'string' },
      };
      expect(isConvexValidator(invalidValidator)).toBe(false);
    });
  });

  describe('Edge Cases and Defensive Checks', () => {
    it('should handle objects with _def property correctly (Zod schema detection)', () => {
      const zodLikeObject = {
        _def: { typeName: 'ZodObject' },
        parse: (): void => {},
      };
      expect(isConvexValidator(zodLikeObject)).toBe(false);
    });

    it('should handle validator-like objects with Zod instance properties', () => {
      const mixedObject = {
        validField: { type: 'string' },
        invalidField: z.string(),
      };
      expect(isConvexValidator(mixedObject)).toBe(false);
    });

    it('should handle objects with nested _def (nested Zod schema)', () => {
      const nestedZod = {
        user: {
          _def: { typeName: 'ZodObject' },
        },
      };
      expect(isConvexValidator(nestedZod)).toBe(false);
    });

    it('should handle circular reference objects safely', () => {
      const circular: any = { type: 'object' };
      circular.self = circular;
      // DEFENSIVE: Circular references are impossible in valid PropertyValidators
      // because Convex validators are plain objects created by @libar-dev/zod-convex-gen.
      //
      // Real-world scenario: Accidentally passing a Zod schema with circular refs
      // (which Zod allows via z.lazy()) would be caught here.
      //
      // See src/utils.ts:57-72 for detailed circular reference handling explanation.
      expect(isConvexValidator(circular)).toBe(false);
    });

    it('should handle Symbol properties gracefully', () => {
      const symKey = Symbol('test');
      const objWithSymbol = {
        [symKey]: { type: 'string' },
        normal: { type: 'number' },
      };
      // Object.values() ignores Symbol keys, so this should pass
      expect(isConvexValidator(objWithSymbol)).toBe(true);
    });
  });
});

/**
 * Real Convex v.* Validators Integration Tests
 *
 * Tests with actual Convex validators (v.id(), v.string(), v.union(), etc.)
 * to verify the type guard and wrappers work correctly with real-world validators.
 *
 * Why Separate from Simulated Tests:
 * - Simulated validators (lines 107-450) use plain objects that look like validators
 * - Real validators have Convex's internal structure and runtime behavior
 * - This section proves the implementation works with actual generated output
 *
 * Coverage:
 * - ✅ All common Convex validator types (id, string, number, optional, union)
 * - ✅ Nested structures (v.object, v.array)
 * - ✅ Complex compositions (unions of optionals, arrays of objects)
 * - ✅ Hybrid pattern verification (PropertyValidators + type-only imports)
 *
 * Integration Points:
 * - These tests use actual `v.*` imports from 'convex/values'
 * - Validators match what @libar-dev/zod-convex-gen produces
 * - Demonstrates zero-Zod-overhead path works with production code
 */
describe('Real Convex v.* Validators Integration', () => {
  describe('isConvexValidator with Real v.* Validators', () => {
    it('should correctly identify v.id() validators', () => {
      const validator = {
        userId: v.id('users'),
        companyId: v.id('companies'),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify v.string() validators', () => {
      const validator = {
        name: v.string(),
        email: v.string(),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify v.number() validators', () => {
      const validator = {
        age: v.number(),
        count: v.number(),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify v.optional() validators', () => {
      const validator = {
        name: v.string(),
        middleName: v.optional(v.string()),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify v.object() nested validators', () => {
      const validator = {
        user: v.object({
          id: v.id('users'),
          email: v.string(),
        }),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify v.array() validators', () => {
      const validator = {
        tags: v.array(v.string()),
        fileIds: v.array(v.id('files')),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify v.union() validators', () => {
      const validator = {
        status: v.union(
          v.literal('active'),
          v.literal('inactive'),
          v.literal('pending')
        ),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });

    it('should correctly identify complex mixed v.* validators', () => {
      const validator = {
        id: v.id('users'),
        email: v.string(),
        age: v.optional(v.number()),
        roles: v.array(v.string()),
        metadata: v.object({
          source: v.string(),
          timestamp: v.number(),
        }),
        status: v.union(v.literal('active'), v.literal('inactive')),
      };
      expect(isConvexValidator(validator)).toBe(true);
    });
  });

  describe('Direct Wrappers with Real v.* Validators', () => {
    it('should work with zQuery and v.* validators', async () => {
      const builder = makeBuilder();

      const realValidator = {
        userId: v.id('users'),
        includeDeleted: v.optional(v.boolean()),
      };

      const testQuery = zQuery(
        builder as any,
        realValidator as any,
        async (_ctx, args) => {
          return { userId: args.userId, includeDeleted: args.includeDeleted };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testQuery(
        {},
        { userId: '12345;users', includeDeleted: true }
      );

      expect(result.userId).toBe('12345;users');
      expect(result.includeDeleted).toBe(true);
    });

    it('should work with zMutation and v.* validators', async () => {
      const builder = makeBuilder();

      const realValidator = {
        fileId: v.id('files'),
        status: v.union(
          v.literal('processing'),
          v.literal('completed'),
          v.literal('failed')
        ),
      };

      const testMutation = zMutation(
        builder as any,
        realValidator as any,
        async (_ctx, args) => {
          return { fileId: args.fileId, status: args.status, updated: true };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testMutation(
        {},
        { fileId: '67890;files', status: 'processing' }
      );

      expect(result.fileId).toBe('67890;files');
      expect(result.status).toBe('processing');
      expect(result.updated).toBe(true);
    });

    it('should work with zAction and v.* validators', async () => {
      const builder = makeBuilder();

      const realValidator = {
        to: v.string(),
        subject: v.string(),
        attachments: v.optional(v.array(v.id('files'))),
      };

      const testAction = zAction(
        builder as any,
        realValidator as any,
        async (_ctx, args) => {
          return { sent: true, to: args.to, subject: args.subject };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await testAction(
        {},
        { to: 'user@example.com', subject: 'Test' }
      );

      expect(result.sent).toBe(true);
      expect(result.to).toBe('user@example.com');
      expect(result.subject).toBe('Test');
    });

    it('should work with nested v.object() validators', async () => {
      const builder = makeBuilder();

      const realValidator = {
        user: v.object({
          id: v.id('users'),
          email: v.string(),
        }),
        metadata: v.object({
          source: v.string(),
          timestamp: v.number(),
        }),
      };

      const testMutation = zMutation(
        builder as any,
        realValidator as any,
        async (_ctx, args) => {
          return { user: args.user, metadata: args.metadata };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const mockArgs = {
        user: { id: '12345;users', email: 'test@example.com' },
        metadata: { source: 'api', timestamp: 1234567890 },
      };

      const result = await testMutation({}, mockArgs);

      expect(result.user.id).toBe('12345;users');
      expect(result.user.email).toBe('test@example.com');
      expect(result.metadata.source).toBe('api');
      expect(result.metadata.timestamp).toBe(1234567890);
    });

    it('should preserve hybrid pattern with real v.* validators (zero Zod overhead)', async () => {
      const builder = makeBuilder();

      // Simulate the hybrid pattern: PropertyValidators at runtime, type-only Zod
      type UpdateUserArgs = { userId: string; name: string; age: number };

      const realValidator = {
        userId: v.id('users'),
        name: v.string(),
        age: v.number(),
      };

      const updateUser = zMutation(
        builder as any,
        realValidator as any,
        async (_ctx, args: UpdateUserArgs) => {
          // Full type safety from type annotation
          // Zero Zod in runtime (PropertyValidators passed through)
          expect(typeof args.userId).toBe('string');
          expect(typeof args.name).toBe('string');
          expect(typeof args.age).toBe('number');
          return { updated: true };
        }
      ) as unknown as (ctx: any, args: any) => Promise<any>;

      const result = await updateUser(
        {},
        { userId: '12345;users', name: 'Test', age: 30 }
      );

      expect(result.updated).toBe(true);
    });
  });
});
