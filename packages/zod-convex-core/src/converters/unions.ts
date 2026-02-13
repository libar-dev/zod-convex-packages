/**
 * Union Type Converters
 *
 * @module converters/unions
 *
 * This module provides converters for Zod union types:
 * - z.union() - Standard discriminated unions
 * - z.discriminatedUnion() - Unions with discriminator key
 * - z.enum() - Enum types (mapped to unions of literals)
 * - z.nativeEnum() - TypeScript native enums (mapped to unions of literals)
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Modular union type converters for the registry system
 * Impact: Each union type becomes independently testable
 *
 * Design Principles:
 * 1. Zod unions require at least 2 options, single options unwrap
 * 2. Convex v.union() requires exactly 2+ validators
 * 3. Discriminated unions extract discriminator key for error tracking
 * 4. Enums filter null/undefined and map to literal unions
 *
 * @example Union Conversion
 * ```typescript
 * const schema = z.union([z.string(), z.number()]);
 * // Converts to: v.union(v.string(), v.number())
 * ```
 *
 * @example Discriminated Union
 * ```typescript
 * const schema = z.discriminatedUnion('type', [
 *   z.object({ type: z.literal('a'), value: z.string() }),
 *   z.object({ type: z.literal('b'), value: z.number() })
 * ]);
 * // Converts to: v.union(v.object(...), v.object(...))
 * ```
 *
 * @example Enum Conversion
 * ```typescript
 * const schema = z.enum(['RED', 'GREEN', 'BLUE']);
 * // Converts to: v.union(v.literal('RED'), v.literal('GREEN'), v.literal('BLUE'))
 * ```
 */

import { v, type GenericValidator } from 'convex/values';
import { z } from 'zod';
import type { ZodConverter, ConversionContext } from './registry.js';
import { zodInternals } from '../utils.js';
import { buildUnion } from './utils.js';
import { emitWarning } from '../utils/warnings.js';

/**
 * Converts Zod union schemas to Convex v.union() validators.
 *
 * Recursively converts each union option and combines them with Convex union validator.
 * Handles single-option unions by returning the option directly (unwrapping).
 *
 * @param schema - The ZodUnion schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex union validator with all converted options
 *
 * @remarks
 * - Uses Zod v4 public API: schema.options property via zodInternals.getUnionOptions()
 * - Single-option unions return the option validator directly (unwrapped)
 * - Empty unions fall back to v.any()
 * - Tracks location as `[location][union:index]` for each option
 * - Convex v.union() requires exactly 2+ validators (enforced by TypeScript)
 *
 * @example Basic Union
 * ```typescript
 * const schema = z.union([z.string(), z.number()]);
 * const validator = unionConverter(schema, context);
 * // Result: v.union(v.string(), v.float64())
 * ```
 *
 * @example Nested Union
 * ```typescript
 * const schema = z.union([
 *   z.object({ type: z.literal('a') }),
 *   z.object({ type: z.literal('b') })
 * ]);
 * const validator = unionConverter(schema, context);
 * // Result: v.union(
 * //   v.object({ type: v.literal('a') }),
 * //   v.object({ type: v.literal('b') })
 * // )
 * ```
 *
 * @example Single Option (Unwrapped)
 * ```typescript
 * const schema = z.union([z.string()]); // Rare but valid
 * const validator = unionConverter(schema, context);
 * // Result: v.string() (unwrapped, no v.union wrapper)
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 * @see {@link discriminatedUnionConverter} - For discriminated unions
 */
export const unionConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Use classic API: ZodUnion has .options property
  if (schema instanceof z.ZodUnion) {
    const unionOptions = zodInternals.getUnionOptions(schema);
    if (
      unionOptions &&
      Array.isArray(unionOptions) &&
      unionOptions.length > 0
    ) {
      if (unionOptions.length === 1) {
        // Single option: unwrap and convert directly
        const firstOption = unionOptions[0];
        // Length check above guarantees first element exists
        if (!firstOption) {
          throw new Error(
            'Internal error: Union with length 1 has no first element'
          );
        }
        return context.convert(
          firstOption,
          context.location,
          context.depth + 1
        );
      } else {
        // Multiple options: convert each recursively
        const convexOptions = unionOptions.map(
          (opt: z.ZodTypeAny, idx: number) =>
            context.convert(
              opt,
              context.location
                ? `${context.location}[union:${idx}]`
                : `[union:${idx}]`,
              context.depth + 1
            )
        ) as GenericValidator[];

        return buildUnion(convexOptions, 'Union');
      }
    } else {
      emitWarning(context, {
        type: 'fallback_to_any',
        message: 'Union has no valid options - falling back to v.any()',
        zodType: 'union',
      });
      return v.any();
    }
  }
  // Registry pattern: This converter should only be called for ZodUnion schemas
  throw new Error('unionConverter called with non-ZodUnion schema');
};

/**
 * Converts Zod discriminated union schemas to Convex v.union() validators.
 *
 * Extracts discriminator key for better error tracking and converts each
 * option recursively. The discriminator key appears in location tracking
 * for improved debugging experience.
 *
 * @param schema - The ZodDiscriminatedUnion schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex union validator with all converted options
 *
 * @remarks
 * - Uses Zod v4 internal API: via zodInternals.getDiscriminatedUnionInfo()
 * - Discriminator key is used for location tracking: `[location][discriminator:index]`
 * - Requires at least 2 options (enforced by both Zod and Convex)
 * - Falls back to v.any() on extraction failure or insufficient options
 * - Convex doesn't preserve discriminator optimization (flattens to regular union)
 *
 * @example Basic Discriminated Union
 * ```typescript
 * const schema = z.discriminatedUnion('type', [
 *   z.object({ type: z.literal('success'), data: z.string() }),
 *   z.object({ type: z.literal('error'), message: z.string() })
 * ]);
 * const validator = discriminatedUnionConverter(schema, context);
 * // Result: v.union(
 * //   v.object({ type: v.literal('success'), data: v.string() }),
 * //   v.object({ type: v.literal('error'), message: v.string() })
 * // )
 * ```
 *
 * @example Status Discriminated Union
 * ```typescript
 * const schema = z.discriminatedUnion('status', [
 *   z.object({ status: z.literal('pending'), queuedAt: z.date() }),
 *   z.object({ status: z.literal('completed'), completedAt: z.date() })
 * ]);
 * // Result: v.union(...) with status field for discrimination
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 * @see {@link unionConverter} - For standard unions
 */
export const discriminatedUnionConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Guard: Ensure schema is ZodDiscriminatedUnion before accessing internals
  if (!(schema instanceof z.ZodDiscriminatedUnion)) {
    throw new Error(
      'discriminatedUnionConverter called with non-ZodDiscriminatedUnion schema'
    );
  }

  const { discriminatorKey, options: duOptions } =
    zodInternals.getDiscriminatedUnionInfo(schema);

  if (duOptions) {
    // Convert each option recursively with discriminator in location tracking
    const convexOptions = duOptions.map((opt: z.ZodTypeAny, idx: number) =>
      context.convert(
        opt,
        context.location
          ? `${context.location}[${discriminatorKey || 'union'}:${idx}]`
          : `[${discriminatorKey || 'union'}:${idx}]`,
        context.depth + 1
      )
    ) as GenericValidator[];

    return buildUnion(convexOptions, 'Discriminated union');
  }
  // Registry pattern: This converter should only be called for ZodDiscriminatedUnion schemas
  throw new Error(
    'discriminatedUnionConverter called with non-ZodDiscriminatedUnion schema'
  );
};

/**
 * Converts Zod enum schemas to Convex literal union validators.
 *
 * Extracts enum values and converts to union of literals. Filters out
 * null/undefined values for safety. Single-value enums unwrap to single literal.
 *
 * @param schema - The ZodEnum schema to convert
 * @param context - Conversion context (unused for enums)
 * @returns Convex validator for enum (union of literals or single literal)
 *
 * @remarks
 * - Uses Zod v4 public API: schema.options property via zodInternals.getEnumValues()
 * - Filters out null/undefined values before conversion
 * - Single-value enums return v.literal() directly (unwrapped)
 * - Multi-value enums return v.union(v.literal(), v.literal(), ...)
 * - Falls back to v.any() on extraction failure or empty enum
 *
 * @example Standard Enum
 * ```typescript
 * const schema = z.enum(['RED', 'GREEN', 'BLUE']);
 * const validator = enumConverter(schema, context);
 * // Result: v.union(v.literal('RED'), v.literal('GREEN'), v.literal('BLUE'))
 * ```
 *
 * @example Numeric Enum
 * ```typescript
 * const schema = z.enum(['1', '2', '3'] as const);
 * const validator = enumConverter(schema, context);
 * // Result: v.union(v.literal('1'), v.literal('2'), v.literal('3'))
 * ```
 *
 * @example Single Value Enum (Unwrapped)
 * ```typescript
 * const schema = z.enum(['ONLY']); // Rare but valid
 * const validator = enumConverter(schema, context);
 * // Result: v.literal('ONLY') (unwrapped, no v.union wrapper)
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const enumConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Handle ZodEnum (includes both z.enum() and z.nativeEnum() - they use same class)
  if (schema instanceof z.ZodEnum) {
    const options = zodInternals.getEnumValues(schema);
    if (options && Array.isArray(options) && options.length > 0) {
      // Filter out undefined/null and convert to Convex validators
      const validLiterals = options
        .filter((opt: unknown) => opt !== undefined && opt !== null)
        .map((opt: unknown) => v.literal(opt as string | number));

      return buildUnion(validLiterals, 'Enum');
    } else {
      emitWarning(context, {
        type: 'fallback_to_any',
        message: 'Enum has no valid options - falling back to v.any()',
        zodType: 'enum',
      });
      return v.any();
    }
  }
  // Registry pattern: This converter should only be called for ZodEnum schemas
  throw new Error('enumConverter called with non-ZodEnum schema');
};
