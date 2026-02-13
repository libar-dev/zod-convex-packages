/**
 * @libar-dev/zod-convex-bridge - Enum Type Tests
 *
 * Tests for ZodEnum and ZodNativeEnum conversion
 */

import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/mapping';

describe('Enum Types', () => {
  it('converts ZodEnum to union of literals', () => {
    const schema = z.enum(['admin', 'user', 'guest']);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(
      v.union(v.literal('admin'), v.literal('user'), v.literal('guest'))
    );
  });

  it('converts single-value enum to literal', () => {
    const schema = z.enum(['only']);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.literal('only'));
  });

  it('handles ZodNativeEnum', () => {
    enum UserRole {
      Admin = 'ADMIN',
      User = 'USER',
    }
    const schema = z.nativeEnum(UserRole);
    const validator = zodToConvex(schema);
    // Should handle native enums gracefully
    expect(validator).toBeDefined();
    expect(validator.kind).toBe('union');
  });
});
