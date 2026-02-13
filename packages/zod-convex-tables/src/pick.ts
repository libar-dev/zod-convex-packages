/**
 * @libar-dev/zod-convex-tables - Type-Safe Schema Picking Utilities
 *
 * Utilities for safely picking and omitting fields from Zod schemas.
 * Avoids issues with Zod's built-in .pick() method by creating fresh objects
 * while preserving full TypeScript type information.
 *
 * @architectural-directive: schema-composition-utility
 * This file provides schema composition utilities (pickShape, safePick, safeOmit).
 * These utilities RETURN schemas that will be validated by consumers, they don't
 * perform runtime validation themselves. The returned schemas maintain full Zod
 * type safety and validation capabilities for use at actual validation boundaries.
 *
 * @architectural-directive: library-generic-constraint
 * Type casts are necessary due to a fundamental TypeScript limitation:
 *
 * TypeScript cannot prove that z.object(shape) produces exactly z.ZodObject<Pick<Shape, K>>
 * because the relationship between a generic `Shape extends z.ZodRawShape` and its runtime
 * `.shape` property cannot be statically verified through index signature variance.
 *
 * This is consistent with Zod's own internals which use `$ZodLooseShape = Record<string, any>`
 * for similar flexibility. The casts here are:
 * - NECESSARY: TypeScript's type system cannot verify these relationships
 * - SAFE: Runtime checks (`if (key in shape)`) ensure correctness
 * - DOCUMENTED: This directive explains the reasoning
 * - TYPE-BOUNDARY-SAFE: Consumer-facing signatures are fully typed
 *
 * MIT License
 */

import { getObjectShape } from '@libar-dev/zod-convex-core';
import { z } from 'zod';

/**
 * Returns a plain shape object containing only the selected fields.
 * Preserves full type information for the picked fields.
 *
 * @param schemaOrShape - A ZodObject or raw shape to pick from
 * @param keys - Array of keys to pick
 * @returns A shape object containing only the specified fields with preserved types
 *
 * @example
 * ```typescript
 * const UserSchema = z.object({
 *   id: z.string(),
 *   name: z.string(),
 *   email: z.string().email(),
 * });
 *
 * const shape = pickShape(UserSchema, ['name', 'email']);
 * // Result: { name: z.ZodString, email: z.ZodString }
 * // Type: Pick<{ id: z.ZodString, name: z.ZodString, email: z.ZodString }, 'name' | 'email'>
 * ```
 */
export function pickShape<Shape extends z.ZodRawShape, K extends keyof Shape>(
  schemaOrShape: z.ZodObject<Shape> | Shape,
  keys: readonly K[]
): Pick<Shape, K> {
  // @architectural-directive: library-generic-constraint
  // The cast through unknown is required because getObjectShape returns z.ZodRawShape
  // which TypeScript cannot verify is exactly Shape. Runtime safety is guaranteed
  // because we're accessing properties that exist on the original object.
  const shape: Shape =
    schemaOrShape instanceof z.ZodObject
      ? (getObjectShape(schemaOrShape) as unknown as Shape)
      : schemaOrShape;

  const result = {} as Pick<Shape, K>;
  for (const key of keys) {
    if (key in shape) {
      result[key] = shape[key];
    }
  }
  return result;
}

/**
 * Builds a fresh Zod object from the selected fields (avoids Zod's .pick()).
 * Returns a properly typed ZodObject with only the picked fields.
 *
 * @param schema - The source ZodObject schema
 * @param keys - Array of keys to pick
 * @returns A new ZodObject containing only the specified fields
 *
 * @example
 * ```typescript
 * const UserSchema = z.object({
 *   id: z.string(),
 *   name: z.string(),
 *   email: z.string().email(),
 * });
 *
 * const PublicUserSchema = safePick(UserSchema, ['name', 'email']);
 * // Result: z.object({ name: z.string(), email: z.string().email() })
 *
 * type PublicUser = z.infer<typeof PublicUserSchema>;
 * // Type: { name: string; email: string }
 * ```
 */
export function safePick<Shape extends z.ZodRawShape, K extends keyof Shape>(
  schema: z.ZodObject<Shape>,
  keys: readonly K[]
): z.ZodObject<Pick<Shape, K>> {
  const pickedShape = pickShape(schema.shape as Shape, keys);
  // @architectural-directive: library-generic-constraint
  // Cast needed because z.object() returns z.ZodObject<z.ZodRawShape> but we know
  // the shape is exactly Pick<Shape, K> from our pickShape call.
  return z.object(pickedShape) as z.ZodObject<Pick<Shape, K>>;
}

/**
 * Builds a fresh Zod object excluding the specified fields.
 * Returns a properly typed ZodObject with the omitted fields removed.
 *
 * @param schema - The source ZodObject schema
 * @param omitKeys - Array of keys to omit
 * @returns A new ZodObject with the specified fields removed
 *
 * @example
 * ```typescript
 * const UserSchema = z.object({
 *   id: z.string(),
 *   name: z.string(),
 *   email: z.string().email(),
 *   password: z.string(),
 * });
 *
 * const PublicUserSchema = safeOmit(UserSchema, ['password']);
 * // Result: z.object({ id: z.string(), name: z.string(), email: z.string().email() })
 *
 * type PublicUser = z.infer<typeof PublicUserSchema>;
 * // Type: { id: string; name: string; email: string }
 * ```
 */
export function safeOmit<Shape extends z.ZodRawShape, K extends keyof Shape>(
  schema: z.ZodObject<Shape>,
  omitKeys: readonly K[]
): z.ZodObject<Omit<Shape, K>> {
  const omitSet = new Set<K>(omitKeys);
  const allKeys = Object.keys(schema.shape) as (keyof Shape)[];
  const keepKeys = allKeys.filter((k): k is Exclude<keyof Shape, K> => !omitSet.has(k as K));

  // @architectural-directive: library-generic-constraint
  // Build the kept shape dynamically. The casts are required because TypeScript
  // cannot verify the runtime key filtering produces exactly Omit<Shape, K>.
  const keptShape: Record<string, z.ZodTypeAny> = {};
  for (const key of keepKeys) {
    keptShape[key as string] = schema.shape[key] as z.ZodTypeAny;
  }

  return z.object(keptShape) as unknown as z.ZodObject<Omit<Shape, K>>;
}
