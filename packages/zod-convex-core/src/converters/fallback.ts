/**
 * Fallback Converters
 *
 * @module converters/fallback
 *
 * This module provides fallback converters for unsupported Zod types.
 * These converters emit warnings and return v.any() as a safe fallback.
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Modular fallback converters for unsupported types
 * Impact: Graceful degradation for types without Convex equivalents
 *
 * Unsupported Types:
 * - z.any() - Already v.any(), no conversion needed
 * - z.unknown() - Maps to v.any()
 * - z.instanceof() - Runtime checks, no static equivalent
 * - z.undefined() - No Convex equivalent
 * - z.void() - No Convex equivalent
 * - z.never() - No Convex equivalent
 * - z.intersection() - Cannot properly merge types
 * - Unknown types - Default fallback for unrecognized schemas
 *
 * @example Any Type
 * ```typescript
 * const schema = z.any();
 * // Converts to: v.any() (direct mapping)
 * ```
 *
 * @example instanceof Type
 * ```typescript
 * const schema = z.instanceof(Date);
 * // Emits warning, converts to: v.any()
 * // Note: Runtime validation by Zod ensures type safety
 * ```
 */

import { v, type GenericValidator } from 'convex/values';
import type { z } from 'zod';
import type { ZodConverter, ConversionContext } from './registry.js';
import { zodInternals } from '../utils.js';
import { emitWarning } from '../utils/warnings.js';

/**
 * Converts Zod any schemas to Convex v.any() validators.
 *
 * Direct 1:1 mapping with no warnings. Both z.any() and v.any() accept
 * any value type, making this a perfect semantic match.
 *
 * @param _schema - The ZodAny schema to convert (unused)
 * @param _context - Conversion context (unused)
 * @returns Convex any validator
 *
 * @remarks
 * - Uses Zod v4 type checking: schema instanceof z.ZodAny
 * - Direct mapping with no warnings (intentional escape hatch)
 * - Both Zod and Convex support any type identically
 * - No validation performed - accepts any value at runtime
 * - Prefer specific types when possible for type safety
 *
 * @example Basic Any
 * ```typescript
 * const schema = z.any();
 * const validator = anyConverter(schema, context);
 * // Result: v.any()
 * ```
 *
 * @example Any in Object
 * ```typescript
 * const schema = z.object({ metadata: z.any() });
 * // Result: v.object({ metadata: v.any() })
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link unknownConverter} - For z.unknown() (semantically similar)
 */
export const anyConverter: ZodConverter = (
  _schema: z.ZodTypeAny,
  _context: ConversionContext
): GenericValidator => {
  return v.any();
};

/**
 * Converts Zod unknown schemas to Convex v.any() validators.
 *
 * Maps z.unknown() to v.any() without warnings. While semantically different
 * in TypeScript (unknown requires type narrowing), Convex treats both as any.
 *
 * @param _schema - The ZodUnknown schema to convert (unused)
 * @param _context - Conversion context (unused)
 * @returns Convex any validator
 *
 * @remarks
 * - Uses Zod v4 type checking: schema instanceof z.ZodUnknown
 * - Direct mapping with no warnings (valid fallback type)
 * - Zod unknown requires type narrowing, Convex any does not
 * - Runtime behavior is identical (accepts any value)
 * - Prefer specific types when possible for type safety
 *
 * @example Basic Unknown
 * ```typescript
 * const schema = z.unknown();
 * const validator = unknownConverter(schema, context);
 * // Result: v.any()
 * ```
 *
 * @example Unknown in Union
 * ```typescript
 * const schema = z.union([z.string(), z.unknown()]);
 * // Result: v.union(v.string(), v.any())
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link anyConverter} - For z.any() (semantically identical in Convex)
 */
export const unknownConverter: ZodConverter = (
  _schema: z.ZodTypeAny,
  _context: ConversionContext
): GenericValidator => {
  return v.any();
};

/**
 * Converts Zod instanceof schemas to Convex v.any() validators.
 *
 * Handles runtime instanceof checks by falling back to v.any() with warning.
 * Zod validates instanceof before storage, so runtime type safety is preserved.
 *
 * @param _schema - The ZodInstanceof schema (unused)
 * @param context - Conversion context for warning emission
 * @returns Convex any validator with warning emitted
 *
 * @remarks
 * - Uses Zod v4 type checking: schema instanceof z.ZodType (with instanceof check)
 * - Convex validators describe storage format, not runtime class instances
 * - Zod validates instanceof at runtime BEFORE data reaches Convex
 * - v.any() is safe because runtime validation prevents invalid data
 * - Emits 'unsupported_type' warning explaining the fallback
 * - Common cases: z.instanceof(Date), z.instanceof(ArrayBuffer)
 *
 * @example instanceof Date
 * ```typescript
 * const schema = z.instanceof(Date);
 * const validator = instanceofConverter(schema, context);
 * // Emits warning: "z.instanceof() has no Convex equivalent..."
 * // Result: v.any()
 * // Note: Zod validates Date instance before storage
 * ```
 *
 * @example instanceof ArrayBuffer
 * ```typescript
 * const schema = z.instanceof(ArrayBuffer);
 * const validator = instanceofConverter(schema, context);
 * // Emits warning, Result: v.any()
 * // Note: Zod ensures only ArrayBuffer instances pass
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const instanceofConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // @architectural-directive: runtime-validation-safe
  // Reason: instanceof checks are validated by Zod at runtime before Convex storage
  // Impact: v.any() is intentional - runtime validation ensures type safety

  // Try to map known class types to Convex equivalents
  const classConstructor = zodInternals.getInstanceofClass(schema);
  if (classConstructor) {
    // Map common class types to Convex validators
    if (classConstructor === Date) {
      return v.float64(); // Date stored as timestamp
    }
    if (classConstructor === ArrayBuffer || classConstructor === Uint8Array) {
      return v.bytes();
    }
  }

  const className = classConstructor?.name ?? 'unknown';
  emitWarning(context, {
    type: 'unsupported_type',
    message: `z.instanceof(${className}) has no Convex equivalent. Using v.any() - runtime validation by Zod ensures type safety.`,
    zodType: 'instanceof',
  });
  return v.any();
};

/**
 * Converts unsupported Zod primitive types to Convex v.any() validators.
 *
 * Handles types with no Convex equivalent: z.undefined(), z.void(), z.never().
 * Emits warning explaining why conversion is not possible.
 *
 * @param schema - The unsupported Zod schema
 * @param context - Conversion context for warning emission
 * @returns Convex any validator with warning emitted
 *
 * @remarks
 * - Uses zodInternals.getTypeName() to identify unsupported type
 * - Emits 'unsupported_type' warning with type name
 * - Falls back to v.any() for graceful degradation
 * - Common unsupported types:
 *   - z.undefined() - No storage representation in Convex
 *   - z.void() - Function return type, not storable
 *   - z.never() - Type system only, no runtime value
 * - Use z.optional() instead of z.undefined() for optional fields
 *
 * @example undefined Type
 * ```typescript
 * const schema = z.undefined();
 * const validator = unsupportedTypeConverter(schema, context);
 * // Emits warning: "undefined type has no Convex equivalent..."
 * // Result: v.any()
 * ```
 *
 * @example void Type
 * ```typescript
 * const schema = z.void();
 * const validator = unsupportedTypeConverter(schema, context);
 * // Emits warning: "void type has no Convex equivalent..."
 * // Result: v.any()
 * ```
 *
 * @example never Type
 * ```typescript
 * const schema = z.never();
 * const validator = unsupportedTypeConverter(schema, context);
 * // Emits warning: "never type has no Convex equivalent..."
 * // Result: v.any()
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const unsupportedTypeConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Get defType from schema for error message
  const defType = zodInternals.getTypeName(schema);
  emitWarning(context, {
    type: 'unsupported_type',
    message: `${defType} type has no Convex equivalent and will fall back to v.any()`,
    zodType: defType || 'unknown',
  });
  return v.any();
};

/**
 * Converts Zod intersection schemas to Convex v.any() validators.
 *
 * Intersection types cannot be properly converted as Convex lacks support
 * for type merging. Emits warning and falls back to v.any().
 *
 * @param _schema - The ZodIntersection schema (unused)
 * @param context - Conversion context for warning emission
 * @returns Convex any validator with warning emitted
 *
 * @remarks
 * - Uses Zod v4 type checking: schema instanceof z.ZodIntersection
 * - Convex has no intersection type support (no runtime merging)
 * - Intersection requires merging object shapes: A & B → { ...A, ...B }
 * - Conflicting properties have no clear resolution strategy
 * - Emits 'unsupported_type' warning explaining lack of support
 * - Consider using z.object().merge() or manual object composition instead
 *
 * @example Basic Intersection (Unsupported)
 * ```typescript
 * const schema = z.intersection(
 *   z.object({ a: z.string() }),
 *   z.object({ b: z.number() })
 * );
 * const validator = intersectionConverter(schema, context);
 * // Emits warning: "Intersection types cannot be properly converted..."
 * // Result: v.any()
 * ```
 *
 * @example Alternative Using Merge
 * ```typescript
 * // ❌ Don't use: z.intersection(A, B)
 * // ✅ Use instead: z.object({ ...A.shape, ...B.shape })
 * const schema = z.object({ a: z.string() }).merge(z.object({ b: z.number() }));
 * // Result: v.object({ a: v.string(), b: v.float64() })
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const intersectionConverter: ZodConverter = (
  _schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  emitWarning(context, {
    type: 'unsupported_type',
    message:
      'Intersection types cannot be properly converted and will fall back to v.any()',
    zodType: 'intersection',
  });
  return v.any();
};

