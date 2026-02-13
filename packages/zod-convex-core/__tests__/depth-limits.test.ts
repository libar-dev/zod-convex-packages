/**
 * @libar-dev/zod-convex-bridge - Depth Limit Protection Tests
 *
 * Tests for recursion depth tracking, warnings, and short-circuit behavior
 * that guards against TypeScript structural depth limits and memory exhaustion.
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type ConversionWarning, zodToConvex } from '../src/mapping';

/**
 * Helper function to create deeply nested object schemas
 *
 * Creates schemas like: { level1: { level2: { level3: ... } } }
 */
function createNestedObjectSchema(depth: number): z.ZodTypeAny {
  if (depth === 0) {
    return z.object({ value: z.string() });
  }
  return z.object({
    nested: createNestedObjectSchema(depth - 1),
  });
}

/**
 * Helper function to create deeply nested array schemas
 *
 * Creates schemas like: z.array(z.array(z.array(...)))
 */
function createNestedArraySchema(depth: number): z.ZodTypeAny {
  if (depth === 0) {
    return z.string();
  }
  return z.array(createNestedArraySchema(depth - 1));
}

/**
 * Helper function to create deeply nested union schemas
 *
 * Creates schemas with nested unions at each level
 */
function createNestedUnionSchema(depth: number): z.ZodTypeAny {
  if (depth === 0) {
    return z.string();
  }
  return z.union([
    createNestedUnionSchema(depth - 1),
    z.object({ type: z.literal('fallback') }),
  ]);
}

/**
 * Helper function to create deeply nested nullable schemas
 *
 * Creates schemas like: z.string().nullable().nullable()...
 */
function createNestedNullableSchema(depth: number): z.ZodTypeAny {
  if (depth === 0) {
    return z.string();
  }
  return createNestedNullableSchema(depth - 1).nullable();
}

describe('Depth Limit Guards', () => {
  describe('Warning at 80% Threshold', () => {
    it('emits depth_limit_warning at 80% of default maxDepth (13/16)', () => {
      const warnings: ConversionWarning[] = [];

      // Create 13-level deep nested schema (80% of default 16)
      const deepSchema = createNestedObjectSchema(13);

      zodToConvex(deepSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should have at least one depth warning
      const depthWarnings = warnings.filter(
        w => w.type === 'depth_limit_warning'
      );
      expect(depthWarnings.length).toBeGreaterThan(0);

      // Verify warning includes depth information
      const warning = depthWarnings[0];
      // Depth starts at 0, so 13 levels of nesting = depth 12
      expect(warning?.depth).toBeGreaterThanOrEqual(12);
      expect(warning?.message).toContain('Approaching recursion depth limit');
    });

    it('emits depth_limit_warning for nested arrays at threshold', () => {
      const warnings: ConversionWarning[] = [];

      // Create 13-level deep nested array schema
      const deepArraySchema = createNestedArraySchema(13);

      zodToConvex(deepArraySchema, {
        onWarning: w => warnings.push(w),
      });

      const depthWarnings = warnings.filter(
        w => w.type === 'depth_limit_warning'
      );
      expect(depthWarnings.length).toBeGreaterThan(0);
    });

    it('emits warnings with custom maxDepth at 80% threshold', () => {
      const warnings: ConversionWarning[] = [];

      // With maxDepth=10, warning should appear at depth 8
      const schema = createNestedObjectSchema(8);

      zodToConvex(schema, {
        onWarning: w => warnings.push(w),
        maxDepth: 10,
      });

      const depthWarnings = warnings.filter(
        w => w.type === 'depth_limit_warning'
      );
      expect(depthWarnings.length).toBeGreaterThan(0);
    });
  });

  describe('Short-Circuit at Max Depth', () => {
    it('short-circuits to v.any() when maxDepth is exceeded', () => {
      const warnings: ConversionWarning[] = [];

      // Create 17-level deep schema (exceeds default maxDepth of 16)
      const veryDeepSchema = createNestedObjectSchema(17);

      const result = zodToConvex(veryDeepSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should emit depth_limit_exceeded warning
      const exceededWarnings = warnings.filter(
        w => w.type === 'depth_limit_exceeded'
      );
      expect(exceededWarnings.length).toBeGreaterThan(0);

      // Verify result is a valid Convex validator
      expect(result).toBeDefined();
      expect(result).toHaveProperty('isConvexValidator', true);
    });

    it('short-circuits with custom maxDepth configuration', () => {
      const warnings: ConversionWarning[] = [];

      // Set low maxDepth for testing
      const schema = createNestedObjectSchema(6);

      zodToConvex(schema, {
        onWarning: w => warnings.push(w),
        maxDepth: 5,
      });

      // Should exceed custom limit
      const exceededWarnings = warnings.filter(
        w => w.type === 'depth_limit_exceeded'
      );
      expect(exceededWarnings.length).toBeGreaterThan(0);

      // Verify warning includes correct depth
      const warning = exceededWarnings[0];
      expect(warning?.depth).toBeGreaterThanOrEqual(5);
      expect(warning?.message).toContain('Maximum recursion depth (5)');
    });

    it('handles extremely deep union schemas', () => {
      const warnings: ConversionWarning[] = [];

      // Create pathological union nesting
      const deepUnionSchema = createNestedUnionSchema(20);

      zodToConvex(deepUnionSchema, {
        onWarning: w => warnings.push(w),
        maxDepth: 16,
      });

      // Should short-circuit
      expect(warnings.some(w => w.type === 'depth_limit_exceeded')).toBe(true);
    });

    it('handles deeply nested nullable chains', () => {
      const warnings: ConversionWarning[] = [];

      // Create pathological nullable nesting
      const deepNullableSchema = createNestedNullableSchema(18);

      const result = zodToConvex(deepNullableSchema, {
        onWarning: w => warnings.push(w),
        maxDepth: 16,
      });

      // Should short-circuit
      expect(warnings.some(w => w.type === 'depth_limit_exceeded')).toBe(true);
      expect(result).toBeDefined();
    });
  });

  describe('Normal Depth Schemas', () => {
    it('does not warn for shallow schemas', () => {
      const warnings: ConversionWarning[] = [];

      // Simple 3-level schema (well below threshold)
      const normalSchema = z.object({
        user: z.object({
          profile: z.object({
            name: z.string(),
            age: z.number(),
          }),
        }),
      });

      zodToConvex(normalSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should have no depth warnings
      const depthWarnings = warnings.filter(
        w =>
          w.type === 'depth_limit_warning' || w.type === 'depth_limit_exceeded'
      );
      expect(depthWarnings).toEqual([]);
    });

    it('does not warn for moderately nested schemas', () => {
      const warnings: ConversionWarning[] = [];

      // 10-level schema (below 80% threshold of 16)
      const moderateSchema = createNestedObjectSchema(10);

      zodToConvex(moderateSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should have no depth warnings
      const depthWarnings = warnings.filter(
        w =>
          w.type === 'depth_limit_warning' || w.type === 'depth_limit_exceeded'
      );
      expect(depthWarnings).toEqual([]);
    });

    it('handles complex real-world schemas without warnings', () => {
      const warnings: ConversionWarning[] = [];

      // Realistic complex schema similar to production use cases
      const realWorldSchema = z.object({
        event: z.object({
          type: z.literal('user.created'),
          data: z.object({
            user: z.object({
              id: z.string(),
              profile: z.object({
                name: z.string(),
                metadata: z.object({
                  tags: z.array(z.string()),
                  settings: z.record(z.string()),
                }),
              }),
            }),
          }),
        }),
      });

      zodToConvex(realWorldSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should process without depth warnings
      const depthWarnings = warnings.filter(
        w =>
          w.type === 'depth_limit_warning' || w.type === 'depth_limit_exceeded'
      );
      expect(depthWarnings).toEqual([]);
    });
  });

  describe('Warning Metadata', () => {
    it('includes depth in warning metadata', () => {
      const warnings: ConversionWarning[] = [];

      const deepSchema = createNestedObjectSchema(14);

      zodToConvex(deepSchema, {
        onWarning: w => warnings.push(w),
      });

      const depthWarning = warnings.find(w => w.type === 'depth_limit_warning');
      expect(depthWarning).toBeDefined();
      expect(depthWarning?.depth).toBeDefined();
      expect(typeof depthWarning?.depth).toBe('number');
    });

    it('includes location context in depth warnings', () => {
      const warnings: ConversionWarning[] = [];

      const deepSchema = z.object({
        data: z.object({
          nested: createNestedObjectSchema(13),
        }),
      });

      zodToConvex(deepSchema, {
        onWarning: w => warnings.push(w),
      });

      const depthWarning = warnings.find(w => w.type === 'depth_limit_warning');
      expect(depthWarning?.location).toBeDefined();
    });

    it('includes zodType in depth warnings', () => {
      const warnings: ConversionWarning[] = [];

      const deepSchema = createNestedObjectSchema(14);

      zodToConvex(deepSchema, {
        onWarning: w => warnings.push(w),
      });

      const depthWarning = warnings.find(w => w.type === 'depth_limit_warning');
      expect(depthWarning?.zodType).toBeDefined();
      expect(typeof depthWarning?.zodType).toBe('string');
    });
  });

  describe('Edge Cases', () => {
    it('handles maxDepth=0 gracefully', () => {
      const warnings: ConversionWarning[] = [];

      const schema = z.string();

      const result = zodToConvex(schema, {
        onWarning: w => warnings.push(w),
        maxDepth: 0,
      });

      // Should immediately short-circuit
      expect(warnings.some(w => w.type === 'depth_limit_exceeded')).toBe(true);
      expect(result).toBeDefined();
    });

    it('handles maxDepth=1 with simple schema', () => {
      const warnings: ConversionWarning[] = [];

      const schema = z.string();

      const result = zodToConvex(schema, {
        onWarning: w => warnings.push(w),
        maxDepth: 1,
      });

      // Simple schema at depth 0 should succeed
      expect(result).toBeDefined();
      expect(result).toHaveProperty('isConvexValidator', true);
    });

    it('handles very high maxDepth configuration', () => {
      const warnings: ConversionWarning[] = [];

      const schema = createNestedObjectSchema(25);

      const result = zodToConvex(schema, {
        onWarning: w => warnings.push(w),
        maxDepth: 100, // Very high limit
      });

      // Should process without hitting limit
      // (Note: In practice, TypeScript may still have issues at extreme depths)
      expect(result).toBeDefined();
    });

    it('emits multiple warnings for schemas with multiple deep branches', () => {
      const warnings: ConversionWarning[] = [];

      // Schema with multiple independent deep branches
      const multiDeepSchema = z.object({
        branch1: createNestedObjectSchema(14),
        branch2: createNestedObjectSchema(14),
        branch3: createNestedObjectSchema(14),
      });

      zodToConvex(multiDeepSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should emit warnings for each deep branch
      const depthWarnings = warnings.filter(
        w => w.type === 'depth_limit_warning'
      );
      expect(depthWarnings.length).toBeGreaterThan(1);
    });
  });

  describe('Mixed Nesting Types', () => {
    it('tracks depth correctly through mixed object/array nesting', () => {
      const warnings: ConversionWarning[] = [];

      // Create schema mixing objects and arrays
      const mixedSchema = z.object({
        level1: z.array(
          z.object({
            level2: z.array(
              z.object({
                level3: z.array(
                  z.object({
                    level4: z.array(
                      z.object({
                        level5: z.array(
                          z.object({
                            level6: z.array(
                              z.object({
                                level7: z.array(
                                  z.object({
                                    level8: z.array(
                                      z.object({
                                        level9: z.array(
                                          z.object({
                                            level10: z.array(
                                              z.object({
                                                level11: z.array(
                                                  z.object({
                                                    level12: z.array(
                                                      z.object({
                                                        level13: z.array(
                                                          z.object({
                                                            value: z.string(),
                                                          })
                                                        ),
                                                      })
                                                    ),
                                                  })
                                                ),
                                              })
                                            ),
                                          })
                                        ),
                                      })
                                    ),
                                  })
                                ),
                              })
                            ),
                          })
                        ),
                      })
                    ),
                  })
                ),
              })
            ),
          })
        ),
      });

      zodToConvex(mixedSchema, {
        onWarning: w => warnings.push(w),
      });

      // Should trigger depth warnings
      const depthWarnings = warnings.filter(
        w => w.type === 'depth_limit_warning'
      );
      expect(depthWarnings.length).toBeGreaterThan(0);
    });
  });
});
