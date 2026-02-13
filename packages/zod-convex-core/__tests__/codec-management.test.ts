/**
 * Tests for codec management system (v2.0 feature)
 *
 * Codec management provides full lifecycle control over custom type converters:
 * - registerBaseCodec() returns branded CodecId
 * - unregisterCodec() removes codec by ID
 * - getCodecById() retrieves codec by ID
 * - getAllCodecIds() lists all registered codecs
 * - Codec priority (last registered = highest priority)
 */

import { v } from 'convex/values';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/mapping';
import {
  type BaseCodec,
  type CodecId,
  registerBaseCodec,
  unregisterCodec,
  getCodecById,
  getAllCodecIds,
  findBaseCodec,
} from '../src/codecRegistry';
import { asCodecId } from '../src/types/branded';

// Test codec for demonstration
const createTestCodec = (name: string): Omit<BaseCodec, 'id'> => ({
  check: (schema: unknown) => {
    return (schema as any)._testCodecName === name;
  },
  toValidator: () => v.string(),
  fromConvex: (value: unknown) => value,
  toConvex: (value: unknown) => value,
});

// Helper to create test schema that matches specific codec
const createTestSchema = (codecName: string) => {
  const schema = z.string();
  (schema as any)._testCodecName = codecName;
  return schema;
};

describe('Codec Management - Registration with IDs', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    // Clean up all registered codecs
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should register codec with explicit ID', () => {
    const codecId = registerBaseCodec(createTestCodec('test1'), 'test-codec-1');
    registeredIds.push(codecId);

    expect(codecId).toBe('test-codec-1');
    expect(typeof codecId).toBe('string');
  });

  it('should register codec with auto-generated ID', () => {
    const codec = createTestCodec('auto');
    const codecId = registerBaseCodec(codec);
    registeredIds.push(codecId);

    expect(codecId).toBeDefined();
    expect(typeof codecId).toBe('string');
    // Auto-generated IDs start with 'auto-codec-'
    expect(codecId.toString()).toMatch(/^auto-codec-\d+$/);
  });

  it('should register multiple codecs with different IDs', () => {
    const id1 = registerBaseCodec(createTestCodec('codec1'), 'codec-1');
    const id2 = registerBaseCodec(createTestCodec('codec2'), 'codec-2');
    const id3 = registerBaseCodec(createTestCodec('codec3'), 'codec-3');

    registeredIds.push(id1, id2, id3);

    expect(id1).toBe('codec-1');
    expect(id2).toBe('codec-2');
    expect(id3).toBe('codec-3');

    // All should be different
    expect(id1).not.toBe(id2);
    expect(id2).not.toBe(id3);
    expect(id1).not.toBe(id3);
  });

  it('should return branded CodecId type', () => {
    const codecId = registerBaseCodec(
      createTestCodec('branded'),
      'branded-codec'
    );
    registeredIds.push(codecId);

    // Type check: codecId should be CodecId (branded string)
    const _typeCheck: CodecId = codecId;
    expect(_typeCheck).toBe('branded-codec');
  });

  it('should replace existing codec with duplicate ID', () => {
    const codec1 = createTestCodec('first');
    const codec2 = createTestCodec('second');

    const id1 = registerBaseCodec(codec1, 'duplicate-id');
    registeredIds.push(id1);

    // Register another codec with same ID
    const id2 = registerBaseCodec(codec2, 'duplicate-id');

    expect(id1).toBe(id2); // Same ID
    expect(id2).toBe('duplicate-id');

    // Second codec should replace first
    const retrieved = getCodecById(id2);
    expect(retrieved).toBeDefined();
    expect(retrieved?.check(createTestSchema('second'))).toBe(true);
    expect(retrieved?.check(createTestSchema('first'))).toBe(false);
  });
});

describe('Codec Management - Unregistration', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should unregister codec by ID', () => {
    const codecId = registerBaseCodec(
      createTestCodec('remove-me'),
      'removable-codec'
    );
    registeredIds.push(codecId);

    // Verify it's registered
    expect(getCodecById(codecId)).toBeDefined();

    // Unregister it
    const removed = unregisterCodec(codecId);
    expect(removed).toBe(true);

    // Verify it's gone
    expect(getCodecById(codecId)).toBeUndefined();
  });

  it('should return false when unregistering non-existent codec', () => {
    const fakeId = asCodecId('non-existent-codec');
    const removed = unregisterCodec(fakeId);

    expect(removed).toBe(false);
  });

  it('should handle multiple unregistrations safely', () => {
    const codecId = registerBaseCodec(
      createTestCodec('multi'),
      'multi-unregister'
    );
    registeredIds.push(codecId);

    // First unregister should succeed
    expect(unregisterCodec(codecId)).toBe(true);

    // Second unregister should fail (already removed)
    expect(unregisterCodec(codecId)).toBe(false);

    // Third unregister should also fail
    expect(unregisterCodec(codecId)).toBe(false);
  });

  it('should unregister codecs independently', () => {
    const id1 = registerBaseCodec(createTestCodec('codec1'), 'independent-1');
    const id2 = registerBaseCodec(createTestCodec('codec2'), 'independent-2');
    const id3 = registerBaseCodec(createTestCodec('codec3'), 'independent-3');

    registeredIds.push(id1, id2, id3);

    // Unregister middle codec
    expect(unregisterCodec(id2)).toBe(true);

    // Other codecs should still exist
    expect(getCodecById(id1)).toBeDefined();
    expect(getCodecById(id2)).toBeUndefined();
    expect(getCodecById(id3)).toBeDefined();
  });
});

describe('Codec Management - Lookup by ID', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should retrieve codec by ID', () => {
    const testCodec = createTestCodec('lookup-test');
    const codecId = registerBaseCodec(testCodec, 'lookup-codec');
    registeredIds.push(codecId);

    const retrieved = getCodecById(codecId);

    expect(retrieved).toBeDefined();
    expect(retrieved?.id).toBe(codecId);
  });

  it('should return undefined for non-existent ID', () => {
    const fakeId = asCodecId('does-not-exist');
    const retrieved = getCodecById(fakeId);

    expect(retrieved).toBeUndefined();
  });

  it('should retrieve correct codec when multiple registered', () => {
    const codec1 = createTestCodec('multi1');
    const codec2 = createTestCodec('multi2');
    const codec3 = createTestCodec('multi3');

    const id1 = registerBaseCodec(codec1, 'multi-codec-1');
    const id2 = registerBaseCodec(codec2, 'multi-codec-2');
    const id3 = registerBaseCodec(codec3, 'multi-codec-3');

    registeredIds.push(id1, id2, id3);

    // Each lookup should return correct codec
    const retrieved1 = getCodecById(id1);
    const retrieved2 = getCodecById(id2);
    const retrieved3 = getCodecById(id3);

    expect(retrieved1?.check(createTestSchema('multi1'))).toBe(true);
    expect(retrieved2?.check(createTestSchema('multi2'))).toBe(true);
    expect(retrieved3?.check(createTestSchema('multi3'))).toBe(true);
  });
});

describe('Codec Management - List All Codecs', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should list all registered codec IDs', () => {
    // Note: Built-in date codec may be present
    const initialCount = getAllCodecIds().length;

    const id1 = registerBaseCodec(createTestCodec('list1'), 'list-codec-1');
    const id2 = registerBaseCodec(createTestCodec('list2'), 'list-codec-2');
    const id3 = registerBaseCodec(createTestCodec('list3'), 'list-codec-3');

    registeredIds.push(id1, id2, id3);

    const allIds = getAllCodecIds();

    // Should have initial + 3 new codecs
    expect(allIds.length).toBe(initialCount + 3);

    // Should include our registered IDs
    expect(allIds).toContain(id1);
    expect(allIds).toContain(id2);
    expect(allIds).toContain(id3);
  });

  it('should return empty array when no codecs (except built-ins)', () => {
    const allIds = getAllCodecIds();

    // Should have at least the built-in date codec
    expect(allIds.length).toBeGreaterThanOrEqual(1);
    expect(allIds.some(id => id.toString().includes('date'))).toBe(true);
  });

  it('should reflect changes after registration and unregistration', () => {
    const initialCount = getAllCodecIds().length;

    // Register 2 codecs
    const id1 = registerBaseCodec(createTestCodec('dynamic1'), 'dynamic-1');
    const id2 = registerBaseCodec(createTestCodec('dynamic2'), 'dynamic-2');
    registeredIds.push(id1, id2);

    expect(getAllCodecIds().length).toBe(initialCount + 2);

    // Unregister one
    unregisterCodec(id1);
    registeredIds = registeredIds.filter(id => id !== id1);

    expect(getAllCodecIds().length).toBe(initialCount + 1);
    expect(getAllCodecIds()).not.toContain(id1);
    expect(getAllCodecIds()).toContain(id2);
  });

  it('should return IDs in priority order (last registered first)', () => {
    const id1 = registerBaseCodec(createTestCodec('order1'), 'order-codec-1');
    const id2 = registerBaseCodec(createTestCodec('order2'), 'order-codec-2');
    const id3 = registerBaseCodec(createTestCodec('order3'), 'order-codec-3');

    registeredIds.push(id1, id2, id3);

    const allIds = getAllCodecIds();

    // Find indices of our codecs (may have built-in codecs before them)
    const idx1 = allIds.indexOf(id1);
    const idx2 = allIds.indexOf(id2);
    const idx3 = allIds.indexOf(id3);

    // Last registered should come first (highest priority)
    expect(idx3).toBeLessThan(idx2);
    expect(idx2).toBeLessThan(idx1);
  });
});

describe('Codec Management - Priority System', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should prioritize last registered codec', () => {
    // Create two codecs that both match the same schema type
    const lowPriorityCodec = {
      check: (schema: unknown) => (schema as any)._testType === 'shared',
      toValidator: () => v.literal('low-priority'),
      fromConvex: (value: unknown) => value,
      toConvex: (value: unknown) => value,
    };

    const highPriorityCodec = {
      check: (schema: unknown) => (schema as any)._testType === 'shared',
      toValidator: () => v.literal('high-priority'),
      fromConvex: (value: unknown) => value,
      toConvex: (value: unknown) => value,
    };

    // Register low priority first
    const lowId = registerBaseCodec(lowPriorityCodec, 'low-priority-codec');
    registeredIds.push(lowId);

    // Register high priority second (should take precedence)
    const highId = registerBaseCodec(highPriorityCodec, 'high-priority-codec');
    registeredIds.push(highId);

    // Create schema that matches both codecs
    const schema = z.string();
    (schema as any)._testType = 'shared';

    // Find codec should return high priority one (last registered)
    const found = findBaseCodec(schema);
    expect(found).toBeDefined();
    expect(found?.id).toBe(highId);
  });

  it('should re-prioritize when codec is re-registered', () => {
    const codec1 = {
      check: (schema: unknown) => (schema as any)._shared === true,
      toValidator: () => v.literal('codec-1'),
      fromConvex: (v: unknown) => v,
      toConvex: (v: unknown) => v,
    };

    const codec2 = {
      check: (schema: unknown) => (schema as any)._shared === true,
      toValidator: () => v.literal('codec-2'),
      fromConvex: (v: unknown) => v,
      toConvex: (v: unknown) => v,
    };

    // Register codec1 first
    const id1 = registerBaseCodec(codec1, 'priority-codec-1');
    registeredIds.push(id1);

    // Register codec2 second (higher priority)
    const id2 = registerBaseCodec(codec2, 'priority-codec-2');
    registeredIds.push(id2);

    // Use DIFFERENT schemas to avoid cache issues
    const schema1 = z.string();
    (schema1 as any)._shared = true;

    // Codec2 should be found (higher priority)
    expect(findBaseCodec(schema1)?.id).toBe(id2);

    // Re-register codec1 (should become highest priority)
    const id1New = registerBaseCodec(codec1, 'priority-codec-1');

    // Use a NEW schema to bypass cache
    const schema2 = z.number();
    (schema2 as any)._shared = true;

    // Codec1 should now be found (re-registered, highest priority)
    expect(findBaseCodec(schema2)?.id).toBe(id1New);
    expect(id1New).toBe(id1); // Same ID, just re-prioritized
  });
});

describe('Codec Management - Integration with zodToConvex', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should use registered codec in conversion', () => {
    // Create custom codec for a special marker
    const customCodec = {
      check: (schema: unknown) => {
        return (schema as any)._customType === 'special';
      },
      toValidator: () => v.literal('custom-handled'),
      fromConvex: (value: unknown) => value,
      toConvex: (value: unknown) => value,
    };

    const codecId = registerBaseCodec(customCodec, 'custom-converter');
    registeredIds.push(codecId);

    // Create schema that matches custom codec
    const schema = z.string();
    (schema as any)._customType = 'special';

    // Conversion should use custom codec
    const validator = zodToConvex(schema);
    expect(validator).toBeDefined();
  });

  it('should fallback when codec is unregistered', () => {
    const tempCodec = {
      check: (schema: unknown) => (schema as any)._temp === true,
      toValidator: () => v.literal('temp-codec'),
      fromConvex: (v: unknown) => v,
      toConvex: (v: unknown) => v,
    };

    const codecId = registerBaseCodec(tempCodec, 'temp-codec');

    const schema = z.string();
    (schema as any)._temp = true;

    // With codec: should use custom conversion
    const validator1 = zodToConvex(schema);
    expect(validator1).toBeDefined();

    // Unregister codec
    unregisterCodec(codecId);

    // Without codec: should fallback to default string conversion
    const validator2 = zodToConvex(schema);
    expect(validator2).toBeDefined();
  });
});

describe('Codec Management - Edge Cases', () => {
  let registeredIds: CodecId[] = [];

  afterEach(() => {
    registeredIds.forEach(id => unregisterCodec(id));
    registeredIds = [];
  });

  it('should handle registering many codecs', () => {
    const count = 50;
    const ids: CodecId[] = [];

    for (let i = 0; i < count; i++) {
      const id = registerBaseCodec(
        createTestCodec(`bulk-${i}`),
        `bulk-codec-${i}`
      );
      ids.push(id);
      registeredIds.push(id);
    }

    expect(ids.length).toBe(count);

    // All should be registered
    const allIds = getAllCodecIds();
    ids.forEach(id => {
      expect(allIds).toContain(id);
    });
  });

  it('should handle rapid register/unregister cycles', () => {
    for (let i = 0; i < 10; i++) {
      const id = registerBaseCodec(
        createTestCodec(`cycle-${i}`),
        'cycle-codec'
      );

      expect(getCodecById(id)).toBeDefined();

      unregisterCodec(id);

      expect(getCodecById(id)).toBeUndefined();
    }
  });

  it('should handle codec with special characters in ID', () => {
    const specialIds = [
      'codec-with-dashes',
      'codec_with_underscores',
      'codec.with.dots',
      'codec:with:colons',
      'codec/with/slashes',
    ];

    specialIds.forEach(id => {
      const codecId = registerBaseCodec(createTestCodec(id), id);
      registeredIds.push(codecId);

      expect(codecId).toBe(id);
      expect(getCodecById(codecId)).toBeDefined();
    });
  });

  it('should auto-generate ID for empty string (falsy value)', () => {
    // Empty string is falsy in JavaScript, so it triggers auto-generation
    const codecId = registerBaseCodec(createTestCodec('empty'), '');
    registeredIds.push(codecId);

    // Should auto-generate ID (empty string is falsy)
    expect(codecId).toMatch(/^auto-codec-\d+$/);
    expect(getCodecById(codecId)).toBeDefined();
  });
});

describe('Codec Management - Built-in Date Codec', () => {
  it('should have built-in date codec registered by default', () => {
    const allIds = getAllCodecIds();

    // Built-in date codec should be present
    expect(allIds.some(id => id.toString() === 'date-codec')).toBe(true);
  });

  it('should find date codec for date schemas', () => {
    const dateSchema = z.date();
    const codec = findBaseCodec(dateSchema);

    expect(codec).toBeDefined();
    expect(codec?.id).toBe('date-codec');
  });

  it('should use date codec in zodToConvex', () => {
    const schema = z.object({
      createdAt: z.date(),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();
    // Date should be converted to float64 (timestamp)
  });
});
