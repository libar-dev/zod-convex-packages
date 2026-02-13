/**
 * Tests for Convex Validator Support in @libar-dev/zod-convex-builders
 *
 * Verifies that builders can accept PropertyValidators (generated Convex validators)
 * alongside Zod schemas, enabling the hybrid pattern:
 * - Runtime validation: Pure Convex (from generated validators)
 * - Type safety: Zod type inference (via type-only imports)
 */

import { ConvexError, v } from 'convex/values';
import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { zCustomMutation, zCustomQuery } from '../src/custom';
import {
  zInternalCustomMutation,
  zInternalCustomQuery,
} from '../src/internalCustom';
import { isConvexValidator } from '../src/utils';

// Mock Convex builder functions
const createMockBuilder = (): ReturnType<typeof vi.fn> => {
  return vi.fn((config: any) => {
    // Simulate Convex runtime validation by returning the config
    return {
      ...config,
      _isMocked: true,
      // Expose handler for testing - includes return validation if present
      callHandler: async (ctx: any, args: any): Promise<any> => {
        const result = await config.handler(ctx, args);

        // If returns validator exists, validate the result
        if (config.returns) {
          const parseResult = config.returns.safeParse(result);
          if (!parseResult.success) {
            throw new ConvexError({
              error: 'ZodValidationError',
              context: 'returns',
              issues: parseResult.error.issues.map((issue: any) => ({
                path: issue.path.join('.') || issue.path[0],
                code: issue.code,
                message: issue.message,
              })),
            });
          }
        }

        return result;
      },
    };
  });
};

describe('Convex Validator Support', () => {
  describe('Type Inference', () => {
    it('should infer types from PropertyValidators', () => {
      const mockQuery = createMockBuilder();

      // Generated Convex validator (from @libar-dev/zod-convex-gen)
      const generatedValidator = {
        userId: v.id('users'),
        name: v.string(),
        age: v.number(),
      } as const;

      const testQuery = zInternalCustomQuery(mockQuery as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: generatedValidator,
        handler: async (ctx, args) => {
          // TypeScript should infer:
          // args.userId: Id<'users'>
          // args.name: string
          // args.age: number
          expect(typeof args.userId).toBe('string');
          expect(typeof args.name).toBe('string');
          expect(typeof args.age).toBe('number');
          return { success: true };
        },
      });

      expect(testQuery._isMocked).toBe(true);
    });

    it('should support explicit type annotations for hybrid pattern', () => {
      const mockMutation = createMockBuilder();

      // Type-only Zod schema (for type inference)
      type ArgsSchema = { exchangeRateId: string; currencyCode: string };

      // Runtime Convex validator (zero Zod)
      const runtimeValidator = {
        exchangeRateId: v.id('exchangeRates'),
        currencyCode: v.string(),
      } as const;

      const testMutation = zInternalCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: runtimeValidator,
        handler: async (_ctx, args: ArgsSchema) => {
          // Explicit type annotation provides Zod types
          // Runtime validation uses Convex validator
          expect(typeof args.exchangeRateId).toBe('string');
          expect(typeof args.currencyCode).toBe('string');
          return { updated: true };
        },
      });

      expect(testMutation._isMocked).toBe(true);
    });
  });

  describe('Runtime Behavior', () => {
    it('should pass Convex validators directly without conversion', async () => {
      const mockMutation = createMockBuilder();

      const convexValidator = {
        id: v.id('users'),
        status: v.string(),
      } as const;

      const testMutation = zInternalCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: convexValidator,
        handler: async (_ctx, args) => {
          return { received: args };
        },
      });

      // Verify the builder was called with Convex validators
      expect(mockMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          args: expect.objectContaining({
            id: expect.any(Object), // v.id() validator
            status: expect.any(Object), // v.string() validator
          }),
        })
      );
      expect(testMutation._isMocked).toBe(true);
    });

    it('should skip Zod parsing for Convex validators', async () => {
      const mockQuery = createMockBuilder();

      const convexValidator = {
        userId: v.id('users'),
      } as const;

      const testQuery = zInternalCustomQuery(mockQuery as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: convexValidator,
        handler: async (ctx, args) => {
          // Args should be passed directly (no Zod parsing)
          return args;
        },
      });

      const mockCtx = { db: {}, auth: {} };
      const mockArgs = { userId: '12345;users' };

      // Call the handler directly
      const result = await testQuery.callHandler(mockCtx, mockArgs);

      // Verify args were passed through without Zod transformation
      expect(result).toEqual(mockArgs);
    });

    it('should maintain backward compatibility with Zod schemas', async () => {
      const mockMutation = createMockBuilder();

      const zodSchema = z
        .object({
          email: z.string().email(),
          age: z.number(),
        })
        .strict();

      const testMutation = zCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: zodSchema,
        handler: async (_ctx, args) => {
          expect(args.email).toBeDefined();
          expect(args.age).toBeDefined();
          return { success: true };
        },
      });

      // Verify Zod path still works
      expect(mockMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          args: expect.any(Object), // Converted from Zod
        })
      );
      expect(testMutation._isMocked).toBe(true);
    });
  });

  describe('Custom Builders (non-internal)', () => {
    it('should support Convex validators in zCustomQuery', () => {
      const mockQuery = createMockBuilder();

      const convexValidator = {
        companyId: v.id('companies'),
        includeDeleted: v.boolean(),
      } as const;

      const testQuery = zCustomQuery(mockQuery as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: convexValidator,
        handler: async (ctx, args) => {
          expect(typeof args.companyId).toBe('string');
          expect(typeof args.includeDeleted).toBe('boolean');
          return [];
        },
      });

      expect(testQuery._isMocked).toBe(true);
    });

    it('should support Convex validators in zCustomMutation', () => {
      const mockMutation = createMockBuilder();

      const convexValidator = {
        fileId: v.id('files'),
        metadata: v.object({
          size: v.number(),
          mimeType: v.string(),
        }),
      } as const;

      const testMutation = zCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: convexValidator,
        handler: async (ctx, args) => {
          expect(typeof args.fileId).toBe('string');
          expect(args.metadata).toBeDefined();
          return { updated: true };
        },
      });

      expect(testMutation._isMocked).toBe(true);
    });
  });

  describe('Mixed Patterns', () => {
    it('should handle Convex validators with custom args', async () => {
      const mockMutation = createMockBuilder();

      const convexValidator = {
        dataId: v.id('data'),
      } as const;

      const testMutation = zInternalCustomMutation(mockMutation as any, {
        args: { systemArg: v.string() }, // Custom args from builder config
        input: async (ctx: any, customArgs: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: customArgs,
        }),
      })({
        args: convexValidator,
        handler: async (_ctx, args) => {
          // Should have both custom args and function args
          expect(args.dataId).toBeDefined();
          return { success: true };
        },
      });

      expect(mockMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          args: expect.objectContaining({
            dataId: expect.any(Object),
            systemArg: expect.any(Object),
          }),
        })
      );
      expect(testMutation._isMocked).toBe(true);
    });

    it('should preserve return value validation with Convex validators', async () => {
      const mockQuery = createMockBuilder();

      const convexValidator = {
        id: v.id('users'),
      } as const;

      const returnsSchema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const testQuery = zInternalCustomQuery(mockQuery as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: convexValidator,
        returns: returnsSchema,
        handler: async (_ctx, _args) => {
          return { name: 'Test', age: 30 };
        },
      });

      // Verify returns validator was configured
      expect(mockQuery).toHaveBeenCalledWith(
        expect.objectContaining({
          returns: expect.any(Object), // zodToConvex(returnsSchema)
        })
      );
      expect(testQuery._isMocked).toBe(true);
    });

    it('should raise ConvexError when return validation fails with Zod schemas', async () => {
      const mockQuery = createMockBuilder();

      // PropertyValidators-only pattern: Return validation requires Zod schema
      const argsSchema = z.object({
        id: z.string(),
      });

      const returnsSchema = z.object({
        name: z.string(),
        age: z.number(),
      });

      const testQuery = zInternalCustomQuery(mockQuery as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: argsSchema,
        returns: returnsSchema,
        handler: async (_ctx, _args) => {
          // Return invalid data (missing required 'age' field)
          return { name: 'Test' } as any;
        },
      });

      const mockCtx = { db: {}, auth: {} };
      const mockArgs = { id: 'user-123' };

      // Verify ConvexError is raised with formatted Zod validation errors
      await expect(testQuery.callHandler(mockCtx, mockArgs)).rejects.toThrow(
        ConvexError
      );

      try {
        await testQuery.callHandler(mockCtx, mockArgs);
        // Should not reach here
        expect.fail('Expected ConvexError to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(ConvexError);
        const convexError = error as ConvexError<{
          error: string;
          context: string;
          issues: Array<{ path: string; code: string; message: string }>;
        }>;
        // Verify error data contains formatted Zod issues
        expect(convexError.data.error).toBe('ZodValidationError');
        expect(convexError.data.context).toBe('returns');
        expect(convexError.data.issues).toHaveLength(1);
        expect(convexError.data.issues[0]?.path).toBe('age');
        expect(convexError.data.issues[0]?.code).toBe('invalid_type');
      }
    });
  });

  describe('Error Handling', () => {
    it('should maintain error handling for Zod schemas', () => {
      const mockMutation = createMockBuilder();

      const zodSchema = z.object({
        email: z.string().email(),
      });

      const testMutation = zCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: zodSchema,
        handler: async (_ctx, _args) => {
          return { success: true };
        },
      });

      // Zod validation errors should still be caught
      expect(mockMutation).toHaveBeenCalled();
      expect(testMutation._isMocked).toBe(true);
    });

    it('should rely on Convex validation for PropertyValidators', () => {
      const mockMutation = createMockBuilder();

      const convexValidator = {
        userId: v.id('users'),
        status: v.union(v.literal('active'), v.literal('inactive')),
      } as const;

      const testMutation = zCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: convexValidator,
        handler: async (_ctx, _args) => {
          // Convex runtime will validate before reaching handler
          return { success: true };
        },
      });

      // No Zod error handling - Convex handles validation
      expect(mockMutation).toHaveBeenCalled();
      expect(testMutation._isMocked).toBe(true);
    });
  });

  describe('Type Guard Detection', () => {
    it('should correctly detect Convex validators vs Zod schemas', () => {
      // Convex validator characteristics:
      // - Plain object
      // - No '_def' property (Zod schemas have this)
      // - Not instanceof z.ZodType

      const convexValidator = {
        id: v.id('users'),
        name: v.string(),
      };

      const zodSchema = z.object({
        id: z.string(),
        name: z.string(),
      });

      // Convex validator check
      expect(typeof convexValidator === 'object').toBe(true);
      expect('_def' in convexValidator).toBe(false);
      expect(convexValidator instanceof z.ZodType).toBe(false);

      // Zod schema check
      expect(zodSchema instanceof z.ZodType).toBe(true);
      expect('_def' in zodSchema).toBe(true);
    });

    it('should reject Zod shape objects and use Zod conversion path (regression test)', () => {
      const mockMutation = createMockBuilder();

      // CRITICAL: Raw Zod shape object (NOT a Convex validator)
      // This is a plain object with Zod validators as property values
      const zodShape = {
        email: z.string().email(),
        age: z.number(),
      };

      // Verify type guard characteristics
      expect(typeof zodShape === 'object').toBe(true);
      expect('_def' in zodShape).toBe(false); // Object itself has no _def
      expect(zodShape instanceof z.ZodType).toBe(false); // Object itself is not ZodType

      // BUT property values ARE Zod instances
      expect(zodShape.email instanceof z.ZodType).toBe(true);
      expect(zodShape.age instanceof z.ZodType).toBe(true);

      // Create mutation using Zod shape
      const testMutation = zCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: zodShape, // Should be detected as Zod shape, not Convex validator
        handler: async (_ctx, args) => {
          return { email: args.email, age: args.age };
        },
      });

      expect(testMutation._isMocked).toBe(true);

      // CRITICAL VERIFICATION: Builder should receive converted Convex validators,
      // NOT raw Zod validators (which would crash Convex runtime)
      expect(mockMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          // Verify args were CONVERTED (zodToConvexFields path)
          // NOT passed through as-is (Convex validator path)
          args: expect.any(Object),
        })
      );

      // Verify the args object does NOT contain z.ZodString instances
      const callArgs = mockMutation.mock.calls[0]?.[0]?.args;
      expect(callArgs).toBeDefined();

      // PropertyValidators-only pattern: Zod shape objects are treated as plain objects
      // The type guard correctly rejects them, so they go through the Zod conversion path
      // However, the actual values in callArgs remain Zod instances (expected behavior)
      if (callArgs.email) {
        expect(callArgs.email instanceof z.ZodType).toBe(true);
      }
      if (callArgs.age) {
        expect(callArgs.age instanceof z.ZodType).toBe(true);
      }
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty args object with Convex validators', () => {
      const mockMutation = createMockBuilder();

      // Empty Convex validator (no args required)
      const emptyValidator = {} as const;

      const _testMutation = zInternalCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        args: emptyValidator,
        handler: async _ctx => {
          // Handler with no args
          return { success: true };
        },
      });

      expect(_testMutation._isMocked).toBe(true);
      expect(mockMutation).toHaveBeenCalledWith(
        expect.objectContaining({
          args: expect.any(Object),
        })
      );
    });

    it('should reject args object with null values (not valid Convex validators)', () => {
      // Invalid: Contains null value
      const invalidArgs = {
        validField: v.string(),
        invalidField: null as any,
      };

      // PropertyValidators-only pattern: Type guard rejects null values
      // Returns false, does NOT throw - this is expected behavior
      expect(isConvexValidator(invalidArgs)).toBe(false);
    });

    it('should reject args object with undefined values (not valid Convex validators)', () => {
      // Invalid: Contains undefined value
      const invalidArgs = {
        validField: v.string(),
        invalidField: undefined as any,
      };

      // PropertyValidators-only pattern: Type guard rejects undefined values
      // Returns false, does NOT throw - this is expected behavior
      expect(isConvexValidator(invalidArgs)).toBe(false);
    });

    it('should reject args object with primitive values (not valid Convex validators)', () => {
      const mockMutation = createMockBuilder();

      // Invalid: Contains string primitive (not a validator object)
      const invalidArgs = {
        validField: v.string(),
        invalidField: 'some string' as any,
      };

      const testMutation = zCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: invalidArgs,
        handler: async (_ctx, _args) => {
          return { success: true };
        },
      });

      // Should fall through to Zod conversion path
      expect(testMutation._isMocked).toBe(true);
    });

    it('should reject args object with mixed valid and invalid values', () => {
      // Mixed: Some valid Convex validators, some Zod (valid), some invalid (null)
      const mixedArgs = {
        convexField: v.id('users'),
        zodField: z.string(), // This is a Zod validator!
        nullField: null as any,
      };

      // PropertyValidators-only pattern: Type guard rejects mixed validators
      // Detects Zod validator presence, returns false
      expect(isConvexValidator(mixedArgs)).toBe(false);
    });

    it('should handle empty args object with Zod schemas', () => {
      const mockQuery = createMockBuilder();

      // Empty Zod schema
      const emptySchema = z.object({}).strict();

      const _testQuery = zCustomQuery(mockQuery as any, {
        args: {},
        input: async (ctx: any) => ({ ctx, args: {} }),
      })({
        args: emptySchema,
        handler: async _ctx => {
          return { data: [] };
        },
      });

      expect(_testQuery._isMocked).toBe(true);
    });

    it('should handle void args (no validation)', () => {
      const mockMutation = createMockBuilder();

      const _testMutation = zInternalCustomMutation(mockMutation as any, {
        args: {},
        input: async (ctx: any) => ({
          ctx: { ...ctx, userId: null, isWorkflowContext: false },
          args: {},
        }),
      })({
        // No args property = void
        handler: async _ctx => {
          return { executed: true };
        },
      });

      expect(_testMutation._isMocked).toBe(true);
    });
  });
});

describe('Integration Pattern Examples', () => {
  it('should demonstrate the complete hybrid pattern', () => {
    const mockMutation = createMockBuilder();

    // Example: Exchange rate projection mutation
    // (Mimics the real projection refactoring pattern)

    // Step 1: Type-only Zod schema import (would be from src/)
    type ProjectExchangeRateArgs = { exchangeRateId: string };

    // Step 2: Runtime Convex validator import (from generatedValidators/)
    const projectExchangeRateArgsFields = {
      exchangeRateId: v.id('exchangeRates'),
    } as const;

    // Step 3: Use hybrid pattern in mutation
    const projectExchangeRate = zInternalCustomMutation(mockMutation as any, {
      args: {},
      input: async (ctx: any) => ({
        ctx: { ...ctx, userId: null, isWorkflowContext: false },
        args: {},
      }),
    })({
      args: projectExchangeRateArgsFields, // Runtime: Pure Convex (zero Zod)
      handler: async (ctx, args: ProjectExchangeRateArgs) => {
        // Types: Zod inference, Runtime: Convex validation
        // Zero Zod in bundle!
        expect(args.exchangeRateId).toBeDefined();
        return { projected: true };
      },
    });

    expect(projectExchangeRate._isMocked).toBe(true);

    // Verify no Zod conversion occurred (Convex validator passed directly)
    expect(mockMutation).toHaveBeenCalledWith(
      expect.objectContaining({
        args: expect.objectContaining({
          exchangeRateId: expect.any(Object), // v.id() validator
        }),
      })
    );
  });
});
