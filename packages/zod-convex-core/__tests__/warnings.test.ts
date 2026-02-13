/**
 * @libar-dev/zod-convex-bridge - Warning System Tests
 *
 * Tests for conversion warning callbacks and error handling
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type ConversionWarning, zodToConvex } from '../src/mapping';

describe('Warning System', () => {
  it('emits warnings for unsupported types', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.intersection(
      z.object({ a: z.string() }),
      z.object({ b: z.number() })
    );

    zodToConvex(schema, {
      onWarning: warning => warnings.push(warning),
    });

    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings[0]?.type).toBe('unsupported_type');
    expect(warnings[0]?.zodType).toBe('intersection');
  });

  it('provides location context in warnings', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.object({
      nested: z.object({
        value: z.intersection(z.string(), z.string()),
      }),
    });

    zodToConvex(schema, {
      onWarning: warning => warnings.push(warning),
    });

    expect(
      warnings.some(w => w.location && w.location.includes('nested.value'))
    ).toBe(true);
  });

  it('throws for unsupported transforms instead of warning', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.string().transform(s => s.toUpperCase());

    expect(() =>
      zodToConvex(schema, {
        onWarning: warning => warnings.push(warning),
      })
    ).toThrow(
      /Converter: No codec registered and no convertible inner schema found/
    );

    // No warnings should be emitted because we fail fast
    expect(warnings).toHaveLength(0);
  });
});
