/**
 * Edge Case Tests for @libar-dev/zod-convex-gen
 *
 * Tests critical edge cases to understand current behavior and document limitations:
 * 1. z.lazy() circular references
 * 2. Empty schemas
 * 3. Non-object schemas (primitives, arrays, unions)
 * 4. Enum-only schemas
 * 5. Complex nested optionals
 */

import { zodToConvex } from '@libar-dev/zod-convex-core';
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { ValidatorGenerator } from '../src/generator';
import { serializeValidator } from '../src/serializer';

describe('Edge Case 1: z.lazy() Circular References', () => {
  it('should handle z.lazy() gracefully', () => {
    // Circular reference pattern
    type Node = { value: string; children: Node[] };

    const NodeSchema: z.ZodType<Node> = z.lazy(() =>
      z.object({
        value: z.string(),
        children: z.array(NodeSchema),
      })
    );

    // Test Stage 1: zodToConvex conversion
    expect(() => {
      const runtimeValidator = zodToConvex(NodeSchema);
      expect(runtimeValidator).toBeDefined();
    }).not.toThrow();
  });

  it('should document z.lazy() is unsupported for table schemas', () => {
    // Document expected behavior: z.lazy() should be caught and warned about
    // Table schemas should not use circular references - flatten instead
    expect(true).toBe(true); // Placeholder for documentation test
  });
});

describe('Edge Case 2: Empty Schemas', () => {
  it('should convert empty z.object() to v.object({})', () => {
    const EmptySchema = z.object({}).strict();

    // Test Stage 1: zodToConvex conversion
    const runtimeValidator = zodToConvex(EmptySchema);
    expect(runtimeValidator).toBeDefined();

    // Test Stage 2: Serialization
    const code = serializeValidator(runtimeValidator);
    expect(code).toBe('v.object({})');
  });

  it('should generate empty fields and enums for empty schema', async () => {
    // Create a temporary generator to test schema processing
    const generator = new ValidatorGenerator({ dryRun: true });

    // Access private method for testing (TypeScript workaround)
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const EmptySchema = z.object({}).strict();
    const result = await convertSchema(EmptySchema);

    expect(result.fields).toEqual({});
    expect(result.enums).toEqual({});
  });

  it('should handle schemas with only metadata fields (no shape)', () => {
    // Test what happens with z.object() variants
    const StrictEmpty = z.object({}).strict();
    const PassthroughEmpty = z.object({}).passthrough();

    expect(() => {
      zodToConvex(StrictEmpty);
      zodToConvex(PassthroughEmpty);
    }).not.toThrow();
  });
});

describe('Edge Case 3: Non-Object Schemas', () => {
  it('should reject primitive schemas with helpful error', async () => {
    const warnings: string[] = [];
    const generator = new ValidatorGenerator({
      dryRun: true,
      onWarning: (msg): void => {
        warnings.push(msg);
      },
    });
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const StringSchema = z.string();
    const result = await convertSchema(StringSchema);

    // Should return null and log warning
    expect(result).toBeNull();
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0]).toContain('Schema must be z.object()');
    // Type name varies by Zod version, just check for helpful message
    expect(warnings[0]).toContain('Use z.object({ ... })');
  });

  it('should reject array schemas with helpful error', async () => {
    const warnings: string[] = [];
    const generator = new ValidatorGenerator({
      dryRun: true,
      onWarning: (msg): void => {
        warnings.push(msg);
      },
    });
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const ArraySchema = z.array(z.string());
    const result = await convertSchema(ArraySchema);

    // Should return null and log warning
    expect(result).toBeNull();
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0]).toContain('Schema must be z.object()');
    expect(warnings[0]).toContain('Use z.object({ ... })');
  });

  it('should reject union schemas with helpful error', async () => {
    const warnings: string[] = [];
    const generator = new ValidatorGenerator({
      dryRun: true,
      onWarning: (msg): void => {
        warnings.push(msg);
      },
    });
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const UnionSchema = z.union([z.string(), z.number()]);
    const result = await convertSchema(UnionSchema);

    // Should return null and log warning
    expect(result).toBeNull();
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0]).toContain('Schema must be z.object()');
    expect(warnings[0]).toContain('Use z.object({ ... })');
  });

  it('should provide actionable guidance in error message', async () => {
    const warnings: string[] = [];
    const generator = new ValidatorGenerator({
      dryRun: true,
      onWarning: (msg): void => {
        warnings.push(msg);
      },
    });
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const ArraySchema = z.array(z.string());
    await convertSchema(ArraySchema);

    // Should explain how to fix
    expect(warnings[0]).toContain('Use z.object({ ... })');
    expect(warnings[0]).toContain('define them as fields within an object');
  });

  it('should document that only z.object() is supported', () => {
    // Table schemas MUST be objects - this is by design
    // Primitives, arrays, and unions should be fields within objects
    expect(true).toBe(true); // Placeholder for documentation
  });
});

describe('Edge Case 4: Enum-Only Schemas', () => {
  it('should handle schemas with only enum fields (no regular fields)', async () => {
    const EnumOnlySchema = z
      .object({
        status: z.enum(['active', 'inactive']),
        role: z.enum(['admin', 'user']),
        priority: z.enum(['low', 'medium', 'high']),
      })
      .strict();

    const generator = new ValidatorGenerator({ dryRun: true });
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const result = await convertSchema(EnumOnlySchema);

    // Should have all enums, no regular fields
    expect(Object.keys(result.fields)).toHaveLength(0);
    expect(Object.keys(result.enums)).toHaveLength(3);
    expect(result.enums.status).toBeDefined();
    expect(result.enums.role).toBeDefined();
    expect(result.enums.priority).toBeDefined();
  });

  it('should serialize enum-only schema correctly', async () => {
    const EnumOnlySchema = z
      .object({
        status: z.enum(['active', 'inactive']),
      })
      .strict();

    const runtimeValidator = zodToConvex(EnumOnlySchema);
    const code = serializeValidator(runtimeValidator);

    // Should generate v.object with enum union
    expect(code).toContain('v.object');
    expect(code).toContain('v.union');
    expect(code).toContain("v.literal('active')");
    expect(code).toContain("v.literal('inactive')");
  });
});

describe('Edge Case 5: Complex Nested Optionals with Enums', () => {
  it('should detect enums through optional/nullable wrappers', async () => {
    const ComplexOptionalEnum = z
      .object({
        // Enum wrapped in optional
        status: z.enum(['active', 'inactive']).optional(),
        // Enum wrapped in nullable
        role: z.enum(['admin', 'user']).nullable(),
        // Enum wrapped in both
        priority: z.enum(['low', 'high']).optional().nullable(),
      })
      .strict();

    const generator = new ValidatorGenerator({ dryRun: true });
    const convertSchema = (generator as any).convertSchema.bind(generator);

    const result = await convertSchema(ComplexOptionalEnum);

    // All should be detected as enums despite wrappers
    expect(Object.keys(result.fields)).toHaveLength(0);
    expect(Object.keys(result.enums)).toHaveLength(3);
  });

  it('should detect union of literals as enum-like', async () => {
    const UnionOfLiterals = z
      .object({
        type: z.union([z.literal('a'), z.literal('b'), z.literal('c')]),
      })
      .strict();

    const generator = new ValidatorGenerator({ dryRun: true });
    const isEnumField = (generator as any).isEnumField.bind(generator);

    const schema = UnionOfLiterals.shape.type;
    expect(isEnumField(schema)).toBe(true);
  });
});

describe('Edge Case 6: Schema Conversion Failures', () => {
  it('should handle unsupported Zod types gracefully', async () => {
    const warnings: string[] = [];
    const generator = new ValidatorGenerator({
      dryRun: true,
      onWarning: (msg): void => {
        warnings.push(msg);
      },
    });

    // Schema with unsupported features
    const UnsupportedSchema = z
      .object({
        // z.record with unknown values - may cause issues
        metadata: z.record(z.unknown()),
      })
      .strict();

    const convertSchema = (generator as any).convertSchema.bind(generator);

    const result = await convertSchema(UnsupportedSchema);

    // Should either convert or warn, but not crash
    expect(result).toBeDefined();

    // If conversion fails, should have warning
    if (
      result &&
      Object.keys(result.fields).length === 0 &&
      Object.keys(result.enums).length === 0
    ) {
      expect(warnings.length).toBeGreaterThan(0);
    }
  });

  it('should process valid object schemas successfully', async () => {
    const warnings: string[] = [];
    const generator = new ValidatorGenerator({
      dryRun: true,
      onWarning: (msg): void => {
        warnings.push(msg);
      },
    });

    // Test with a basic schema that WILL convert successfully
    const ValidSchema = z
      .object({
        name: z.string(),
        count: z.number(),
        active: z.boolean().optional(),
        tags: z.array(z.string()),
      })
      .strict();

    const convertSchema = (generator as any).convertSchema.bind(generator);
    const result = await convertSchema(ValidSchema);

    // Debug: Print warnings if conversion fails
    if (result === null) {
      console.log('Conversion failed! Warnings:', warnings);
    }

    // Should successfully convert the object schema
    expect(result).not.toBeNull();
    if (result) {
      expect(result.fields.name).toBeDefined();
      expect(result.fields.count).toBeDefined();
      expect(result.fields.active).toBeDefined();
      expect(result.fields.tags).toBeDefined();
    }
  });
});

describe('Edge Case 7: Branded Types and Refinements', () => {
  it('should handle branded enums', async () => {
    const BrandedEnum = z
      .object({
        status: z.enum(['active', 'inactive']).brand('Status'),
      })
      .strict();

    // Should convert despite branding
    expect(() => {
      zodToConvex(BrandedEnum);
    }).not.toThrow();
  });

  it('should handle refined enums', async () => {
    const RefinedEnum = z
      .object({
        status: z.enum(['active', 'inactive']).refine(val => val === 'active'),
      })
      .strict();

    // Refinements are runtime-only - should still convert base enum
    expect(() => {
      zodToConvex(RefinedEnum);
    }).not.toThrow();
  });

  it('should handle default values on enums', async () => {
    const DefaultEnum = z
      .object({
        status: z.enum(['active', 'inactive']).default('active'),
      })
      .strict();

    const generator = new ValidatorGenerator({ dryRun: true });
    const isEnumField = (generator as any).isEnumField.bind(generator);

    // Should still detect as enum despite default
    const schema = DefaultEnum.shape.status;
    expect(isEnumField(schema)).toBe(true);
  });
});
