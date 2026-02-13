/**
 * @libar-dev/zod-convex-core - unwrapZodSchema Tests
 *
 * Tests for the Zod schema unwrapping utility
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { unwrapZodSchema } from '../src/utils/unwrapZodSchema';

describe('unwrapZodSchema', () => {
  it('unwraps basic optional', () => {
    const schema = z.string().optional();
    const result = unwrapZodSchema(schema);

    expect(result.isOptional).toBe(true);
    expect(result.hasDefault).toBe(false);
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBeInstanceOf(z.ZodString);
  });

  it('unwraps basic default', () => {
    const schema = z.string().default('hello');
    const result = unwrapZodSchema(schema);

    expect(result.isOptional).toBe(false);
    expect(result.hasDefault).toBe(true);
    // defaultValue is undefined to avoid executing Zod's getter (unused metadata)
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBeInstanceOf(z.ZodString);
  });

  it('unwraps optional().default() composition', () => {
    const schema = z.string().optional().default('default-value');
    const result = unwrapZodSchema(schema);

    expect(result.isOptional).toBe(true);
    expect(result.hasDefault).toBe(true);
    // defaultValue is undefined to avoid executing Zod's getter (unused metadata)
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBeInstanceOf(z.ZodString);
  });

  it('unwraps nested optional from partial()', () => {
    // When you call .partial() on an object with optional fields,
    // Zod can create nested optional wrappers
    const innerSchema = z.string().optional();
    const partialSchema = z
      .object({
        field: innerSchema,
      })
      .partial();

    // Extract the field schema which may be doubly wrapped
    const fieldSchema = partialSchema.shape.field;
    const result = unwrapZodSchema(fieldSchema);

    expect(result.isOptional).toBe(true);
    expect(result.unwrapped).toBeInstanceOf(z.ZodString);
  });

  it('unwraps deeply nested optionals without infinite loop', () => {
    // Create a schema with many nested optionals
    let schema: z.ZodTypeAny = z.string();
    for (let i = 0; i < 10; i++) {
      schema = schema.optional();
    }

    const result = unwrapZodSchema(schema);

    // Should unwrap all nested optionals and reach the base schema
    expect(result.isOptional).toBe(true);
    expect(result.unwrapped).toBeInstanceOf(z.ZodString);
    // Verify natural termination - loop breaks when no more wrappers are found
    // The key is that it doesn't infinite loop and fully unwraps
  });

  it('handles number schema with default', () => {
    const schema = z.number().default(42);
    const result = unwrapZodSchema(schema);

    expect(result.hasDefault).toBe(true);
    // defaultValue is undefined to avoid executing Zod's getter (unused metadata)
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBeInstanceOf(z.ZodNumber);
  });

  it('returns plain schema unchanged', () => {
    const schema = z.string();
    const result = unwrapZodSchema(schema);

    expect(result.isOptional).toBe(false);
    expect(result.hasDefault).toBe(false);
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBe(schema);
  });

  it('handles boolean default value', () => {
    const schema = z.boolean().default(false);
    const result = unwrapZodSchema(schema);

    expect(result.hasDefault).toBe(true);
    // defaultValue is undefined to avoid executing Zod's getter (unused metadata)
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBeInstanceOf(z.ZodBoolean);
  });

  it('detects default without executing function', () => {
    let callCount = 0;
    const defaultFn = () => {
      callCount++;
      return 'generated-value';
    };
    const schema = z.string().default(defaultFn);
    const result = unwrapZodSchema(schema);

    expect(result.hasDefault).toBe(true);
    // CRITICAL: defaultValue should be undefined to avoid executing the function
    // Accessing Zod's _def.defaultValue getter would execute user callbacks
    expect(result.defaultValue).toBeUndefined();
    // Verify the function was NOT executed during unwrapping
    expect(callCount).toBe(0);
    expect(result.unwrapped).toBeInstanceOf(z.ZodString);
  });

  it('preserves lazy evaluation semantics for time-based defaults', () => {
    let callCount = 0;
    const timeFn = () => {
      callCount++;
      return Date.now();
    };
    const schema = z.number().default(timeFn);
    const result = unwrapZodSchema(schema);

    expect(result.hasDefault).toBe(true);
    // Should NOT have executed the function during unwrapping
    expect(callCount).toBe(0);
    // defaultValue is undefined to preserve lazy evaluation
    expect(result.defaultValue).toBeUndefined();
    expect(result.unwrapped).toBeInstanceOf(z.ZodNumber);
  });
});
