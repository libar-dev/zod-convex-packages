/**
 * Shared Conversion Utilities
 *
 * @module shared/conversion
 *
 * Provides centralized utilities for Convex-safe value conversion.
 * Used by wrappers, custom builders, and internal custom builders.
 */

import { toConvexJS, type ConvexEncoded } from '@libar-dev/zod-convex-codecs';

/**
 * Type-safe wrapper for toConvexJS that accurately reflects the transformation.
 *
 * This function converts values to Convex-safe format. The return type
 * correctly reflects the actual transformation (e.g., Date -> number).
 *
 * @param value - The value to convert to Convex-safe format
 * @returns The converted value with accurate ConvexEncoded type
 *
 * @example
 * ```typescript
 * const date = new Date();
 * const timestamp = toConvexJSSafe(date); // Returns number (timestamp)
 *
 * const obj = { createdAt: new Date(), name: 'test' };
 * const encoded = toConvexJSSafe(obj); // Returns { createdAt: number, name: string }
 * ```
 */
export function toConvexJSSafe<T>(value: T): ConvexEncoded<T> {
  return toConvexJS(value);
}
