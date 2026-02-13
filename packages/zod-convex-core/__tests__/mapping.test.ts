/**
 * @libar-dev/zodvex - Mapping Tests
 *
 * Tests for Zod v4 to Convex validator conversion
 * Adapted from zodvex by Jake Hebert
 */

import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodToConvex, zodToConvexFields, type ConversionWarning } from '../src/mapping';

describe('zodToConvex', () => {
  it('maps basic string', () => {
    const schema = z.string();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('maps optional string correctly', () => {
    const schema = z.string().optional();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.optional(v.string()));
  });

  it('maps nullable string correctly', () => {
    const schema = z.string().nullable();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.union(v.string(), v.null()));
  });

  it('maps optional nullable string correctly', () => {
    const schema = z.string().optional().nullable();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.optional(v.union(v.string(), v.null())));
  });

  it('maps numbers to float64', () => {
    const schema = z.number();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.float64());
  });

  it('maps bigint to int64', () => {
    const schema = z.bigint();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.int64());
  });

  it('maps boolean', () => {
    const schema = z.boolean();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.boolean());
  });

  it('maps arrays', () => {
    const schema = z.array(z.string());
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.array(v.string()));
  });

  it('maps optional arrays', () => {
    const schema = z.array(z.string()).optional();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.optional(v.array(v.string())));
  });

  it('maps records', () => {
    const schema = z.record(z.string());
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.record(v.string(), v.string()));
  });

  it('maps dates as float64', () => {
    const schema = z.date();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.float64());
  });

  it('maps string literals', () => {
    const schema = z.literal('test');
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.literal('test'));
  });

  it('maps number literals', () => {
    const schema = z.literal(42);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.literal(42));
  });

  it('maps boolean literals', () => {
    const schema = z.literal(true);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.literal(true));
  });

  it('maps null literals to v.null()', () => {
    const schema = z.literal(null);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.null());
  });

  it('throws error for undefined literals', () => {
    const schema = z.literal(undefined);
    expect(() => zodToConvex(schema)).toThrow(
      'z.literal(undefined) is not supported by Convex'
    );
  });

  it('maps unions', () => {
    const schema = z.union([z.string(), z.number()]);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.union(v.string(), v.float64()));
  });

  it('maps enums', () => {
    const schema = z.enum(['a', 'b', 'c']);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(
      v.union(v.literal('a'), v.literal('b'), v.literal('c'))
    );
  });

  it('throws for unsupported transforms without codec', () => {
    const schema = z.string().transform(s => s.toUpperCase());
    expect(() => zodToConvex(schema)).toThrow(
      /Converter: No codec registered and no convertible inner schema found/
    );
  });
});

describe('zodToConvexFields', () => {
  it('converts object shape to field validators', () => {
    const shape = {
      name: z.string(),
      age: z.number().optional(),
      active: z.boolean(),
    };

    const validators = zodToConvexFields(shape);

    expect(validators).toEqual({
      name: v.string(),
      age: v.optional(v.float64()),
      active: v.boolean(),
    });
  });

  it('handles nested objects', () => {
    const shape = {
      user: z.object({
        name: z.string(),
        email: z.string(),
      }),
    };

    const validators = zodToConvexFields(shape);

    expect(validators).toEqual({
      user: v.object({
        name: v.string(),
        email: v.string(),
      }),
    });
  });

  it('accepts ZodObject directly', () => {
    const schema = z.object({
      id: z.string(),
      count: z.number(),
    });

    const validators = zodToConvexFields(schema);

    expect(validators).toEqual({
      id: v.string(),
      count: v.float64(),
    });
  });

  it('handles mixed optional and nullable fields', () => {
    const shape = {
      required: z.string(),
      optional: z.string().optional(),
      nullable: z.string().nullable(),
      both: z.string().optional().nullable(),
    };

    const validators = zodToConvexFields(shape);

    expect(validators).toEqual({
      required: v.string(),
      optional: v.optional(v.string()),
      nullable: v.union(v.string(), v.null()),
      both: v.optional(v.union(v.string(), v.null())),
    });
  });
});

describe('Edge Cases', () => {
  it('handles empty objects', () => {
    const schema = z.object({});
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.object({}));
  });

  it('handles deeply nested optional fields', () => {
    const schema = z.object({
      level1: z
        .object({
          level2: z
            .object({
              value: z.string().optional(),
            })
            .optional(),
        })
        .optional(),
    });

    const validator = zodToConvex(schema);
    expect(validator.kind).toBe('object');
  });

  it('handles complex record types', () => {
    const schema = z.record(z.string(), z.number().optional());
    const validator = zodToConvex(schema);
    expect(validator.kind).toBe('record');
  });

  it('handles nullable optional combinations', () => {
    const schema = z.string().optional().nullable();
    const validator = zodToConvex(schema);
    // .optional().nullable() results in a union type
    expect(validator.kind).toBe('union');
  });

  it('handles null literals in unions', () => {
    const schema = z.union([z.string(), z.literal(null)]);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.union(v.string(), v.null()));
  });

  it('handles null literals in discriminated unions', () => {
    const schema = z.discriminatedUnion('type', [
      z.object({ type: z.literal('active'), value: z.string() }),
      z.object({ type: z.literal('inactive'), value: z.literal(null) }),
    ]);
    const validator = zodToConvex(schema);
    expect(validator.kind).toBe('union');
  });

  it('handles null literals in arrays', () => {
    const schema = z.array(z.literal(null));
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.array(v.null()));
  });
});

describe('Additional Type Conversions', () => {
  it('maps tuple to object with numeric keys', () => {
    const schema = z.tuple([z.string(), z.number()]);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.object({ _0: v.string(), _1: v.float64() }));
  });

  it('maps empty tuple to empty object', () => {
    const schema = z.tuple([]);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.object({}));
  });

  it('maps lazy schema to resolved type', () => {
    const schema = z.lazy(() => z.string());
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('maps z.instanceof(Date) to v.float64()', () => {
    const schema = z.instanceof(Date);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.float64());
  });

  it('maps z.instanceof(ArrayBuffer) to v.bytes()', () => {
    const schema = z.instanceof(ArrayBuffer);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.bytes());
  });

  it('maps z.instanceof(Uint8Array) to v.bytes()', () => {
    const schema = z.instanceof(Uint8Array);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.bytes());
  });

  it('maps z.void() to v.any() with warning', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.void();
    const validator = zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    expect(validator.kind).toBe('any');
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.some(w => w.type === 'unsupported_type')).toBe(true);
  });

  it('maps z.never() to v.any() with warning', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.never();
    const validator = zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    expect(validator.kind).toBe('any');
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.some(w => w.type === 'unsupported_type')).toBe(true);
  });

  it('maps z.undefined() to v.any() with warning', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.undefined();
    const validator = zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    expect(validator.kind).toBe('any');
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.some(w => w.type === 'unsupported_type')).toBe(true);
  });

  it('maps z.string().default() to v.optional(v.string())', () => {
    const schema = z.string().default('hello');
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.optional(v.string()));
  });

  it('maps z.record(z.string().optional()) with union value type', () => {
    const schema = z.record(z.string().optional());
    const validator = zodToConvex(schema);
    expect(validator).toEqual(
      v.record(v.string(), v.union(v.string(), v.null()))
    );
  });

  it('maps z.any() to v.any()', () => {
    const schema = z.any();
    const validator = zodToConvex(schema);
    expect(validator.kind).toBe('any');
  });

  it('maps z.unknown() to v.any()', () => {
    const schema = z.unknown();
    const validator = zodToConvex(schema);
    expect(validator.kind).toBe('any');
  });

  it('maps z.intersection() to v.any() with warning', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.intersection(
      z.object({ a: z.string() }),
      z.object({ b: z.number() })
    );
    const validator = zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    expect(validator.kind).toBe('any');
    expect(warnings.some(w => w.zodType === 'intersection')).toBe(true);
  });
});
