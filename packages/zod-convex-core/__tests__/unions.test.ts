/**
 * @libar-dev/zod-convex-bridge - Union Type Tests
 *
 * Tests for union type conversion including basic, discriminated, and nested unions
 */

import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/mapping';

describe('Union Types', () => {
  describe('basic unions', () => {
    it('converts simple unions', () => {
      const schema = z.union([z.string(), z.number()]);
      const validator = zodToConvex(schema);
      expect(validator).toEqual(v.union(v.string(), v.float64()));
    });

    it('converts three-way unions', () => {
      const schema = z.union([z.string(), z.number(), z.boolean()]);
      const validator = zodToConvex(schema);
      expect(validator).toEqual(v.union(v.string(), v.float64(), v.boolean()));
    });
  });

  describe('discriminated unions', () => {
    it('converts discriminated unions', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({ type: z.literal('text'), content: z.string() }),
        z.object({ type: z.literal('number'), value: z.number() }),
      ]);

      const validator = zodToConvex(schema);
      // Should produce union of two object validators
      expect(validator.kind).toBe('union');
    });
  });

  describe('nested unions', () => {
    it('handles unions inside objects', () => {
      const schema = z.object({
        data: z.union([z.string(), z.number()]),
      });

      const validator = zodToConvex(schema);
      expect(validator.kind).toBe('object');
      expect(validator.fields.data.kind).toBe('union');
    });

    it('handles unions inside arrays', () => {
      const schema = z.array(z.union([z.string(), z.number()]));
      const validator = zodToConvex(schema);
      expect(validator.kind).toBe('array');
      expect(validator.element.kind).toBe('union');
    });
  });
});
