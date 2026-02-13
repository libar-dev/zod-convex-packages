/**
 * Tests for nested structure extraction (TS2589 Prevention)
 *
 * Validates that deeply nested objects/unions are correctly extracted
 * into separate named validators to prevent TypeScript type depth errors.
 */

import { v } from 'convex/values';
import { describe, it, expect } from 'vitest';
import {
  serializeValidatorMapWithExtraction,
  serializeWithExtraction,
  serializeExtractedFields,
} from '../src/serializer';
import {
  createExtractionContext,
  generateExtractionName,
  shouldExtract,
  getExtractionsSortedByDepth,
} from '../src/types/extraction';
import type { TableName } from '../src/types/branded';

const asTableName = (name: string): TableName => name as TableName;

describe('Extraction Types', () => {
  describe('createExtractionContext', () => {
    it('creates context with default options', () => {
      const context = createExtractionContext(asTableName('testSchema'));

      expect(context.schemaName).toBe('testSchema');
      expect(context.pathStack).toEqual([]);
      expect(context.extractions.size).toBe(0);
      expect(context.options.maxInlineDepth).toBe(2);
      expect(context.options.extractUnions).toBe(true);
      expect(context.options.minFieldsForExtraction).toBe(3);
    });

    it('accepts custom options', () => {
      const context = createExtractionContext(asTableName('testSchema'), {
        maxInlineDepth: 1,
        extractUnions: false,
        minFieldsForExtraction: 5,
      });

      expect(context.options.maxInlineDepth).toBe(1);
      expect(context.options.extractUnions).toBe(false);
      expect(context.options.minFieldsForExtraction).toBe(5);
    });
  });

  describe('generateExtractionName', () => {
    it('returns schema name for empty path', () => {
      expect(generateExtractionName('mySchema', [])).toBe('mySchema');
    });

    it('generates PascalCase path names', () => {
      expect(generateExtractionName('mySchema', ['config'])).toBe(
        'mySchemaConfig'
      );
      expect(generateExtractionName('mySchema', ['config', 'dateRange'])).toBe(
        'mySchemaConfigDateRange'
      );
    });

    it('handles numeric path segments', () => {
      expect(generateExtractionName('mySchema', ['items', '0'])).toBe(
        'mySchemaItemsItem0'
      );
      expect(generateExtractionName('mySchema', ['union', '1', 'data'])).toBe(
        'mySchemaUnionItem1Data'
      );
    });
  });

  describe('shouldExtract', () => {
    it('returns false when depth is below threshold', () => {
      const context = createExtractionContext(asTableName('test'), {
        maxInlineDepth: 2,
      });
      expect(shouldExtract(context, 'object', 5, 1)).toBe(false);
    });

    it('returns true when depth meets threshold', () => {
      const context = createExtractionContext(asTableName('test'), {
        maxInlineDepth: 2,
      });
      expect(shouldExtract(context, 'object', 5, 2)).toBe(true);
    });

    it('respects extractUnions option', () => {
      const contextWithUnions = createExtractionContext(asTableName('test'), {
        maxInlineDepth: 1,
        extractUnions: true,
      });
      const contextWithoutUnions = createExtractionContext(
        asTableName('test'),
        {
          maxInlineDepth: 1,
          extractUnions: false,
        }
      );

      expect(shouldExtract(contextWithUnions, 'union', 3, 2)).toBe(true);
      expect(shouldExtract(contextWithoutUnions, 'union', 3, 2)).toBe(false);
    });

    it('respects minFieldsForExtraction for objects', () => {
      const context = createExtractionContext(asTableName('test'), {
        maxInlineDepth: 1,
        minFieldsForExtraction: 3,
      });

      expect(shouldExtract(context, 'object', 2, 2)).toBe(false); // Too few fields
      expect(shouldExtract(context, 'object', 3, 2)).toBe(true); // Meets threshold
    });
  });
});

describe('serializeValidatorMapWithExtraction', () => {
  it('serializes simple fields without extraction', () => {
    const validators = {
      name: v.string(),
      age: v.float64(),
    };

    const { code, extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('simpleSchema')
    );

    expect(extractions).toHaveLength(0);
    expect(code).toContain('name: v.string()');
    expect(code).toContain('age: v.float64()');
  });

  it('does not extract depth-1 nested objects by default', () => {
    const validators = {
      config: v.object({
        name: v.string(),
        value: v.float64(),
        enabled: v.boolean(),
      }),
    };

    const { code, extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('testSchema')
    );

    // Depth 1 is below default threshold of 2
    expect(extractions).toHaveLength(0);
    expect(code).toContain('config: v.object');
  });

  it('extracts deeply nested objects when depth exceeds threshold', () => {
    // Create structure that exceeds default depth threshold
    const validators = {
      level1: v.object({
        level2: v.object({
          name: v.string(),
          value: v.float64(),
          enabled: v.boolean(),
        }),
      }),
    };

    const { code, extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('deepSchema'),
      { maxInlineDepth: 1 } // Set threshold to 1 to force extraction at level2
    );

    // Should extract the level2 object
    expect(extractions.length).toBeGreaterThan(0);

    // The extracted validator should have proper naming
    const extraction = extractions[0];
    expect(extraction.kind).toBe('object');
    expect(extraction.fieldsName).toContain('deepSchema');
  });

  it('respects minFieldsForExtraction option', () => {
    const validators = {
      small: v.object({
        a: v.string(),
        b: v.string(),
      }),
      large: v.object({
        a: v.string(),
        b: v.string(),
        c: v.string(),
        d: v.string(),
      }),
    };

    const { extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('testSchema'),
      { maxInlineDepth: 0, minFieldsForExtraction: 3 } // Only extract if >= 3 fields
    );

    // Small object (2 fields) should NOT be extracted
    // Large object (4 fields) should be extracted
    const extractedPaths = extractions.map(e => e.path);
    expect(extractedPaths).not.toContain('small');
    expect(extractedPaths).toContain('large');
  });

  it('sorts extractions by depth (deepest first)', () => {
    const validators = {
      outer: v.object({
        inner: v.object({
          deepest: v.object({
            a: v.string(),
            b: v.string(),
            c: v.string(),
          }),
          a: v.string(),
          b: v.string(),
          c: v.string(),
        }),
        a: v.string(),
        b: v.string(),
        c: v.string(),
      }),
    };

    const { extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('testSchema'),
      { maxInlineDepth: 0, minFieldsForExtraction: 3 }
    );

    // Extractions should be sorted by depth descending
    for (let i = 1; i < extractions.length; i++) {
      expect(extractions[i - 1].depth).toBeGreaterThanOrEqual(
        extractions[i].depth
      );
    }
  });
});

describe('serializeWithExtraction', () => {
  it('handles single object validator', () => {
    const validator = v.object({
      name: v.string(),
      nested: v.object({
        deep: v.object({
          value: v.string(),
          count: v.float64(),
          active: v.boolean(),
        }),
      }),
    });

    const { code, extractions } = serializeWithExtraction(
      validator,
      asTableName('testSchema'),
      { maxInlineDepth: 1, minFieldsForExtraction: 3 }
    );

    expect(code).toBeDefined();
    // The deep nested object should be extracted
    expect(extractions.length).toBeGreaterThan(0);
  });
});

describe('serializeExtractedFields', () => {
  it('serializes object extraction fields', () => {
    const validators = {
      nested: v.object({
        a: v.string(),
        b: v.float64(),
        c: v.boolean(),
      }),
    };

    const { extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('test'),
      { maxInlineDepth: 0, minFieldsForExtraction: 3 }
    );

    // Verify extraction occurred before checking content
    expect(extractions.length).toBeGreaterThan(0);

    const code = serializeExtractedFields(extractions[0]);
    expect(code).toContain('a:');
    expect(code).toContain('b:');
    expect(code).toContain('c:');
  });
});

describe('getExtractionsSortedByDepth', () => {
  it('returns empty array for context with no extractions', () => {
    const context = createExtractionContext(asTableName('test'));
    const sorted = getExtractionsSortedByDepth(context);
    expect(sorted).toEqual([]);
  });
});

describe('Union Extraction Naming', () => {
  it('uses Members and Union naming for extracted unions', () => {
    const validators = {
      status: v.union(
        v.object({
          type: v.literal('active'),
          data: v.string(),
          extra: v.float64(),
        }),
        v.object({
          type: v.literal('inactive'),
          reason: v.string(),
          timestamp: v.float64(),
        })
      ),
    };

    const { extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('testSchema'),
      { maxInlineDepth: 0, extractUnions: true, minFieldsForExtraction: 2 }
    );

    expect(extractions.length).toBeGreaterThan(0);

    // Find the union extraction (should have Members/Union naming)
    const unionExtraction = extractions.find(e => e.kind === 'union');
    expect(unionExtraction).toBeDefined();
    expect(unionExtraction!.fieldsName).toContain('Members');
    expect(unionExtraction!.objectName).toContain('Union');
  });

  it('uses Fields and Object naming for extracted objects', () => {
    const validators = {
      config: v.object({
        a: v.string(),
        b: v.float64(),
        c: v.boolean(),
      }),
    };

    const { extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('testSchema'),
      { maxInlineDepth: 0, minFieldsForExtraction: 3 }
    );

    expect(extractions.length).toBeGreaterThan(0);

    // Find the object extraction (should have Fields/Object naming)
    const objectExtraction = extractions.find(e => e.kind === 'object');
    expect(objectExtraction).toBeDefined();
    expect(objectExtraction!.fieldsName).toContain('Fields');
    expect(objectExtraction!.objectName).toContain('Object');
  });

  it('distinguishes naming between objects and unions in same schema', () => {
    const validators = {
      objectField: v.object({
        a: v.string(),
        b: v.float64(),
        c: v.boolean(),
      }),
      unionField: v.union(
        v.object({
          type: v.literal('a'),
          value: v.string(),
          count: v.float64(),
        }),
        v.object({
          type: v.literal('b'),
          data: v.string(),
          flag: v.boolean(),
        })
      ),
    };

    const { extractions } = serializeValidatorMapWithExtraction(
      validators,
      asTableName('mixedSchema'),
      { maxInlineDepth: 0, extractUnions: true, minFieldsForExtraction: 2 }
    );

    expect(extractions.length).toBeGreaterThan(0);

    const objectExtractions = extractions.filter(e => e.kind === 'object');
    const unionExtractions = extractions.filter(e => e.kind === 'union');

    // All object extractions use Fields/Object
    for (const obj of objectExtractions) {
      expect(obj.fieldsName).toContain('Fields');
      expect(obj.objectName).toContain('Object');
      expect(obj.fieldsName).not.toContain('Members');
      expect(obj.objectName).not.toContain('Union');
    }

    // All union extractions use Members/Union
    for (const union of unionExtractions) {
      expect(union.fieldsName).toContain('Members');
      expect(union.objectName).toContain('Union');
      expect(union.fieldsName).not.toContain('Fields');
      expect(union.objectName).not.toContain('Object');
    }
  });
});
