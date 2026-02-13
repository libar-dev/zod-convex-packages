/**
 * Basic Tests for the Validator Serializer
 */

import { describe, it, expect } from 'vitest';
import { serializeValidator } from '../src/serializer';

describe('Validator Serializer - Basic Types', () => {
  it('should serialize string validators', () => {
    const validator = { kind: 'string', isOptional: 'required' };
    const result = serializeValidator(validator);
    expect(result).toBe('v.string()');
  });

  it('should serialize optional validators', () => {
    const validator = {
      kind: 'string',
      isOptional: 'optional',
      innerValidator: { kind: 'string' },
    };
    const result = serializeValidator(validator);
    expect(result).toBe('v.optional(v.string())');
  });

  it('should serialize number validators', () => {
    const validator = { kind: 'float64', isOptional: 'required' };
    const result = serializeValidator(validator);
    expect(result).toBe('v.float64()');
  });

  it('should serialize ID validators', () => {
    const validator = {
      kind: 'id',
      tableName: 'users',
      isOptional: 'required',
    };
    const result = serializeValidator(validator);
    expect(result).toBe("v.id('users')");
  });

  it('should handle unknown types gracefully', () => {
    const validator = { kind: 'unknown' };
    const result = serializeValidator(validator);
    expect(result).toBe('v.any()');
  });
});
