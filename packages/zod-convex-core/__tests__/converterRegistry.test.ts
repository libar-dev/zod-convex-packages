/**
 * Converter Registry Tests
 *
 * Validates the converter registry infrastructure for Phase 2 of the
 * zod-convex-core improvements.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { v } from 'convex/values';
import { z } from 'zod';
import {
  registerZodConverter,
  getConverter,
  hasConverter,
  clearConverters,
  type ConversionContext,
  type ZodConverter,
} from '../src/converters/registry.js';
import {
  stringConverter,
  numberConverter,
  bigintConverter,
  booleanConverter,
  dateConverter,
  nullConverter,
  nanConverter,
} from '../src/converters/primitives.js';

describe('Converter Registry', () => {
  beforeEach(() => {
    clearConverters();
  });

  describe('Registry Functions', () => {
    it('should register and retrieve converters', () => {
      registerZodConverter('string', stringConverter);

      const converter = getConverter('string');
      expect(converter).toBeDefined();
      expect(converter).toBe(stringConverter);
    });

    it('should return undefined for unregistered types', () => {
      const converter = getConverter('nonexistent');
      expect(converter).toBeUndefined();
    });

    it('should check converter existence', () => {
      expect(hasConverter('string')).toBe(false);

      registerZodConverter('string', stringConverter);

      expect(hasConverter('string')).toBe(true);
    });

    it('should clear all converters', () => {
      registerZodConverter('string', stringConverter);
      registerZodConverter('number', numberConverter);

      expect(hasConverter('string')).toBe(true);
      expect(hasConverter('number')).toBe(true);

      clearConverters();

      expect(hasConverter('string')).toBe(false);
      expect(hasConverter('number')).toBe(false);
    });

    it('should allow overwriting converters', () => {
      const customConverter: ZodConverter = () => v.string();

      registerZodConverter('string', stringConverter);
      registerZodConverter('string', customConverter);

      const converter = getConverter('string');
      expect(converter).toBe(customConverter);
    });
  });

  describe('Primitive Converters', () => {
    it('should convert string types', () => {
      const schema = z.string();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = stringConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('string');
    });

    it('should convert number types', () => {
      const schema = z.number();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = numberConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('float64');
    });

    it('should convert bigint types', () => {
      const schema = z.bigint();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = bigintConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('int64');
    });

    it('should convert boolean types', () => {
      const schema = z.boolean();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = booleanConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('boolean');
    });

    it('should convert date types to float64', () => {
      const schema = z.date();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = dateConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('float64');
    });

    it('should convert null types', () => {
      const schema = z.null();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = nullConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('null');
    });

    it('should convert nan types to float64', () => {
      const schema = z.nan();
      const context: ConversionContext = {
        depth: 0,
        convert: () => v.any(),
      };

      const validator = nanConverter(schema, context);
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('float64');
    });
  });

  describe('Integration', () => {
    it('should register all primitive converters and retrieve them', () => {
      registerZodConverter('string', stringConverter);
      registerZodConverter('number', numberConverter);
      registerZodConverter('bigint', bigintConverter);
      registerZodConverter('boolean', booleanConverter);
      registerZodConverter('date', dateConverter);
      registerZodConverter('null', nullConverter);
      registerZodConverter('nan', nanConverter);

      expect(hasConverter('string')).toBe(true);
      expect(hasConverter('number')).toBe(true);
      expect(hasConverter('bigint')).toBe(true);
      expect(hasConverter('boolean')).toBe(true);
      expect(hasConverter('date')).toBe(true);
      expect(hasConverter('null')).toBe(true);
      expect(hasConverter('nan')).toBe(true);
    });

    it('should use converters with context for conversion', () => {
      const context: ConversionContext = {
        depth: 0,
        location: 'test',
        convert: () => v.any(),
      };

      registerZodConverter('string', stringConverter);
      const converter = getConverter('string')!;

      const validator = converter(z.string(), context);
      expect(validator.kind).toBe('string');
    });
  });
});
