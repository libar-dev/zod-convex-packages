/**
 * Tests for zodInternals - Zod Internal API Isolation Layer
 *
 * These tests verify that all internal API access functions work correctly
 * across different Zod schema types and handle edge cases gracefully.
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodInternals } from '../src/utils/zodInternals';

describe('zodInternals', () => {
  describe('getTypeName', () => {
    it('gets type name for basic primitive types', () => {
      expect(zodInternals.getTypeName(z.string())).toBe('string');
      expect(zodInternals.getTypeName(z.number())).toBe('number');
      expect(zodInternals.getTypeName(z.boolean())).toBe('boolean');
      expect(zodInternals.getTypeName(z.bigint())).toBe('bigint');
      expect(zodInternals.getTypeName(z.date())).toBe('date');
      expect(zodInternals.getTypeName(z.null())).toBe('null');
      expect(zodInternals.getTypeName(z.undefined())).toBe('undefined');
    });

    it('gets type name for complex types', () => {
      expect(zodInternals.getTypeName(z.array(z.string()))).toBe('array');
      expect(zodInternals.getTypeName(z.object({}))).toBe('object');
      expect(zodInternals.getTypeName(z.union([z.string(), z.number()]))).toBe(
        'union'
      );
      expect(zodInternals.getTypeName(z.enum(['a', 'b']))).toBe('enum');
      expect(zodInternals.getTypeName(z.literal('test'))).toBe('literal');
      expect(zodInternals.getTypeName(z.record(z.string()))).toBe('record');
      expect(zodInternals.getTypeName(z.tuple([z.string()]))).toBe('tuple');
      expect(zodInternals.getTypeName(z.lazy(() => z.string()))).toBe('lazy');
    });

    it('gets type name for wrapper types', () => {
      expect(zodInternals.getTypeName(z.string().optional())).toBe('optional');
      expect(zodInternals.getTypeName(z.string().nullable())).toBe('nullable');
      expect(zodInternals.getTypeName(z.string().default('test'))).toBe(
        'default'
      );
    });
  });

  describe('getArrayElement', () => {
    it('gets array element type for string array', () => {
      const schema = z.array(z.string());
      const element = zodInternals.getArrayElement(schema);
      expect(element).toBeInstanceOf(z.ZodString);
    });

    it('gets array element type for number array', () => {
      const schema = z.array(z.number());
      const element = zodInternals.getArrayElement(schema);
      expect(element).toBeInstanceOf(z.ZodNumber);
    });

    it('gets array element type for complex array', () => {
      const schema = z.array(z.object({ name: z.string() }));
      const element = zodInternals.getArrayElement(schema);
      expect(element).toBeInstanceOf(z.ZodObject);
    });
  });

  describe('getUnionOptions', () => {
    it('gets union options for simple union', () => {
      const schema = z.union([z.string(), z.number()]);
      const options = zodInternals.getUnionOptions(schema);
      expect(options).toHaveLength(2);
      expect(options![0]).toBeInstanceOf(z.ZodString);
      expect(options![1]).toBeInstanceOf(z.ZodNumber);
    });

    it('gets union options for multi-option union', () => {
      const schema = z.union([z.string(), z.number(), z.boolean()]);
      const options = zodInternals.getUnionOptions(schema);
      expect(options).toHaveLength(3);
      expect(options![0]).toBeInstanceOf(z.ZodString);
      expect(options![1]).toBeInstanceOf(z.ZodNumber);
      expect(options![2]).toBeInstanceOf(z.ZodBoolean);
    });
  });

  describe('getEnumValues', () => {
    it('gets enum values for string enum', () => {
      const schema = z.enum(['a', 'b', 'c']);
      const values = zodInternals.getEnumValues(schema);
      expect(values).toEqual(['a', 'b', 'c']);
    });

    it('gets enum values for two-value enum', () => {
      const schema = z.enum(['success', 'error']);
      const values = zodInternals.getEnumValues(schema);
      expect(values).toEqual(['success', 'error']);
    });
  });

  describe('getLiteralValue', () => {
    it('gets literal value for string literal', () => {
      const schema = z.literal('test');
      const value = zodInternals.getLiteralValue(schema);
      expect(value).toBe('test');
    });

    it('gets literal value for number literal', () => {
      const schema = z.literal(42);
      const value = zodInternals.getLiteralValue(schema);
      expect(value).toBe(42);
    });

    it('gets literal value for boolean literal', () => {
      const schema = z.literal(true);
      const value = zodInternals.getLiteralValue(schema);
      expect(value).toBe(true);
    });

    it('gets literal value for null literal', () => {
      const schema = z.literal(null);
      const value = zodInternals.getLiteralValue(schema);
      expect(value).toBe(null);
    });
  });

  describe('getRecordValueType', () => {
    it('gets value type for dual-arg record', () => {
      const schema = z.record(z.string(), z.number());
      const valueType = zodInternals.getRecordValueType(schema);
      expect(valueType).toBeInstanceOf(z.ZodNumber);
    });

    it('gets value type for single-arg record', () => {
      const schema = z.record(z.number());
      const valueType = zodInternals.getRecordValueType(schema);
      // In single-arg form, z.record(z.number()) means { [key: string]: number }
      // Verify the implementation correctly extracts ZodNumber from Zod v4's keyType slot
      expect(valueType).toBeInstanceOf(z.ZodNumber);
    });

    it('gets value type for record with object values', () => {
      const schema = z.record(z.string(), z.object({ name: z.string() }));
      const valueType = zodInternals.getRecordValueType(schema);
      expect(valueType).toBeInstanceOf(z.ZodObject);
    });
  });

  describe('getTupleItems', () => {
    it('gets tuple items for simple tuple', () => {
      const schema = z.tuple([z.string(), z.number()]);
      const items = zodInternals.getTupleItems(schema);
      expect(items).toHaveLength(2);
      expect(items![0]).toBeInstanceOf(z.ZodString);
      expect(items![1]).toBeInstanceOf(z.ZodNumber);
    });

    it('gets tuple items for complex tuple', () => {
      const schema = z.tuple([
        z.string(),
        z.number(),
        z.boolean(),
        z.object({ id: z.string() }),
      ]);
      const items = zodInternals.getTupleItems(schema);
      expect(items).toHaveLength(4);
      expect(items![0]).toBeInstanceOf(z.ZodString);
      expect(items![1]).toBeInstanceOf(z.ZodNumber);
      expect(items![2]).toBeInstanceOf(z.ZodBoolean);
      expect(items![3]).toBeInstanceOf(z.ZodObject);
    });
  });

  describe('getLazyGetter', () => {
    it('gets lazy getter function', () => {
      const schema = z.lazy(() => z.string());
      const getter = zodInternals.getLazyGetter(schema);
      expect(getter).toBeInstanceOf(Function);
    });

    it('resolves lazy schema through getter', () => {
      const schema = z.lazy(() => z.number());
      const getter = zodInternals.getLazyGetter(schema);
      expect(getter).toBeInstanceOf(Function);

      // Verify the getter returns a schema
      const resolved = getter!();
      expect(resolved).toBeInstanceOf(z.ZodNumber);
    });

    it('gets lazy getter for recursive schema', () => {
      type Node = { value: number; children?: Node[] };
      const nodeSchema: z.ZodType<Node> = z.lazy(() =>
        z.object({
          value: z.number(),
          children: z.array(nodeSchema).optional(),
        })
      );

      const getter = zodInternals.getLazyGetter(nodeSchema);
      expect(getter).toBeInstanceOf(Function);

      // Verify the getter resolves to the correct object schema with expected shape
      const resolved = getter!();
      expect(resolved).toBeInstanceOf(z.ZodObject);

      // Verify the recursive structure is accessible (has children property)
      const shape = (resolved as z.ZodObject<any>).shape;
      expect(shape.value).toBeInstanceOf(z.ZodNumber);
      expect(shape.children).toBeDefined(); // Optional array with recursive reference
    });
  });

  describe('getDiscriminatedUnionInfo', () => {
    it('gets discriminated union info', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({ type: z.literal('a'), value: z.string() }),
        z.object({ type: z.literal('b'), value: z.number() }),
      ]);

      const info = zodInternals.getDiscriminatedUnionInfo(schema);
      expect(info.discriminatorKey).toBe('type');
      expect(info.options).toHaveLength(2);
      expect(info.options![0]).toBeInstanceOf(z.ZodObject);
      expect(info.options![1]).toBeInstanceOf(z.ZodObject);
    });

    it('gets discriminated union info with multiple options', () => {
      const schema = z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('circle'), radius: z.number() }),
        z.object({ kind: z.literal('square'), size: z.number() }),
        z.object({
          kind: z.literal('triangle'),
          base: z.number(),
          height: z.number(),
        }),
      ]);

      const info = zodInternals.getDiscriminatedUnionInfo(schema);
      expect(info.discriminatorKey).toBe('kind');
      expect(info.options).toHaveLength(3);
    });
  });

  describe('edge cases', () => {
    it('handles empty tuple', () => {
      const schema = z.tuple([]);
      const items = zodInternals.getTupleItems(schema);
      // Empty tuple returns undefined (documented behavior: checks items.length > 0)
      expect(items).toBeUndefined();
    });

    it('handles wrapper combinations', () => {
      const schema = z.string().optional().nullable().default('test');
      const typeName = zodInternals.getTypeName(schema);
      // getTypeName returns the outermost wrapper type (lowercase)
      expect(typeName).toBe('default');
    });

    it('handles deeply nested wrappers', () => {
      const schema = z.string().optional().nullable().default(null);
      const typeName = zodInternals.getTypeName(schema);
      // Even with multiple wrapper layers, getTypeName returns the outermost
      expect(typeName).toBe('default');

      // Verify unwrapping is accessible for deeper inspection
      const unwrapped = (schema as z.ZodDefault<any>)._zod.def.innerType;
      expect(zodInternals.getTypeName(unwrapped)).toBe('nullable');
    });
  });
});
