/**
 * @libar-dev/zod-convex-core - Error Types
 *
 * Branded error type system for type-safe error creation and handling.
 * Provides structured, consistent error objects throughout the conversion pipeline.
 *
 * @module types/errors
 * @public
 */

import type { ValidatorPath } from './branded.js';

/**
 * Error codes for conversion warnings and errors.
 *
 * Each code represents a specific category of conversion issue:
 * - UNSUPPORTED_TYPE: Zod type has no Convex equivalent
 * - FALLBACK_TO_ANY: Unrecognized type falls back to v.any()
 * - INTERNAL_API_ACCESS: Using Zod internal APIs for conversion
 * - DEPTH_LIMIT_WARNING: Approaching maximum recursion depth
 * - DEPTH_LIMIT_EXCEEDED: Maximum recursion depth exceeded
 *
 * @public
 */
export type ConversionErrorCode =
  | 'UNSUPPORTED_TYPE'
  | 'FALLBACK_TO_ANY'
  | 'INTERNAL_API_ACCESS'
  | 'DEPTH_LIMIT_WARNING'
  | 'DEPTH_LIMIT_EXCEEDED';

/**
 * Branded conversion error with structured information.
 *
 * Used throughout the conversion pipeline to report issues with consistent
 * structure. The brand prevents mixing with other object types.
 *
 * @example Error Creation
 * ```typescript
 * const error = createConversionError('UNSUPPORTED_TYPE', {
 *   message: 'z.refine() has no Convex equivalent',
 *   zodType: 'refine',
 *   location: asValidatorPath('user.email')
 * });
 * ```
 *
 * @public
 */
export type ConversionError = {
  __brand: 'ConversionError';
  code: ConversionErrorCode;
  message: string;
  zodType: string;
  location?: ValidatorPath;
  depth?: number;
};

/**
 * Create a branded ConversionError with type safety.
 *
 * Factory function ensures consistent error structure and prevents
 * manual object creation that might miss required fields.
 *
 * @param code - Error code categorizing the issue
 * @param params - Error details (message, zodType, optional location/depth)
 * @returns Branded ConversionError object
 *
 * @example Basic Error
 * ```typescript
 * const error = createConversionError('UNSUPPORTED_TYPE', {
 *   message: 'ZodIntersection cannot be properly converted',
 *   zodType: 'intersection',
 * });
 * ```
 *
 * @example Error with Location
 * ```typescript
 * const error = createConversionError('DEPTH_LIMIT_EXCEEDED', {
 *   message: 'Maximum depth (16) exceeded',
 *   zodType: 'object',
 *   location: asValidatorPath('user.nested.deeply.value'),
 *   depth: 17
 * });
 * ```
 *
 * @public
 */
export const createConversionError = (
  code: ConversionErrorCode,
  params: Omit<ConversionError, '__brand' | 'code'>
): ConversionError => ({
  __brand: 'ConversionError' as const,
  code,
  ...params,
});

/**
 * Type guard to check if value is a ConversionError.
 *
 * Useful for error handling and type narrowing in catch blocks.
 *
 * @param value - Value to check
 * @returns true if value is a ConversionError
 *
 * @example Type Guard Usage
 * ```typescript
 * try {
 *   zodToConvex(schema);
 * } catch (err) {
 *   if (isConversionError(err)) {
 *     console.error(`Conversion failed: ${err.code} - ${err.message}`);
 *   }
 * }
 * ```
 *
 * @public
 */
export const isConversionError = (value: unknown): value is ConversionError => {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__brand' in value &&
    value.__brand === 'ConversionError' &&
    'code' in value &&
    'message' in value &&
    'zodType' in value
  );
};

/**
 * Convert ConversionError to plain object for serialization.
 *
 * Useful for logging, error responses, and debugging. Removes the brand
 * to create a JSON-serializable object.
 *
 * @param error - ConversionError to serialize
 * @returns Plain object representation
 *
 * @example Serialization
 * ```typescript
 * const error = createConversionError('FALLBACK_TO_ANY', {...});
 * const json = serializeConversionError(error);
 * console.log(JSON.stringify(json, null, 2));
 * ```
 *
 * @public
 */
export const serializeConversionError = (
  error: ConversionError
): Omit<ConversionError, '__brand'> => {
  return {
    code: error.code,
    message: error.message,
    zodType: error.zodType,
    ...(error.location !== undefined && { location: error.location }),
    ...(error.depth !== undefined && { depth: error.depth }),
  };
};
