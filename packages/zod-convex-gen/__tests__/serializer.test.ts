/**
 * Tests for validator serializer
 *
 * Validates that runtime Convex validators are correctly serialized to TypeScript code
 */

import { v } from 'convex/values';
import { describe, it, expect } from 'vitest';
import { serializeValidator, serializeValidatorMap } from '../src/serializer';

describe('serializeValidator', () => {
  it('serializes string validators', () => {
    const validator = v.string();
    const result = serializeValidator(validator);
    expect(result).toBe('v.string()');
  });

  it('serializes number validators as float64', () => {
    const validator = v.float64();
    const result = serializeValidator(validator);
    expect(result).toBe('v.float64()');
  });

  it('serializes boolean validators', () => {
    const validator = v.boolean();
    const result = serializeValidator(validator);
    expect(result).toBe('v.boolean()');
  });

  it('serializes optional validators', () => {
    const validator = v.optional(v.string());
    const result = serializeValidator(validator);
    expect(result).toBe('v.optional(v.string())');
  });

  it('serializes ID validators with table name', () => {
    const validator = v.id('users');
    const result = serializeValidator(validator);
    expect(result).toBe("v.id('users')");
  });

  it('serializes literal validators', () => {
    const validator = v.literal('active');
    const result = serializeValidator(validator);
    expect(result).toBe("v.literal('active')");
  });

  it('serializes array validators', () => {
    const validator = v.array(v.string());
    const result = serializeValidator(validator);
    expect(result).toBe('v.array(v.string())');
  });

  it('serializes union validators', () => {
    const validator = v.union(v.literal('a'), v.literal('b'));
    const result = serializeValidator(validator);
    expect(result).toContain('v.union');
    expect(result).toContain("v.literal('a')");
    expect(result).toContain("v.literal('b')");
  });

  it('serializes object validators', () => {
    const validator = v.object({
      name: v.string(),
      age: v.float64(),
    });
    const result = serializeValidator(validator);
    expect(result).toContain('v.object');
    expect(result).toContain('name: v.string()');
    expect(result).toContain('age: v.float64()');
  });

  it('serializes nested object validators', () => {
    const validator = v.object({
      user: v.object({
        name: v.string(),
        email: v.string(),
      }),
    });
    const result = serializeValidator(validator);
    expect(result).toContain('user: v.object');
    expect(result).toContain('name: v.string()');
    expect(result).toContain('email: v.string()');
  });

  it('serializes record validators', () => {
    const validator = v.record(v.string(), v.float64());
    const result = serializeValidator(validator);
    // Note: Convex record values may serialize as v.any() depending on runtime introspection
    expect(result).toContain('v.record(v.string()');
  });

  it('handles complex nested structures', () => {
    const validator = v.object({
      id: v.id('users'),
      profile: v.optional(
        v.object({
          name: v.string(),
          tags: v.array(v.string()),
        })
      ),
      status: v.union(v.literal('active'), v.literal('inactive')),
    });

    const result = serializeValidator(validator);
    expect(result).toContain("v.id('users')");
    expect(result).toContain('v.optional');
    expect(result).toContain('v.array(v.string())');
    expect(result).toContain('v.union');
  });

  describe('Complex Record Serialization', () => {
    it('serializes record with simple union values', () => {
      const validator = v.record(
        v.string(),
        v.union(v.literal('text'), v.literal('number'))
      );
      const result = serializeValidator(validator);

      expect(result).toContain('v.record(v.string()');
      expect(result).toContain('v.union');
      expect(result).toContain("v.literal('text')");
      expect(result).toContain("v.literal('number')");
      expect(result).not.toContain('v.any()');
    });

    it('serializes record with object union values', () => {
      const validator = v.record(
        v.string(),
        v.union(
          v.object({ type: v.literal('text'), content: v.string() }),
          v.object({ type: v.literal('number'), value: v.float64() })
        )
      );
      const result = serializeValidator(validator);

      expect(result).toContain('v.record(v.string()');
      expect(result).toContain('v.union');
      expect(result).toContain('v.object');
      expect(result).toContain("type: v.literal('text')");
      expect(result).toContain('content: v.string()');
      expect(result).toContain("type: v.literal('number')");
      expect(result).toContain('value: v.float64()');
      expect(result).not.toContain('v.any()');
    });

    it('serializes record with nested object union values', () => {
      const validator = v.record(
        v.string(),
        v.union(
          v.object({
            type: v.literal('nested'),
            data: v.object({ x: v.float64(), y: v.float64() }),
          }),
          v.object({ type: v.literal('simple'), value: v.string() })
        )
      );
      const result = serializeValidator(validator);

      expect(result).toContain('v.record(v.string()');
      expect(result).toContain('v.union');
      expect(result).toContain("type: v.literal('nested')");
      expect(result).toContain('data: v.object');
      expect(result).toContain('x: v.float64()');
      expect(result).toContain('y: v.float64()');
      expect(result).not.toContain('v.any()');
    });

    it('serializes record with union of primitives and null (nullable pattern)', () => {
      // Convex doesn't support v.optional() in records, but unions with null work
      const validator = v.record(
        v.string(),
        v.union(v.literal('a'), v.literal('b'), v.null())
      );
      const result = serializeValidator(validator);

      expect(result).toContain('v.record(v.string()');
      expect(result).toContain('v.union');
      expect(result).toContain("v.literal('a')");
      expect(result).toContain("v.literal('b')");
      expect(result).toContain('v.null()');
      expect(result).not.toContain('v.any()');
    });

    it('serializes record with union containing null', () => {
      const validator = v.record(v.string(), v.union(v.string(), v.null()));
      const result = serializeValidator(validator);

      expect(result).toContain('v.record(v.string()');
      expect(result).toContain('v.union');
      expect(result).toContain('v.string()');
      expect(result).toContain('v.null()');
      expect(result).not.toContain('v.any()');
    });

    it('serializes record with array of unions', () => {
      const validator = v.record(
        v.string(),
        v.array(v.union(v.literal('x'), v.literal('y')))
      );
      const result = serializeValidator(validator);

      expect(result).toContain('v.record(v.string()');
      expect(result).toContain('v.array');
      expect(result).toContain('v.union');
      expect(result).not.toContain('v.any()');
    });
  });
});

describe('serializeValidatorMap', () => {
  it('serializes a map of validators', () => {
    const validators = {
      name: v.string(),
      age: v.float64(),
      active: v.boolean(),
    };

    const result = serializeValidatorMap(validators);
    expect(result).toContain('name: v.string()');
    expect(result).toContain('age: v.float64()');
    expect(result).toContain('active: v.boolean()');
  });

  it('adds as const when specified', () => {
    const validators = {
      name: v.string(),
    };

    const result = serializeValidatorMap(validators, { asConst: true });
    expect(result).toContain('as const');
  });

  it('handles empty validator maps', () => {
    const validators = {};
    const result = serializeValidatorMap(validators);
    expect(result).toBe('{}');
  });
});
