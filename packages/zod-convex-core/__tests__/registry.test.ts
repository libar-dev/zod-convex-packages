/**
 * @libar-dev/zod-convex-bridge - Registry Tests
 *
 * Tests for codec registry system including custom codec registration and caching
 */

import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { findBaseCodec, registerBaseCodec } from '../src/codecRegistry';

describe('Codec Registry', () => {
  describe('registerBaseCodec', () => {
    it('registers custom codec', () => {
      const customSchema = z.custom<URL>();

      registerBaseCodec({
        check: schema => schema === customSchema,
        toValidator: () => v.string(),
        fromConvex: value => new URL(value),
        toConvex: value => value.toString(),
      });

      const codec = findBaseCodec(customSchema);
      expect(codec).toBeDefined();
      expect(codec?.toValidator(customSchema)).toEqual(v.string());
    });
  });

  describe('findBaseCodec', () => {
    it('finds Date codec', () => {
      const dateSchema = z.date();
      const codec = findBaseCodec(dateSchema);
      expect(codec).toBeDefined();
      expect(codec?.toValidator(dateSchema)).toEqual(v.float64());
    });

    it('caches lookup results', () => {
      const dateSchema = z.date();

      // First lookup
      const codec1 = findBaseCodec(dateSchema);

      // Second lookup (should be cached)
      const codec2 = findBaseCodec(dateSchema);

      expect(codec1).toBe(codec2);
    });

    it('returns undefined for unknown schemas', () => {
      const unknownSchema = z.custom<Symbol>();
      const codec = findBaseCodec(unknownSchema);
      expect(codec).toBeUndefined();
    });
  });
});
