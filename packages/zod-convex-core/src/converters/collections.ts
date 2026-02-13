/**
 * Collections Converters Module
 *
 * This module provides converters for Zod collection types (array, object, record)
 * to their Convex equivalents. Collection types are structural containers that
 * can hold other types.
 *
 * Supported Conversions:
 * - z.array() → v.array()
 * - z.object() → v.object()
 * - z.record() → v.record() with special optional value handling
 *
 * Special Handling:
 * - Record types with optional/default values are converted to union with null
 * - Recursive conversion of nested collection elements
 * - Explicit errors on extraction failures (no unsafe fallbacks)
 *
 * @module converters/collections
 */

import { v, type PropertyValidators } from 'convex/values';
import { z } from 'zod';
import type { ZodConverter } from './registry.js';
import { zodInternals } from '../utils.js';
import type { ZodInternalAccess } from '../utils/zodInternals.js';
import { emitWarning } from '../utils/warnings.js';

/**
 * Converts Zod array schemas to Convex v.array() validators.
 *
 * Recursively converts the element type and wraps in Convex array validator.
 * Falls back to v.array(v.any()) if element extraction fails.
 *
 * @param schema - The ZodArray schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex array validator with converted element type
 *
 * @remarks
 * - Uses Zod v4 public API: schema.element property via zodInternals.getArrayElement()
 * - Recursively converts nested element schemas
 * - Tracks location as `[location][]` for debugging
 * - Falls back to v.array(v.any()) on element extraction failure
 * - All array refinements (.min(), .max(), .length()) are discarded
 *
 * @example Basic Array
 * ```typescript
 * const schema = z.array(z.string());
 * const validator = arrayConverter(schema, context);
 * // Result: v.array(v.string())
 * ```
 *
 * @example Nested Array
 * ```typescript
 * const schema = z.array(z.object({ id: z.string() }));
 * const validator = arrayConverter(schema, context);
 * // Result: v.array(v.object({ id: v.string() }))
 * ```
 *
 * @example Array of Arrays
 * ```typescript
 * const schema = z.array(z.array(z.number()));
 * const validator = arrayConverter(schema, context);
 * // Result: v.array(v.array(v.float64()))
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const arrayConverter: ZodConverter = (schema, context) => {
  // Use classic API: ZodArray has .element property
  if (schema instanceof z.ZodArray) {
    const element = zodInternals.getArrayElement(schema);
    if (element && element instanceof z.ZodType) {
      const elementValidator = context.convert(
        element,
        context.location ? `${context.location}[]` : '[]',
        context.depth + 1
      );
      return v.array(elementValidator);
    } else {
      // Element extraction failed, fail fast
      throw new Error('arrayConverter: Failed to extract array element type');
    }
  }
  // Registry pattern: This converter should only be called for ZodArray schemas
  const typeName = (schema as unknown as ZodInternalAccess)._def?.typeName || 'unknown';
  throw new Error(`arrayConverter: Expected ZodArray, got ${typeName}`);
};

/**
 * Converts Zod object schemas to Convex v.object() validators.
 *
 * Iterates over object shape and recursively converts each field value.
 * Falls back to v.object({}) if shape extraction fails (empty object).
 *
 * @param schema - The ZodObject schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex object validator with converted fields
 *
 * @remarks
 * - Uses Zod v4 public API: schema.shape property (public)
 * - Recursively converts nested field schemas
 * - Tracks location as `[location].[fieldName]` for debugging
 * - Falls back to v.object({}) on shape extraction failure
 * - All object refinements (.strict(), .passthrough()) are discarded
 * - Unknown keys behavior is NOT preserved in Convex validators
 *
 * @example Basic Object
 * ```typescript
 * const schema = z.object({ name: z.string() });
 * const validator = objectConverter(schema, context);
 * // Result: v.object({ name: v.string() })
 * ```
 *
 * @example Nested Object
 * ```typescript
 * const schema = z.object({ user: z.object({ id: z.string() }) });
 * const validator = objectConverter(schema, context);
 * // Result: v.object({ user: v.object({ id: v.string() }) })
 * ```
 *
 * @example Complex Object
 * ```typescript
 * const schema = z.object({
 *   id: z.string(),
 *   tags: z.array(z.string()),
 *   metadata: z.record(z.string())
 * });
 * // Result: v.object({
 * //   id: v.string(),
 * //   tags: v.array(v.string()),
 * //   metadata: v.record(v.string(), v.string())
 * // })
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const objectConverter: ZodConverter = (schema, context) => {
  // Use classic API: ZodObject has .shape property
  if (schema instanceof z.ZodObject) {
    const shape = schema.shape;
    const convexShape: PropertyValidators = {};

    for (const [key, value] of Object.entries(shape)) {
      if (value && value instanceof z.ZodType) {
        convexShape[key] = context.convert(
          value,
          context.location ? `${context.location}.${key}` : key,
          context.depth + 1
        );
      } else {
        emitWarning(context, {
          type: 'fallback_to_any',
          message: `Object field "${key}" is not a Zod schema and was skipped during conversion`,
          zodType: 'object',
        });
      }
    }

    return v.object(convexShape);
  }
  // Registry pattern: This converter should only be called for ZodObject schemas
  throw new Error('objectConverter called with non-ZodObject schema');
};

/**
 * Converts Zod record schemas to Convex v.record() validators.
 *
 * Handles special case where optional/default value types are converted to
 * v.union(innerValidator, v.null()) to represent missing keys.
 *
 * @param schema - The ZodRecord schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex record validator with string keys and converted values
 *
 * @remarks
 * - Uses Zod v4 public API: schema.valueType property via zodInternals.getRecordValueType()
 * - Recursively converts value type schema
 * - Tracks location as `[location][record:value]` for debugging
 * - Throws explicit error on extraction failure (no unsafe fallbacks)
 * - Convex records always use string keys (consistent with JavaScript objects)
 * - Optional values: z.record(z.string().optional()) → v.record(v.string(), v.union(v.string(), v.null()))
 * - Default values: z.record(z.string().default('')) → v.record(v.string(), v.union(v.string(), v.null()))
 *
 * @example Basic Record
 * ```typescript
 * const schema = z.record(z.string());
 * const validator = recordConverter(schema, context);
 * // Result: v.record(v.string(), v.string())
 * ```
 *
 * @example Optional Values
 * ```typescript
 * const schema = z.record(z.string().optional());
 * const validator = recordConverter(schema, context);
 * // Result: v.record(v.string(), v.union(v.string(), v.null()))
 * ```
 *
 * @example Default Values
 * ```typescript
 * const schema = z.record(z.string().default(''));
 * const validator = recordConverter(schema, context);
 * // Result: v.record(v.string(), v.union(v.string(), v.null()))
 * ```
 *
 * @example Complex Record Values
 * ```typescript
 * const schema = z.record(z.object({ count: z.number() }));
 * const validator = recordConverter(schema, context);
 * // Result: v.record(v.string(), v.object({ count: v.float64() }))
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const recordConverter: ZodConverter = (schema, context) => {
  // Use classic API: ZodRecord has .valueType property
  if (schema instanceof z.ZodRecord) {
    const valueType = zodInternals.getRecordValueType(schema);

    if (valueType && valueType instanceof z.ZodType) {
      // First check if the Zod value type is optional before conversion
      const isZodOptional =
        valueType instanceof z.ZodOptional || valueType instanceof z.ZodDefault;

      if (isZodOptional) {
        // For optional record values, use unwrapZodSchema helper
        const { unwrapped: innerType } =
          zodInternals.unwrapZodSchema(valueType);

        // Convert the inner type to Convex and wrap in union with null
        const innerConvex = context.convert(
          innerType,
          context.location
            ? `${context.location}[record:value]`
            : '[record:value]',
          context.depth + 1
        );
        const unionValidator = v.union(innerConvex, v.null());

        return v.record(v.string(), unionValidator);
      } else {
        // Non-optional values can be converted normally
        return v.record(
          v.string(),
          context.convert(
            valueType,
            context.location
              ? `${context.location}[record:value]`
              : '[record:value]',
            context.depth + 1
          )
        );
      }
    } else {
      // Value type extraction failed, fail fast
      throw new Error(
        'recordConverter: Failed to extract record value type. ' +
          'The record schema could not be analyzed. ' +
          'Ensure the record uses a supported Zod schema type.'
      );
    }
  }
  // Registry pattern: This converter should only be called for ZodRecord schemas
  const typeName = (schema as unknown as ZodInternalAccess)._def?.typeName || 'unknown';
  throw new Error(`recordConverter: Expected ZodRecord, got ${typeName}`);
};
