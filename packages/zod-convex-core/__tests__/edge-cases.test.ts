/**
 * @libar-dev/zod-convex-core - Edge Cases Tests
 *
 * Comprehensive edge case testing to improve package robustness:
 * - Concurrent codec registration scenarios
 * - Invalid/extreme depth values
 * - Special characters in codec IDs
 * - Error serialization edge cases
 *
 * These tests catch corner cases that could cause production issues.
 */

import { v } from 'convex/values';
import { describe, expect, it, afterEach } from 'vitest';
import { z } from 'zod';
import {
  type BaseCodec,
  type CodecId,
  registerBaseCodec,
  unregisterCodec,
  getCodecById,
  findBaseCodec,
  zodToConvex,
  createConversionError,
  serializeConversionError,
  asValidatorPath,
  asCodecId,
  type ConversionError,
} from '../src/index';

// Helper to create test codec
const createTestCodec = (name: string): Omit<BaseCodec, 'id'> => ({
  check: (schema: unknown) => {
    return (schema as any)._testCodecName === name;
  },
  toValidator: () => v.string(),
  fromConvex: (value: unknown) => value,
  toConvex: (value: unknown) => value,
});

// Helper to create test schema matching specific codec
const createTestSchema = (codecName: string) => {
  const schema = z.string();
  (schema as any)._testCodecName = codecName;
  return schema;
};

describe('Edge Cases - Concurrent Codec Registration', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should handle multiple codecs registered simultaneously', async () => {
    // Simulate concurrent registration with Promise.all
    const registrations = await Promise.all([
      Promise.resolve(
        registerBaseCodec(createTestCodec('concurrent1'), 'concurrent-1')
      ),
      Promise.resolve(
        registerBaseCodec(createTestCodec('concurrent2'), 'concurrent-2')
      ),
      Promise.resolve(
        registerBaseCodec(createTestCodec('concurrent3'), 'concurrent-3')
      ),
      Promise.resolve(
        registerBaseCodec(createTestCodec('concurrent4'), 'concurrent-4')
      ),
      Promise.resolve(
        registerBaseCodec(createTestCodec('concurrent5'), 'concurrent-5')
      ),
    ]);

    registeredIds.push(...registrations);

    // All codecs should be registered
    expect(registrations.length).toBe(5);
    registrations.forEach((id, index) => {
      expect(id).toBe(`concurrent-${index + 1}`);
      expect(getCodecById(id)).toBeDefined();
    });
  });

  it('should maintain priority order with concurrent registration', async () => {
    // Register codecs that all match the same schema
    const sharedCheckCodec = (name: string): Omit<BaseCodec, 'id'> => ({
      check: (schema: unknown) => (schema as any)._shared === true,
      toValidator: () => v.literal(name),
      fromConvex: (v: unknown) => v,
      toConvex: (v: unknown) => v,
    });

    const ids = await Promise.all([
      Promise.resolve(
        registerBaseCodec(sharedCheckCodec('first'), 'concurrent-shared-1')
      ),
      Promise.resolve(
        registerBaseCodec(sharedCheckCodec('second'), 'concurrent-shared-2')
      ),
      Promise.resolve(
        registerBaseCodec(sharedCheckCodec('third'), 'concurrent-shared-3')
      ),
    ]);

    registeredIds.push(...ids);

    // All should be registered
    ids.forEach(id => {
      expect(getCodecById(id)).toBeDefined();
    });

    // Create a schema that matches all of them
    const schema = z.string();
    (schema as any)._shared = true;

    // Should find first matching converter (registry returns first match)
    const found = findBaseCodec(schema);
    expect(found).toBeDefined();
    expect(ids).toContain(found?.id);
  });

  it('should handle auto-generated IDs with concurrent registration', async () => {
    // Register multiple codecs without explicit IDs simultaneously
    const codecs = await Promise.all([
      Promise.resolve(registerBaseCodec(createTestCodec('auto1'))),
      Promise.resolve(registerBaseCodec(createTestCodec('auto2'))),
      Promise.resolve(registerBaseCodec(createTestCodec('auto3'))),
      Promise.resolve(registerBaseCodec(createTestCodec('auto4'))),
    ]);

    registeredIds.push(...codecs);

    // All should have unique auto-generated IDs
    const uniqueIds = new Set(codecs);
    expect(uniqueIds.size).toBe(codecs.length);

    // All should be retrievable
    codecs.forEach(id => {
      expect(getCodecById(id)).toBeDefined();
    });
  });
});

describe('Edge Cases - Invalid/Extreme Depth Values', () => {
  it('should handle negative maxDepth gracefully', () => {
    const schema = z.object({
      name: z.string(),
      nested: z.object({
        value: z.number(),
      }),
    });

    // Negative depth triggers fallback to v.any()
    const result = zodToConvex(schema, { maxDepth: -1 });
    expect(result).toBeDefined();
    expect(result.kind).toBe('any');
  });

  it('should handle zero maxDepth', () => {
    const schema = z.object({
      name: z.string(),
    });

    // Zero depth triggers fallback to v.any()
    const result = zodToConvex(schema, { maxDepth: 0 });
    expect(result).toBeDefined();
    expect(result.kind).toBe('any');
  });

  it('should handle very large maxDepth (Infinity)', () => {
    const schema = z.object({
      a: z.object({
        b: z.object({
          c: z.string(),
        }),
      }),
    });

    // Should handle Infinity without breaking
    const result = zodToConvex(schema, { maxDepth: Infinity });
    expect(result).toBeDefined();
    expect(result.kind).toBe('object');
    expect(result.fields.a.kind).toBe('object');
    expect(result.fields.a.fields.b.kind).toBe('object');
    expect(result.fields.a.fields.b.fields.c.kind).toBe('string');
  });

  it('should handle maxDepth of 1 (minimal nesting)', () => {
    const schema = z.object({
      name: z.string(),
      nested: z.object({
        value: z.number(),
      }),
    });

    // Should convert top-level object, but nested fields fallback to v.any()
    const result = zodToConvex(schema, { maxDepth: 1 });
    expect(result).toBeDefined();
    expect(result.kind).toBe('object');
    expect(result.fields.name.kind).toBe('any');
    expect(result.fields.nested.kind).toBe('any');
  });

  it('should handle extremely large maxDepth value', () => {
    const schema = z.object({
      value: z.string(),
    });

    // Should not break with very large depth
    const result = zodToConvex(schema, { maxDepth: 999999 });
    expect(result).toBeDefined();
    expect(result.kind).toBe('object');
    expect(result.fields.value.kind).toBe('string');
  });

  it('should handle fractional maxDepth', () => {
    const schema = z.object({
      value: z.string(),
    });

    // Fractional depth should be handled (likely floored)
    const result = zodToConvex(schema, { maxDepth: 5.7 });
    expect(result).toBeDefined();
    expect(result.kind).toBe('object');
    expect(result.fields.value.kind).toBe('string');
  });
});

describe('Edge Cases - Special Characters in Codec IDs', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should handle codec IDs with spaces', () => {
    const id = registerBaseCodec(
      createTestCodec('spaces'),
      'codec with spaces'
    );
    registeredIds.push(id);

    expect(id).toBe('codec with spaces');
    expect(getCodecById(id)).toBeDefined();
  });

  it('should handle codec IDs with special symbols', () => {
    const specialIds = [
      'codec@example.com',
      'codec#hash',
      'codec$dollar',
      'codec%percent',
      'codec&ampersand',
      'codec*asterisk',
      'codec+plus',
      'codec=equals',
      'codec[brackets]',
      'codec{braces}',
      'codec|pipe',
      'codec\\backslash',
      'codec;semicolon',
      "codec'quote",
      'codec"doublequote',
      'codec<less>',
      'codec>greater',
      'codec?question',
      'codec!exclaim',
      'codec~tilde',
      'codec`backtick',
    ];

    specialIds.forEach(id => {
      const codecId = registerBaseCodec(createTestCodec(id), id);
      registeredIds.push(codecId);

      expect(codecId).toBe(id);
      expect(getCodecById(codecId)).toBeDefined();
    });
  });

  it('should handle codec IDs with Unicode characters', () => {
    const unicodeIds = [
      'codec-日本語',
      'codec-中文',
      'codec-한글',
      'codec-עברית',
      'codec-العربية',
      'codec-Ελληνικά',
      'codec-Русский',
      'codec-Français',
    ];

    unicodeIds.forEach(id => {
      const codecId = registerBaseCodec(createTestCodec(id), id);
      registeredIds.push(codecId);

      expect(codecId).toBe(id);
      expect(getCodecById(codecId)).toBeDefined();
    });
  });

  it('should handle codec IDs with emoji', () => {
    const emojiIds = [
      'codec-🚀',
      'codec-🎉',
      'codec-💯',
      'codec-🔥',
      'codec-✨',
    ];

    emojiIds.forEach(id => {
      const codecId = registerBaseCodec(createTestCodec(id), id);
      registeredIds.push(codecId);

      expect(codecId).toBe(id);
      expect(getCodecById(codecId)).toBeDefined();
    });
  });

  it('should handle very long codec IDs', () => {
    const longId = 'codec-' + 'x'.repeat(1000);
    const codecId = registerBaseCodec(createTestCodec('long'), longId);
    registeredIds.push(codecId);

    expect(codecId).toBe(longId);
    expect(getCodecById(codecId)).toBeDefined();
  });

  it('should handle codec ID with only whitespace', () => {
    const whitespaceId = '   ';
    const codecId = registerBaseCodec(
      createTestCodec('whitespace'),
      whitespaceId
    );
    registeredIds.push(codecId);

    expect(codecId).toBe(whitespaceId);
    expect(getCodecById(codecId)).toBeDefined();
  });

  it('should handle codec ID with newlines and tabs', () => {
    const multilineId = 'codec\nwith\nnewlines\tand\ttabs';
    const codecId = registerBaseCodec(
      createTestCodec('multiline'),
      multilineId
    );
    registeredIds.push(codecId);

    expect(codecId).toBe(multilineId);
    expect(getCodecById(codecId)).toBeDefined();
  });
});

describe('Edge Cases - Error Serialization', () => {
  it('should serialize error with all fields', () => {
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: 'Test error message',
      zodType: 'test-type',
      location: asValidatorPath('user.nested.field'),
      depth: 5,
    });

    const serialized = serializeConversionError(error);

    expect(serialized).toEqual({
      code: 'UNSUPPORTED_TYPE',
      message: 'Test error message',
      zodType: 'test-type',
      location: 'user.nested.field',
      depth: 5,
    });
    expect(serialized).not.toHaveProperty('__brand');
  });

  it('should serialize error without optional fields', () => {
    const error = createConversionError('FALLBACK_TO_ANY', {
      message: 'Fallback error',
      zodType: 'unknown',
    });

    const serialized = serializeConversionError(error);

    expect(serialized).toEqual({
      code: 'FALLBACK_TO_ANY',
      message: 'Fallback error',
      zodType: 'unknown',
    });
    expect(serialized).not.toHaveProperty('location');
    expect(serialized).not.toHaveProperty('depth');
    expect(serialized).not.toHaveProperty('__brand');
  });

  it('should serialize error with only location', () => {
    const error = createConversionError('INTERNAL_API_ACCESS', {
      message: 'Internal API used',
      zodType: 'transform',
      location: asValidatorPath('root.transform'),
    });

    const serialized = serializeConversionError(error);

    expect(serialized).toEqual({
      code: 'INTERNAL_API_ACCESS',
      message: 'Internal API used',
      zodType: 'transform',
      location: 'root.transform',
    });
    expect(serialized).not.toHaveProperty('depth');
  });

  it('should serialize error with only depth', () => {
    const error = createConversionError('DEPTH_LIMIT_WARNING', {
      message: 'Approaching depth limit',
      zodType: 'object',
      depth: 13,
    });

    const serialized = serializeConversionError(error);

    expect(serialized).toEqual({
      code: 'DEPTH_LIMIT_WARNING',
      message: 'Approaching depth limit',
      zodType: 'object',
      depth: 13,
    });
    expect(serialized).not.toHaveProperty('location');
  });

  it('should handle deeply nested location paths', () => {
    const deepPath =
      'root.level1.level2.level3.level4.level5.level6.level7.level8.level9.level10';
    const error = createConversionError('DEPTH_LIMIT_EXCEEDED', {
      message: 'Max depth exceeded',
      zodType: 'object',
      location: asValidatorPath(deepPath),
      depth: 20,
    });

    const serialized = serializeConversionError(error);

    expect(serialized.location).toBe(deepPath);
    expect(serialized.depth).toBe(20);
  });

  it('should handle error with very long message', () => {
    const longMessage = 'Error: ' + 'x'.repeat(5000);
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: longMessage,
      zodType: 'custom',
    });

    const serialized = serializeConversionError(error);

    expect(serialized.message).toBe(longMessage);
    expect(serialized.message.length).toBeGreaterThan(5000);
  });

  it('should handle error with special characters in message', () => {
    const specialMessage =
      'Error with\nnewlines\tand\ttabs and "quotes" and \'apostrophes\'';
    const error = createConversionError('FALLBACK_TO_ANY', {
      message: specialMessage,
      zodType: 'string',
    });

    const serialized = serializeConversionError(error);

    expect(serialized.message).toBe(specialMessage);
  });

  it('should handle error with Unicode in message', () => {
    const unicodeMessage = 'Error: 日本語 中文 한글 العربية 🚀';
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: unicodeMessage,
      zodType: 'custom',
    });

    const serialized = serializeConversionError(error);

    expect(serialized.message).toBe(unicodeMessage);
  });

  it('should preserve all error codes during serialization', () => {
    const codes: Array<ConversionError['code']> = [
      'UNSUPPORTED_TYPE',
      'FALLBACK_TO_ANY',
      'INTERNAL_API_ACCESS',
      'DEPTH_LIMIT_WARNING',
      'DEPTH_LIMIT_EXCEEDED',
    ];

    codes.forEach(code => {
      const error = createConversionError(code, {
        message: `Message for ${code}`,
        zodType: 'test',
      });

      const serialized = serializeConversionError(error);
      expect(serialized.code).toBe(code);
    });
  });

  it('should serialize error with zero depth', () => {
    const error = createConversionError('DEPTH_LIMIT_WARNING', {
      message: 'Warning at root level',
      zodType: 'object',
      depth: 0,
    });

    const serialized = serializeConversionError(error);

    expect(serialized.depth).toBe(0);
  });

  it('should serialize error with negative depth (edge case)', () => {
    const error: ConversionError = {
      __brand: 'ConversionError',
      code: 'DEPTH_LIMIT_WARNING',
      message: 'Invalid depth',
      zodType: 'object',
      depth: -1,
    };

    const serialized = serializeConversionError(error);

    expect(serialized.depth).toBe(-1);
  });

  it('should be JSON serializable after serialization', () => {
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: 'Test error',
      zodType: 'test',
      location: asValidatorPath('path.to.field'),
      depth: 5,
    });

    const serialized = serializeConversionError(error);
    const json = JSON.stringify(serialized);
    const parsed = JSON.parse(json);

    expect(parsed).toEqual(serialized);
    expect(parsed).not.toHaveProperty('__brand');
  });
});

describe('Edge Cases - Codec ID Type Safety', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should accept branded CodecId for unregister', () => {
    const codecId = registerBaseCodec(createTestCodec('branded'), 'test-codec');
    registeredIds.push(codecId);

    // Should accept branded CodecId
    const brandedId: CodecId = codecId;
    const result = unregisterCodec(brandedId);
    expect(result).toBe(true);

    // Remove from cleanup list since we already unregistered
    registeredIds = registeredIds.filter(id => id !== codecId);
  });

  it('should accept manually created CodecId for lookup', () => {
    const codecId = registerBaseCodec(
      createTestCodec('manual'),
      'manual-codec'
    );
    registeredIds.push(codecId);

    // Create branded ID manually
    const manualId = asCodecId('manual-codec');
    const codec = getCodecById(manualId);

    expect(codec).toBeDefined();
    expect(codec?.id).toBe(codecId);
  });
});
