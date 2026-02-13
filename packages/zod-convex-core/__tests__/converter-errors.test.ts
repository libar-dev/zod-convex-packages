/**
 * Converter Error Path Tests
 *
 * Tests that each converter throws when called with the wrong schema type.
 * These defensive guards prevent silent incorrect behavior.
 */

import { describe, it, expect } from 'vitest';
import { v } from 'convex/values';
import { z } from 'zod';
import type { ConversionContext } from '../src/converters/registry.js';
import { arrayConverter, objectConverter, recordConverter } from '../src/converters/collections.js';
import { tupleConverter, lazyConverter, nullableConverter } from '../src/converters/advanced.js';
import { literalConverter } from '../src/converters/literals.js';

function createContext(): ConversionContext {
  return {
    depth: 0,
    convert: () => v.any(),
  };
}

describe('Converter Error Paths', () => {
  it('arrayConverter throws for non-ZodArray schema', () => {
    expect(() => arrayConverter(z.string(), createContext())).toThrow();
  });

  it('objectConverter throws for non-ZodObject schema', () => {
    expect(() => objectConverter(z.string(), createContext())).toThrow(/non-ZodObject/);
  });

  it('recordConverter throws for non-ZodRecord schema', () => {
    expect(() => recordConverter(z.string(), createContext())).toThrow(/Expected ZodRecord|recordConverter/);
  });

  it('tupleConverter throws for non-ZodTuple schema', () => {
    expect(() => tupleConverter(z.string(), createContext())).toThrow();
  });

  it('lazyConverter throws for non-ZodLazy schema', () => {
    expect(() => lazyConverter(z.string(), createContext())).toThrow();
  });

  it('nullableConverter throws for non-ZodNullable schema', () => {
    expect(() => nullableConverter(z.string(), createContext())).toThrow();
  });

  it('literalConverter throws for non-ZodLiteral schema', () => {
    expect(() => literalConverter(z.string(), createContext())).toThrow();
  });
});
