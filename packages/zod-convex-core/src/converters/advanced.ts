/**
 * Advanced Type Converters
 *
 * @module converters/advanced
 *
 * This module provides converters for advanced Zod types:
 * - z.nullable() - Nullable type wrapper (union with null)
 * - z.tuple() - Fixed-length tuple types
 * - z.lazy() - Recursive/lazy schema resolution
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Modular advanced type converters for the registry system
 * Impact: Each advanced type becomes independently testable
 *
 * Design Principles:
 * 1. Nullable wraps inner type in union with v.null()
 * 2. nullable(optional(T)) unwraps to optional(union(T, null))
 * 3. Tuples map to objects with numeric keys (_0, _1, etc.)
 * 4. Lazy schemas resolve via getter function and convert recursively
 *
 * @example Nullable Conversion
 * ```typescript
 * const schema = z.nullable(z.string());
 * // Converts to: v.union(v.string(), v.null())
 * ```
 *
 * @example Tuple Conversion
 * ```typescript
 * const schema = z.tuple([z.string(), z.number()]);
 * // Converts to: v.object({ _0: v.string(), _1: v.number() })
 * ```
 *
 * @example Lazy Schema
 * ```typescript
 * type Node = { value: string; children: Node[] };
 * const schema: z.ZodType<Node> = z.lazy(() =>
 *   z.object({ value: z.string(), children: z.array(schema) })
 * );
 * // Recursively resolves and converts
 * ```
 */

import {
  v,
  type GenericValidator,
  type PropertyValidators,
} from 'convex/values';
import { z } from 'zod';
import type { ZodConverter, ConversionContext } from './registry.js';
import { zodInternals } from '../utils.js';
import { emitWarning } from '../utils/warnings.js';

/**
 * Converts Zod nullable schemas to Convex union validators with v.null().
 *
 * Unwraps the inner schema and creates v.union(innerValidator, v.null()).
 * Special handling for nullable(optional(T)) to avoid double-wrapping.
 *
 * @param schema - The ZodNullable schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex union validator combining inner type with null
 *
 * @remarks
 * - Uses Zod v4 public API: schema.unwrap() method
 * - Creates v.union(innerValidator, v.null()) for all nullable types
 * - Special case: nullable(optional(T)) unwraps both wrappers before converting
 * - Optional flag is tracked separately in mapping.ts (not in validator)
 * - Falls back to v.any() if unwrapping fails
 *
 * @example Simple Nullable
 * ```typescript
 * const schema = z.nullable(z.string());
 * const validator = nullableConverter(schema, context);
 * // Result: v.union(v.string(), v.null())
 * ```
 *
 * @example Nullable Object
 * ```typescript
 * const schema = z.nullable(z.object({ id: z.string() }));
 * const validator = nullableConverter(schema, context);
 * // Result: v.union(v.object({ id: v.string() }), v.null())
 * ```
 *
 * @example Nullable Optional (Special Case)
 * ```typescript
 * const schema = z.nullable(z.optional(z.string()));
 * const validator = nullableConverter(schema, context);
 * // Result: v.union(v.string(), v.null())
 * // Note: Optional flag handled by mapping.ts, not in validator
 * ```
 *
 * @example Optional Nullable (Equivalent)
 * ```typescript
 * const schema = z.optional(z.nullable(z.string()));
 * // Also produces: v.union(v.string(), v.null()) with optional flag
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 * @see {@link nullConverter} - For null literals
 */
export const nullableConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Handle nullable schemas by creating a union with null
  if (schema instanceof z.ZodNullable) {
    const innerSchema = schema.unwrap();
    if (innerSchema && innerSchema instanceof z.ZodType) {
      // Check if the inner schema is optional OR if context indicates optionality
      if (innerSchema instanceof z.ZodOptional || context.isOptional) {
        // For nullable(optional(T)) or optional(nullable(T)), we want optional(union(T, null))
        // Unwrap optional if present
        const innerInnerSchema =
          innerSchema instanceof z.ZodOptional
            ? innerSchema.unwrap()
            : innerSchema;
        const innerInnerValidator = context.convert(
          innerInnerSchema as z.ZodType,
          context.location,
          context.depth + 1
        );
        // Return union(T, null) - optional flag is handled by mapping.ts
        return v.union(innerInnerValidator, v.null());
      } else {
        const innerValidator = context.convert(
          innerSchema,
          context.location,
          context.depth + 1
        );
        return v.union(innerValidator, v.null());
      }
    } else {
      emitWarning(context, {
        type: 'fallback_to_any',
        message: 'Nullable inner schema is not a valid ZodType - falling back to v.any()',
        zodType: 'nullable',
      });
      return v.any();
    }
  }
  // Registry pattern: This converter should only be called for ZodNullable schemas
  throw new Error('nullableConverter called with non-ZodNullable schema');
};

/**
 * Converts Zod tuple schemas to Convex object validators with numeric keys.
 *
 * Tuples map to objects with keys _0, _1, _2, etc. as Convex doesn't have
 * native tuple types. Each element is converted recursively.
 *
 * @param schema - The ZodTuple schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex object validator with numeric keys (_0, _1, ...)
 *
 * @remarks
 * - Uses Zod v4 public API: schema.items property via zodInternals.getTupleItems()
 * - Convex has no native tuple type - objects with _N keys are the proxy
 * - Each element converted recursively with location tracking: `[location][index]`
 * - Empty tuples return v.object({})
 * - Falls back to v.object({}) on extraction failure
 * - Tuple rest types (.rest()) are NOT supported
 *
 * @example Basic Tuple
 * ```typescript
 * const schema = z.tuple([z.string(), z.number(), z.boolean()]);
 * const validator = tupleConverter(schema, context);
 * // Result: v.object({
 * //   _0: v.string(),
 * //   _1: v.float64(),
 * //   _2: v.boolean()
 * // })
 * ```
 *
 * @example Nested Tuple
 * ```typescript
 * const schema = z.tuple([z.string(), z.array(z.number())]);
 * const validator = tupleConverter(schema, context);
 * // Result: v.object({
 * //   _0: v.string(),
 * //   _1: v.array(v.float64())
 * // })
 * ```
 *
 * @example Empty Tuple
 * ```typescript
 * const schema = z.tuple([]);
 * const validator = tupleConverter(schema, context);
 * // Result: v.object({}) (empty object)
 * ```
 *
 * @example Tuple with Objects
 * ```typescript
 * const schema = z.tuple([z.object({ id: z.string() }), z.literal('type')]);
 * // Result: v.object({
 * //   _0: v.object({ id: v.string() }),
 * //   _1: v.literal('type')
 * // })
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const tupleConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Handle tuple types as objects with numeric keys
  if (schema instanceof z.ZodTuple) {
    const items = zodInternals.getTupleItems(schema);
    if (items && items.length > 0) {
      const convexShape: PropertyValidators = {};
      items.forEach((item, index) => {
        convexShape[`_${index}`] = context.convert(
          item,
          context.location ? `${context.location}[${index}]` : `[${index}]`,
          context.depth + 1
        );
      });
      return v.object(convexShape);
    } else {
      return v.object({});
    }
  }
  // Registry pattern: This converter should only be called for ZodTuple schemas
  throw new Error('tupleConverter called with non-ZodTuple schema');
};

/**
 * Converts Zod lazy schemas to Convex validators by resolving getter function.
 *
 * Invokes the lazy getter to resolve the schema, then converts recursively.
 * Used for recursive types like trees or linked lists. Falls back to v.any()
 * on resolution failure.
 *
 * @param schema - The ZodLazy schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex validator for resolved lazy schema
 *
 * @remarks
 * - Uses Zod v4 internal API: schema.getter property via zodInternals.getLazyGetter()
 * - Getter function is invoked to resolve the actual schema
 * - Resolved schema is validated as ZodType before conversion
 * - Try/catch around getter invocation (may throw during resolution)
 * - Falls back to v.any() on resolution failure or invalid result
 * - Essential for recursive types where direct reference would cause circular dependency
 *
 * @example Recursive Tree Type
 * ```typescript
 * type Tree = { value: string; children: Tree[] };
 * const TreeSchema: z.ZodType<Tree> = z.lazy(() =>
 *   z.object({
 *     value: z.string(),
 *     children: z.array(TreeSchema)
 *   })
 * );
 * const validator = lazyConverter(TreeSchema, context);
 * // Recursively resolves and converts tree structure
 * ```
 *
 * @example Linked List Type
 * ```typescript
 * type Node = { value: number; next?: Node };
 * const NodeSchema: z.ZodType<Node> = z.lazy(() =>
 *   z.object({
 *     value: z.number(),
 *     next: NodeSchema.optional()
 *   })
 * );
 * // Recursively resolves linked list structure
 * ```
 *
 * @example Failed Resolution (Fallback)
 * ```typescript
 * const schema = z.lazy(() => {
 *   throw new Error('Cannot resolve');
 * });
 * const validator = lazyConverter(schema, context);
 * // Result: v.any() (fallback on error)
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 */
export const lazyConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  // Handle lazy schemas by resolving them
  if (schema instanceof z.ZodLazy) {
    try {
      const getter = zodInternals.getLazyGetter(schema);
      if (getter) {
        const resolvedSchema = getter();
        if (resolvedSchema && resolvedSchema instanceof z.ZodType) {
          return context.convert(
            resolvedSchema,
            context.location,
            context.depth + 1
          );
        } else {
          throw new Error('lazyConverter: getter returned non-ZodType value');
        }
      } else {
        throw new Error('lazyConverter: schema has no getter function');
      }
    } catch (e) {
      // If resolution fails, throw descriptive error
      const errorMessage = e instanceof Error ? e.message : String(e);
      throw new Error(
        `lazyConverter: getter threw during resolution: ${errorMessage}`
      );
    }
  }
  // Registry pattern: This converter should only be called for ZodLazy schemas
  throw new Error('lazyConverter called with non-ZodLazy schema');
};
