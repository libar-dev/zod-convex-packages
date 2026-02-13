/**
 * Converter Utilities
 *
 * @module converters/utils
 *
 * Shared utility functions for Zod to Convex converters.
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Centralized utilities reduce code duplication across converters
 * Impact: Consistent union building and error handling
 */

import { v, type GenericValidator } from 'convex/values';

/**
 * Build a Convex union validator from an array of validators.
 *
 * Handles edge cases for union creation:
 * - Empty array: returns v.any()
 * - Single validator: returns the validator directly (unwrapped)
 * - Two or more: returns v.union(first, second, ...rest)
 *
 * @param validators - Array of Convex validators to combine
 * @param errorContext - Optional context for error messages (e.g., "enum", "union")
 * @returns Convex validator (union, single, or v.any())
 *
 * @example Standard Union
 * ```typescript
 * const result = buildUnion([v.string(), v.number()]);
 * // Returns: v.union(v.string(), v.number())
 * ```
 *
 * @example Single Validator (Unwrapped)
 * ```typescript
 * const result = buildUnion([v.string()]);
 * // Returns: v.string()
 * ```
 *
 * @example Empty Array
 * ```typescript
 * const result = buildUnion([]);
 * // Returns: v.any()
 * ```
 *
 * @see {@link unionConverter}
 * @see {@link discriminatedUnionConverter}
 * @see {@link enumConverter}
 */
export function buildUnion(
  validators: GenericValidator[],
  errorContext?: string
): GenericValidator {
  if (validators.length === 0) {
    return v.any();
  }

  if (validators.length === 1) {
    const [single] = validators;
    if (!single) {
      throw new Error(
        `${errorContext ?? 'buildUnion'}: Array with length 1 has no first element`
      );
    }
    return single;
  }

  // Two or more validators
  const [first, second, ...rest] = validators;
  if (!first || !second) {
    throw new Error(
      `${errorContext ?? 'Union'} requires at least 2 options`
    );
  }
  return v.union(first, second, ...rest);
}
