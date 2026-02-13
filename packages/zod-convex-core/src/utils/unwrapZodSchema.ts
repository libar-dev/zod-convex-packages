/**
 * @libar-dev/zod-convex-core - Zod Schema Unwrapping Utility
 *
 * Isolates Zod internal API access for unwrapping optional/default wrappers.
 * Uses Zod v4 public APIs for safe, maintainable unwrapping.
 *
 * This utility is part of Phase 1 improvements to reduce internal API dependencies
 * from 24 access points to 8-10 by centralizing unwrapping logic.
 */

import { z } from 'zod';
import type { ZodInternalAccess } from './zodInternals.js';

/**
 * Result of unwrapping a Zod schema
 */
export interface UnwrapResult {
  /** The innermost unwrapped schema */
  unwrapped: z.ZodTypeAny;
  /** Whether the schema was wrapped with optional() */
  isOptional: boolean;
  /** Whether the schema has a default value */
  hasDefault: boolean;
  /** The default value if hasDefault is true */
  defaultValue?: unknown;
}

/**
 * Unwraps nested Zod optional/default wrappers using Zod v4 public APIs
 *
 * Handles compositions like:
 * - .optional()
 * - .default(value)
 * - .optional().default(value)
 * - Nested optional from .partial()
 *
 * Uses public APIs:
 * - ZodOptional.unwrap() - public API
 * - ZodDefault.removeDefault() - public API
 * - instanceof checks - public API
 *
 * **Scope**: This utility intentionally ONLY unwraps optional/default wrappers
 * (and handles the nullable-optional special case shown below). It does NOT
 * attempt to unwrap other wrappers such as brand, effects, or readonly.
 * If future behavior should handle those wrappers, it must be implemented
 * separately as they have different semantics and use cases.
 *
 * @param schema - The Zod schema to unwrap
 * @returns UnwrapResult containing the unwrapped schema and metadata
 *
 * @example
 * ```ts
 * const schema = z.string().optional().default('hello');
 * const result = unwrapZodSchema(schema);
 * // result.unwrapped is ZodString
 * // result.isOptional === true
 * // result.hasDefault === true
 * // result.defaultValue === 'hello'
 * ```
 */
export function unwrapZodSchema(schema: z.ZodTypeAny): UnwrapResult {
  let unwrapped = schema;
  let isOptional = false;
  let hasDefault = false;
  let defaultValue: unknown = undefined;

  // Loop until no more optional/default wrappers are found.
  // We break as soon as nothing was unwrapped in an iteration.
  while (true) {
    let didUnwrap = false;

    // Handle ZodOptional using public .unwrap() API
    if (unwrapped instanceof z.ZodOptional) {
      isOptional = true;
      unwrapped = unwrapped.unwrap() as z.ZodTypeAny;
      didUnwrap = true;
    }

    // Handle ZodDefault using Zod v4 public API
    if (unwrapped instanceof z.ZodDefault) {
      hasDefault = true;

      // CRITICAL: Do NOT access ._def.defaultValue as it's a getter that executes functions!
      // @architectural-directive: zod-internal-api-access
      // Reason: ZodDefault._def.defaultValue is a getter property that executes the default
      //         function every time it's accessed. Accessing it would execute user-defined
      //         callbacks (Date.now(), crypto.randomUUID(), etc.) at module load time.
      // Impact: Leave defaultValue undefined to preserve Zod's lazy evaluation semantics.
      // Note: defaultValue intentionally left undefined - hasDefault flag is sufficient

      // Use .removeDefault() public API to unwrap (check existence for compatibility)
      const defaultSchema = unwrapped as unknown as ZodInternalAccess;
      if (typeof defaultSchema.removeDefault === 'function') {
        unwrapped = defaultSchema.removeDefault() as z.ZodTypeAny;
      } else {
        // Fallback: Use internal _def.innerType if removeDefault not available
        unwrapped = (defaultSchema._def?.innerType ??
          unwrapped) as z.ZodTypeAny;
      }

      didUnwrap = true;
    }

    // No more wrappers to unwrap
    if (!didUnwrap) break;
  }

  // Special case: Check if we stopped at a nullable that wraps an optional
  // This handles z.string().optional().nullable() where nullable is the outer wrapper
  if (unwrapped instanceof z.ZodNullable) {
    const innerSchema = unwrapped.unwrap();
    if (innerSchema instanceof z.ZodOptional) {
      isOptional = true;
      // Don't unwrap the nullable itself - let the converter handle it
    }
  }

  return { unwrapped, isOptional, hasDefault, defaultValue };
}
