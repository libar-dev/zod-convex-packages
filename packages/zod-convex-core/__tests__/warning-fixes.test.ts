/**
 * Tests for Warning System Fixes
 *
 * Validates the improvements made in Phase 1 and Phase 2:
 * - Overwrite warning suppression during re-initialization
 * - instanceofConverter single-warning behavior
 * - objectConverter non-Zod field warning
 * - zodInternals.getInstanceofClass accessor
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { v } from 'convex/values';
import { z } from 'zod';
import {
  clearConverters,
  registerZodConverter,
} from '../src/converters/registry.js';
import { initializeConverters } from '../src/converters/index.js';
import { zodToConvex, type ConversionWarning } from '../src/mapping.js';
import { zodInternals } from '../src/utils/zodInternals.js';

describe('Overwrite Warning Suppression', () => {
  let consoleSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
    // Re-initialize to restore clean state
    clearConverters();
    initializeConverters();
  });

  it('does not emit console.warn during initializeConverters re-initialization', () => {
    clearConverters();
    consoleSpy.mockClear();
    initializeConverters();
    const overwriteWarnings = consoleSpy.mock.calls.filter(
      call => typeof call[0] === 'string' && call[0].includes('Overwriting converter')
    );
    expect(overwriteWarnings).toHaveLength(0);
  });

  it('emits console.warn when external caller overwrites a converter', () => {
    consoleSpy.mockClear();
    registerZodConverter('string', (_schema, _context) => v.string());
    const overwriteWarnings = consoleSpy.mock.calls.filter(
      call => typeof call[0] === 'string' && call[0].includes('Overwriting converter')
    );
    expect(overwriteWarnings).toHaveLength(1);
  });
});

describe('instanceofConverter Single Warning', () => {
  class CustomClass {}

  it('does not emit console.warn for unknown instanceof', () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const warnings: ConversionWarning[] = [];
    const schema = z.instanceof(CustomClass);
    zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    const instanceofWarns = consoleSpy.mock.calls.filter(
      call => typeof call[0] === 'string' && call[0].includes('instanceofConverter')
    );
    expect(instanceofWarns).toHaveLength(0);
    consoleSpy.mockRestore();
  });

  it('emits exactly one structured warning for unknown instanceof', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.instanceof(CustomClass);
    zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.type).toBe('unsupported_type');
    expect(warnings[0]?.message).toContain('z.instanceof');
  });
});

describe('objectConverter Non-Zod Field Warning', () => {
  it('emits warning for non-Zod fields in object shape', () => {
    const warnings: ConversionWarning[] = [];
    const schema = z.object({
      valid: z.string(),
      // Inject a non-Zod value via type escape
      invalid: 'not a zod schema' as unknown as z.ZodTypeAny,
    });
    zodToConvex(schema, {
      onWarning: (w: ConversionWarning) => warnings.push(w),
    });
    expect(warnings.some(w => w.message.includes('invalid'))).toBe(true);
    expect(warnings.some(w => w.message.includes('not a Zod schema'))).toBe(true);
  });
});

describe('zodInternals.getInstanceofClass', () => {
  it('returns Date constructor for z.instanceof(Date)', () => {
    const schema = z.instanceof(Date);
    expect(zodInternals.getInstanceofClass(schema)).toBe(Date);
  });

  it('returns ArrayBuffer constructor for z.instanceof(ArrayBuffer)', () => {
    const schema = z.instanceof(ArrayBuffer);
    expect(zodInternals.getInstanceofClass(schema)).toBe(ArrayBuffer);
  });

  it('returns undefined for non-instanceof schemas', () => {
    const schema = z.string();
    expect(zodInternals.getInstanceofClass(schema)).toBeUndefined();
  });
});
