/**
 * @libar-dev/zod-convex-core - Zod v4 to Convex Validator Conversion
 *
 * @architectural-directive: schema-composition-utility
 * Core conversion engine for transforming Zod schemas to Convex validators.
 * Includes codec registry system with branded IDs for extensible type support.
 *
 * @packageDocumentation
 *
 * @example Basic Conversion
 * ```typescript
 * import { zodToConvex } from '@libar-dev/zod-convex-core';
 * import { z } from 'zod';
 *
 * const UserSchema = z.object({
 *   name: z.string(),
 *   age: z.number(),
 * });
 *
 * const validator = zodToConvex(UserSchema);
 * ```
 *
 * @example Custom Codec Registration
 * ```typescript
 * import { registerBaseCodec } from '@libar-dev/zod-convex-core';
 * import { v } from 'convex/values';
 * import { z } from 'zod';
 *
 * const codecId = registerBaseCodec({
 *   check: (schema) => schema instanceof z.ZodDate,
 *   toValidator: () => v.float64(),
 *   fromConvex: (value) => new Date(value),
 *   toConvex: (value) => value.getTime(),
 * }, 'date-codec');
 *
 * // Later: unregister if needed
 * unregisterCodec(codecId);
 * ```
 *
 * @example Strict Schema Creation
 * ```typescript
 * import { createStrictSchema } from '@libar-dev/zod-convex-core';
 * import { z } from 'zod';
 *
 * const UserSchema = createStrictSchema({
 *   name: z.string(),
 *   email: z.string().email(),
 * });
 * // Rejects unknown fields for security
 * ```
 */

// Side effect: Version compatibility check runs on module load
import './utils/versionCheck.js';

// Core conversion functions
export {
  zodToConvex,
  zodToConvexFields,
  getObjectShape,
  makeUnion,
} from './mapping.js';
export type {
  ZodValidator,
  ConvexValidatorFromZod,
  ConvexValidatorFromZodFieldsAuto,
} from './mapping.js';

// Custom type registry system with branded IDs
export {
  findBaseCodec,
  registerBaseCodec,
  unregisterCodec,
  getCodecById,
  getAllCodecIds,
  isDateSchema,
  asZodType,
  type BaseCodec,
} from './codecRegistry.js';

// Utility functions (includes strict mode helpers)
export * from './utils.js';

// Type utilities for inference
export * from './typeInference.js';

// Branded types for type safety
export type { CodecId, ValidatorPath, SchemaDepth } from './types/branded.js';
export {
  asCodecId,
  asValidatorPath,
  asSchemaDepth,
  unwrapCodecId,
  unwrapValidatorPath,
  unwrapSchemaDepth,
  brand,
  unbrand,
} from './types/branded.js';

// Error types for structured error handling
export type { ConversionError, ConversionErrorCode } from './types/errors.js';
export {
  createConversionError,
  isConversionError,
  serializeConversionError,
} from './types/errors.js';

/**
 * Converter Registry API
 *
 * Advanced users can register custom converters for Zod types not natively supported.
 *
 * @example
 * ```typescript
 * import { registerZodConverter } from '@libar-dev/zod-convex-core';
 *
 * // Register converter for custom Zod type
 * registerZodConverter('myCustomType', (schema, context) => {
 *   // Convert custom type to Convex validator
 *   return v.string(); // or whatever conversion logic
 * });
 * ```
 */
export {
  registerZodConverter,
  initializeConverters,
  getConverter,
  hasConverter,
} from './converters/index.js';
export type { ZodConverter, ConversionContext } from './converters/registry.js';

/**
 * Internal exports for use by other @libar-dev packages.
 *
 * These utilities are considered internal API and may change without notice.
 * External consumers should not rely on these exports.
 *
 * @internal
 */
export { zodInternals } from './utils/zodInternals.js';
/** @internal */
export { unwrapZodSchema } from './utils/unwrapZodSchema.js';

// Public types for conversion options and warnings
export type { ZodToConvexOptions, ConversionWarning } from './mapping.js';
