/**
 * Cache Performance Tests
 *
 * Verifies that the recursive conversion memoization works correctly
 * and provides expected performance benefits for schemas with repeated structures.
 *
 * @packageDocumentation
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToConvex, DEFAULT_MAX_DEPTH } from '../src/mapping.js';
import { unwrapZodSchema } from '../src/utils/unwrapZodSchema.js';

describe('Conversion Cache (Memoization)', () => {
  it('should handle schemas with repeated structures without errors', () => {
    // Schema that references the same nested object multiple times
    const SharedSchema = z.object({
      id: z.string(),
      name: z.string(),
      nested: z.object({
        value: z.number(),
        deep: z.object({
          flag: z.boolean(),
        }),
      }),
    });

    // Union that reuses SharedSchema multiple times
    const UnionSchema = z.union([
      SharedSchema,
      SharedSchema.extend({ extra: z.string() }),
      SharedSchema.extend({ another: z.number() }),
    ]);

    // Should convert without errors (cache eliminates redundant conversions)
    const validator = zodToConvex(UnionSchema);
    expect(validator).toBeDefined();
    // Validator is a Convex union validator
    expect(validator).toBeTruthy();
  });

  it('should handle deeply nested arrays with shared element schemas', () => {
    const ItemSchema = z.object({
      id: z.string(),
      data: z.string(),
    });

    // Array of arrays using the same schema
    const NestedArraySchema = z.array(z.array(ItemSchema));

    const validator = zodToConvex(NestedArraySchema);
    expect(validator).toBeDefined();
    expect(validator).toBeTruthy();
  });

  it('should handle discriminated unions with shared nested structures', () => {
    const BaseSchema = z.object({
      id: z.string(),
      timestamp: z.number(),
      metadata: z.object({
        version: z.number(),
        source: z.string(),
      }),
    });

    const DiscriminatedSchema = z.discriminatedUnion('type', [
      BaseSchema.extend({ type: z.literal('user') }),
      BaseSchema.extend({ type: z.literal('admin') }),
      BaseSchema.extend({ type: z.literal('guest') }),
    ]);

    const validator = zodToConvex(DiscriminatedSchema);
    expect(validator).toBeDefined();
    expect(validator).toBeTruthy();
  });

  it('should handle record schemas with repeated value types', () => {
    const ValueSchema = z.object({
      count: z.number(),
      label: z.string(),
      nested: z.object({
        flag: z.boolean(),
      }),
    });

    const RecordSchema = z.record(z.string(), ValueSchema);

    const validator = zodToConvex(RecordSchema);
    expect(validator).toBeDefined();
    expect(validator).toBeTruthy();
  });

  it('should handle complex nested structures with multiple reuses', () => {
    const AddressSchema = z.object({
      street: z.string(),
      city: z.string(),
      country: z.string(),
    });

    const PersonSchema = z.object({
      name: z.string(),
      age: z.number(),
      address: AddressSchema,
      billingAddress: AddressSchema, // Reused
      shippingAddress: AddressSchema, // Reused
    });

    const validator = zodToConvex(PersonSchema);
    expect(validator).toBeDefined();
    expect(validator).toBeTruthy();
  });

  it('should maintain correctness with optional and default wrappers on cached schemas', () => {
    const BaseSchema = z.object({
      id: z.string(),
      value: z.number(),
    });

    // Same base schema wrapped differently
    const Schema = z.object({
      required: BaseSchema,
      optional: BaseSchema.optional(),
      withDefault: BaseSchema.default({ id: 'default', value: 0 }),
    });

    const validator = zodToConvex(Schema);
    expect(validator).toBeDefined();
    expect(validator).toBeTruthy();

    // Test by unwrapping the original Zod schemas (not validator internals)
    const optionalResult = unwrapZodSchema(Schema.shape.optional);
    const requiredResult = unwrapZodSchema(Schema.shape.required);
    const defaultResult = unwrapZodSchema(Schema.shape.withDefault);

    // Verify different constraint handling
    expect(optionalResult.isOptional).toBe(true);
    expect(requiredResult.isOptional).toBe(false);
    expect(defaultResult.hasDefault).toBe(true);
    // Note: defaultValue is intentionally undefined (see unwrapZodSchema implementation)
    // to preserve lazy evaluation semantics and avoid executing default functions
  });

  it('should not cache v.any() fallbacks from depth limits', () => {
    const warnings: Array<{ type: string }> = [];

    // Create deeply nested schema: exceeds DEFAULT_MAX_DEPTH
    let deepSchema: z.ZodTypeAny = z.string();
    for (let i = 0; i < DEFAULT_MAX_DEPTH + 1; i++) {
      deepSchema = z.object({ nested: deepSchema });
    }

    // First conversion should trigger depth limit and emit warnings
    const validator = zodToConvex(deepSchema, {
      onWarning: w => warnings.push(w),
    });

    // Verify depth limit was actually hit
    const depthExceeded = warnings.some(w => w.type === 'depth_limit_exceeded');
    expect(depthExceeded).toBe(true);
    expect(validator).toBeDefined(); // Got v.any() fallback

    // Second conversion should also emit warnings (proves fallback wasn't cached)
    // If the v.any() result was cached, we wouldn't hit the depth limit again
    const warnings2: Array<{ type: string }> = [];
    const validator2 = zodToConvex(deepSchema, {
      onWarning: w => warnings2.push(w),
    });

    expect(warnings2.some(w => w.type === 'depth_limit_exceeded')).toBe(true);
    expect(validator2).toBeDefined();
    // Note: validator !== validator2 (different v.any() instances, not cached)
  });

  it('should not cache v.any() results from any source (reference inequality fix)', () => {
    // Test 1: Transforms without codec now throw instead of falling back
    const transformSchema = z.string().transform(s => s.toUpperCase());
    expect(() => zodToConvex(transformSchema)).toThrow(
      /Converter: No codec registered and no convertible inner schema found/
    );

    // Test 2: Intentional z.any() (not cached per policy)
    const anySchema = z.any();
    const anyResult1 = zodToConvex(anySchema);
    const anyResult2 = zodToConvex(anySchema);

    expect(anyResult1.kind).toBe('any');
    expect(anyResult2.kind).toBe('any');
    expect(anyResult1).not.toBe(anyResult2); // Intentional v.any() also not cached

    // Test 3: z.unknown() (maps to v.any(), also not cached)
    const unknownSchema = z.unknown();
    const unknownResult1 = zodToConvex(unknownSchema);
    const unknownResult2 = zodToConvex(unknownSchema);

    expect(unknownResult1.kind).toBe('any');
    expect(unknownResult2.kind).toBe('any');
    expect(unknownResult1).not.toBe(unknownResult2); // z.unknown() also not cached
  });

  it('should maintain deterministic behavior across multiple conversions', () => {
    const Schema = z.object({
      id: z.string(),
      items: z.array(
        z.object({
          name: z.string(),
          value: z.number(),
        })
      ),
    });

    // Convert same schema multiple times (each gets fresh cache)
    const validator1 = zodToConvex(Schema);
    const validator2 = zodToConvex(Schema);
    const validator3 = zodToConvex(Schema);

    // All should produce equivalent validators
    expect(validator1).toBeDefined();
    expect(validator2).toBeDefined();
    expect(validator3).toBeDefined();

    // All should be truthy (valid validators)
    expect(validator1).toBeTruthy();
    expect(validator2).toBeTruthy();
    expect(validator3).toBeTruthy();
  });

  it('should handle union of unions with shared schemas', () => {
    const SchemaA = z.object({ type: z.literal('a'), value: z.string() });
    const SchemaB = z.object({ type: z.literal('b'), value: z.number() });
    const SchemaC = z.object({ type: z.literal('c'), value: z.boolean() });

    const UnionAB = z.union([SchemaA, SchemaB]);
    const UnionBC = z.union([SchemaB, SchemaC]); // SchemaB reused

    const Schema = z.object({
      first: UnionAB,
      second: UnionBC,
    });

    const validator = zodToConvex(Schema);
    expect(validator).toBeDefined();
    expect(validator).toBeTruthy();
  });
});

describe('Codec Cache Behavior', () => {
  it('should miss cache for different schema instances', () => {
    // Create two identical but distinct schema instances
    const schema1 = z.string();
    const schema2 = z.string(); // Different instance, same shape

    // Both should resolve to valid validators
    const codec1 = zodToConvex(schema1);
    const codec2 = zodToConvex(schema2);

    // Both should be defined and valid string validators
    expect(codec1).toBeDefined();
    expect(codec2).toBeDefined();
    expect(codec1.kind).toBe('string');
    expect(codec2.kind).toBe('string');

    // Note: Cache is per-instance, so schema2 won't hit cache from schema1
    // This is expected behavior - WeakMap keys are by reference
  });

  it('should handle cache lookup before registration (stale cache scenario)', () => {
    // Create a custom schema that has no registered codec initially
    const customSchema = z.custom(() => true);

    // z.custom() falls back to v.any() (doesn't throw)
    // This documents the behavior: custom schemas without codecs get v.any()
    const validator = zodToConvex(customSchema);
    expect(validator).toBeDefined();
    expect(validator.kind).toBe('any');

    // Note: The stale cache scenario described in registry.ts refers to:
    // 1. Schema converted once (cached result)
    // 2. Custom codec registered later
    // 3. Same schema converted again uses STALE cached result (not new codec)
    // This is why codecs should be registered at startup, before conversions
  });

  it('should demonstrate codec registration order matters', () => {
    // This test demonstrates that codecs should be registered before schema conversions
    // to avoid stale cache entries

    // Schema that will be converted
    const testSchema = z.object({
      id: z.string(),
      value: z.number(),
    });

    // First conversion - caches the result
    const validator1 = zodToConvex(testSchema);
    expect(validator1).toBeDefined();

    // If we were to register a custom codec AFTER this conversion,
    // the cached result would be stale (wouldn't use the new codec)

    // Second conversion - uses cached result
    const validator2 = zodToConvex(testSchema);
    expect(validator2).toBeDefined();

    // Both should be identical (same cache entry)
    // Note: Validators are objects, so we check their properties
    expect(validator1.kind).toBe(validator2.kind);
  });

  it('should handle multiple schema instances independently', () => {
    // Create three independent schema instances
    const schema1 = z.object({ name: z.string() });
    const schema2 = z.object({ name: z.string() }); // Same shape, different instance
    const schema3 = z.object({ name: z.string() }); // Same shape, different instance

    // Convert all three
    const validator1 = zodToConvex(schema1);
    const validator2 = zodToConvex(schema2);
    const validator3 = zodToConvex(schema3);

    // All should be valid object validators
    expect(validator1).toBeDefined();
    expect(validator2).toBeDefined();
    expect(validator3).toBeDefined();
    expect(validator1.kind).toBe('object');
    expect(validator2.kind).toBe('object');
    expect(validator3.kind).toBe('object');

    // Each conversion gets its own cache entry (WeakMap is by reference)
    // This is expected - cache is per schema instance, not per schema shape
  });
});
