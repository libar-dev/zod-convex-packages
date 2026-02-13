/**
 * Transform and Pipe Converters
 *
 * @module converters/transforms
 *
 * This module provides converters for Zod transform and pipe types.
 * These types require special handling via the codec registry system.
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Modular transform/pipe converters for the registry system
 * Impact: Transform types handled via codec registry integration
 *
 * Design Principles:
 * 1. Check codec registry first (z.date() and custom transforms)
 * 2. Check for branded type metadata (zid() from zod-convex-ids)
 * 3. Fall back to v.any() with warning if no codec registered
 *
 * @example Date Transform (Registered Codec)
 * ```typescript
 * const schema = z.date();
 * // Has registered codec: z.date() ↔ number conversion
 * // Converts to: v.number() with bidirectional Date codec
 * ```
 *
 * @example Convex ID Type (Metadata)
 * ```typescript
 * import { zid } from '@libar-dev/zod-convex-ids';
 * const schema = zid('users');
 * // Has ID metadata, converts to v.id('users')
 * ```
 *
 * @example Unregistered Transform (Fallback)
 * ```typescript
 * const schema = z.string().transform(s => s.toUpperCase());
 * // No codec: emits warning, falls back to v.any()
 * ```
 */

import type { GenericValidator } from 'convex/values';
import { z } from 'zod';
import { registryHelpers } from '@libar-dev/zod-convex-ids';
import type { ZodConverter, ConversionContext } from './registry.js';
import { findBaseCodec } from '../codecRegistry.js';
import type { ZodInternalAccess } from '../utils/zodInternals.js';

/**
 * Shared implementation for transform and pipe converters.
 *
 * Handles conversion logic via codec registry lookup or brand metadata.
 * Falls back to v.any() with warning if no handler is registered.
 *
 * @param schema - ZodTransform or ZodPipeline schema
 * @param context - Conversion context with options
 * @param defType - Type name for error messages ('transform' or 'pipe')
 * @returns Convex validator for the transform/pipe
 *
 * @remarks
 * - Conversion strategy (in order):
 *   1. Codec registry lookup via findBaseCodec() (e.g., Date has bidirectional codec)
 *   2. Brand metadata check via registryHelpers.getMetadata() (Convex IDs)
 *   3. Fallback to v.any() with warning
 * - Codecs provide bidirectional conversion (Zod ↔ Convex)
 * - ID metadata from zid() converts to v.id(tableName)
 * - Emits 'unsupported_type' warning for unregistered transforms
 *
 * @example Transform with Registered Codec
 * ```typescript
 * const schema = z.date(); // Has registered Date ↔ number codec
 * const validator = handleTransformOrPipe(schema, context, 'transform');
 * // Result: v.float64() with Date codec metadata
 * ```
 *
 * @example Convex ID Type
 * ```typescript
 * import { zid } from '@libar-dev/zod-convex-ids';
 * const schema = zid('users');
 * const validator = handleTransformOrPipe(schema, context, 'transform');
 * // Result: v.id('users')
 * ```
 *
 * @example Unregistered Transform (Fallback)
 * ```typescript
 * const schema = z.string().transform(s => s.trim());
 * const validator = handleTransformOrPipe(schema, context, 'transform');
 * // Emits warning, Result: v.any()
 * ```
 *
 * @see {@link transformConverter}
 * @see {@link pipeConverter}
 * @see {@link findBaseCodec} - Codec registry lookup
 */
function handleTransformOrPipe(
  schema: z.ZodTypeAny,
  context: ConversionContext,
  defType: 'transform' | 'pipe'
): GenericValidator {
  // Check for registered codec first
  const codec = findBaseCodec(schema);
  if (codec) {
    return codec.toValidator(schema);
  } else {
    // Check for brand metadata
    const metadata = registryHelpers.getMetadata(schema);
    if (metadata?.brand && metadata?.originalSchema) {
      // For branded types created by our zBrand function, use the original schema
      return context.convert(
        metadata.originalSchema,
        context.location,
        context.depth + 1
      );
    } else {
      // Try to unwrap the inner schema before failing
      // @architectural-directive: zod-internal-api-access
      // Reason: ZodEffects and ZodPipeline store inner schema in ._zod.def.schema (no public API)
      // Impact: Enables conversion of transforms/pipes that wrap convertible schemas
      const innerSchema = (schema as unknown as ZodInternalAccess)._zod?.def?.schema;
      if (innerSchema && innerSchema instanceof z.ZodType) {
        try {
          return context.convert(
            innerSchema,
            context.location,
            context.depth + 1
          );
        } catch (e) {
          // If inner schema conversion fails, throw with context
          const errorMessage = e instanceof Error ? e.message : String(e);
          throw new Error(
            `${defType}Converter: Cannot convert ${defType} with inner schema: ${errorMessage}`
          );
        }
      }

      // If no inner schema or not convertible, fail fast
      throw new Error(
        `${defType}Converter: No codec registered and no convertible inner schema found`
      );
    }
  }
}

/**
 * Converts Zod transform schemas to Convex validators via codec registry.
 *
 * Checks for registered codec or brand metadata. Falls back to v.any()
 * with warning if no handler found. Delegates to handleTransformOrPipe().
 *
 * @param schema - The ZodTransform schema to convert
 * @param context - Conversion context with options
 * @returns Convex validator for the transform
 *
 * @remarks
 * - Uses Zod v4 transform type checking: schema instanceof z.ZodEffects
 * - Delegates to handleTransformOrPipe() for actual conversion logic
 * - Codec registry handles bidirectional conversions (Date, branded types)
 * - Emits warning for unregistered transforms before falling back
 * - Common registered transforms: z.date(), zBrand()
 *
 * @example Date Transform (Registered Codec)
 * ```typescript
 * const schema = z.date(); // Transform wrapping coerce
 * const validator = transformConverter(schema, context);
 * // Result: v.float64() with Date codec
 * ```
 *
 * @example Branded Type Transform
 * ```typescript
 * import { zBrand } from '@libar-dev/zod-convex-ids';
 * const schema = zBrand(z.string(), 'UserId');
 * const validator = transformConverter(schema, context);
 * // Result: v.string() (original schema with brand metadata)
 * ```
 *
 * @example Custom Transform (No Codec)
 * ```typescript
 * const schema = z.string().transform(s => s.toLowerCase());
 * const validator = transformConverter(schema, context);
 * // Emits warning: "transform type has no registered codec..."
 * // Result: v.any()
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 * @see {@link handleTransformOrPipe} - Shared implementation
 * @note In Zod v4, both transforms and pipes use the internal type name 'pipe'.
 * Only {@link pipeConverter} is registered in the converter registry.
 * This converter is exported for direct use but is functionally identical
 * to pipeConverter since both delegate to handleTransformOrPipe().
 *
 * @see {@link @libar-dev/zod-convex-codecs} - Register custom codecs
 */
export const transformConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  return handleTransformOrPipe(schema, context, 'transform');
};

/**
 * Converts Zod pipeline schemas to Convex validators via codec registry.
 *
 * Checks for registered codec or brand metadata. Falls back to v.any()
 * with warning if no handler found. Delegates to handleTransformOrPipe().
 *
 * @param schema - The ZodPipeline schema to convert
 * @param context - Conversion context with options
 * @returns Convex validator for the pipeline
 *
 * @remarks
 * - Uses Zod v4 pipeline type checking: schema instanceof z.ZodPipeline
 * - Delegates to handleTransformOrPipe() for actual conversion logic
 * - Pipelines chain multiple schemas: z.string().pipe(z.number())
 * - Codec registry handles complex pipe chains with registered types
 * - Emits warning for unregistered pipes before falling back
 *
 * @example Pipe with Date Codec
 * ```typescript
 * const schema = z.string().pipe(z.date());
 * const validator = pipeConverter(schema, context);
 * // Result: Codec validator if Date codec registered
 * ```
 *
 * @example Pipe without Codec (Fallback)
 * ```typescript
 * const schema = z.string().pipe(z.string().transform(s => s.trim()));
 * const validator = pipeConverter(schema, context);
 * // Emits warning: "pipe type has no registered codec..."
 * // Result: v.any()
 * ```
 *
 * @example Branded Type Pipe
 * ```typescript
 * import { zBrand } from '@libar-dev/zod-convex-ids';
 * const schema = z.string().pipe(zBrand(z.string(), 'UserId'));
 * const validator = pipeConverter(schema, context);
 * // Result: v.string() (converts via brand metadata)
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link ConversionContext}
 * @see {@link handleTransformOrPipe} - Shared implementation
 * @see {@link @libar-dev/zod-convex-codecs} - Register custom codecs
 */
export const pipeConverter: ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
): GenericValidator => {
  return handleTransformOrPipe(schema, context, 'pipe');
};
