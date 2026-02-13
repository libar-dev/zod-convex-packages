/**
 * Literal Type Converter
 *
 * @module converters/literals
 *
 * This module provides the converter for Zod literal types.
 * Handles z.literal() values including strings, numbers, booleans, and null.
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Modular literal type converter for the registry system
 * Impact: Literal conversion becomes independently testable
 *
 * Design Principles:
 * 1. null literals map to v.null()
 * 2. undefined literals are unsupported (use z.optional() or z.undefined())
 * 3. Other literals (string, number, boolean, bigint) map to v.literal()
 *
 * @example String Literal
 * ```typescript
 * const schema = z.literal('SUCCESS');
 * // Converts to: v.literal('SUCCESS')
 * ```
 *
 * @example Null Literal
 * ```typescript
 * const schema = z.literal(null);
 * // Converts to: v.null()
 * ```
 *
 * @example Undefined Literal (Unsupported)
 * ```typescript
 * const schema = z.literal(undefined);
 * // Throws error: Use z.optional() or z.undefined() instead
 * ```
 */

import { v, type GenericValidator } from 'convex/values';
import { z } from 'zod';
import type { ZodConverter, ConversionContext } from './registry.js';
import { zodInternals } from '../utils.js';
import { emitWarning } from '../utils/warnings.js';

/**
 * Converts Zod literal schemas to Convex literal validators.
 *
 * Extracts the literal value and maps to appropriate Convex validator.
 * Special handling: null → v.null(), undefined → Error (unsupported).
 *
 * @param schema - The ZodLiteral schema to convert
 * @param context - Conversion context for warning emission
 * @returns Convex validator for the literal value
 * @throws Error if literal value is undefined (use z.optional() instead)
 *
 * @remarks
 * - Uses Zod v4 public API: schema.value property via zodInternals.getLiteralValue()
 * - null literals map to v.null() (special case)
 * - undefined literals are UNSUPPORTED (throws error with helpful message)
 * - Other literals (string, number, boolean, bigint) map to v.literal(value)
 * - Emits warning before throwing for undefined literals
 *
 * @example String Literal
 * ```typescript
 * const schema = z.literal('ACTIVE');
 * const validator = literalConverter(schema, context);
 * // Result: v.literal('ACTIVE')
 * ```
 *
 * @example Numeric Literal
 * ```typescript
 * const schema = z.literal(42);
 * const validator = literalConverter(schema, context);
 * // Result: v.literal(42)
 * ```
 *
 * @example Boolean Literal
 * ```typescript
 * const schema = z.literal(true);
 * const validator = literalConverter(schema, context);
 * // Result: v.literal(true)
 * ```
 *
 * @example Null Literal (Special Case)
 * ```typescript
 * const schema = z.literal(null);
 * const validator = literalConverter(schema, context);
 * // Result: v.null()
 * ```
 *
 * @example Undefined Literal (Throws)
 * ```typescript
 * const schema = z.literal(undefined);
 * const validator = literalConverter(schema, context);
 * // Throws: Error("z.literal(undefined) is not supported by Convex. Use z.optional() or z.undefined() instead.")
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const literalConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Use classic API: ZodLiteral has .value property
  if (schema instanceof z.ZodLiteral) {
    const literalValue = zodInternals.getLiteralValue(schema);

    // Handle null literal explicitly - maps to v.null()
    if (literalValue === null) {
      return v.null();
    }
    // Handle undefined literal - no Convex equivalent, fail fast
    else if (literalValue === undefined) {
      emitWarning(context, {
        type: 'unsupported_type',
        message:
          'z.literal(undefined) has no Convex equivalent. Use z.optional() or z.undefined() instead.',
        zodType: 'literal(undefined)',
      });
      throw new Error(
        'z.literal(undefined) is not supported by Convex. Use z.optional() or z.undefined() instead.'
      );
    }
    // Handle other literals (strings, numbers, booleans, bigints)
    else {
      return v.literal(literalValue as string | number | bigint | boolean);
    }
  }
  // Registry pattern: This converter should only be called for ZodLiteral schemas
  throw new Error('literalConverter called with non-ZodLiteral schema');
};
