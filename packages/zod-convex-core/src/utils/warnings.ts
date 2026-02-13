/**
 * Warning Emission Utilities
 *
 * @module utils/warnings
 *
 * This module provides utilities for emitting conversion warnings during
 * the Zod to Convex schema conversion process.
 *
 * @architectural-directive: converter-warning-system
 * Reason: Centralized warning emission for all converters
 * Impact: Consistent warning handling and location tracking across converters
 *
 * Design Principles:
 * 1. Warnings include location tracking from conversion context
 * 2. Warnings only emitted if onWarning callback is configured
 * 3. Helper simplifies warning emission in all converters
 *
 * @example Emitting Warning in Converter
 * ```typescript
 * import { emitWarning } from '../utils/warnings.js';
 *
 * export const myConverter: ZodConverter = (schema, context) => {
 *   emitWarning(context, {
 *     type: 'unsupported_type',
 *     message: 'This type is not supported',
 *     zodType: 'custom'
 *   });
 * };
 * ```
 */

import type { ConversionContext } from '../converters/registry.js';
import type { ConversionWarning } from '../mapping.js';

/**
 * Emit a conversion warning through the context options.
 *
 * Helper function to emit warnings with proper location tracking.
 * Warnings are only emitted if the onWarning callback is configured.
 *
 * @param context - Conversion context with options
 * @param warning - Warning data without location (location added from context)
 *
 * @remarks
 * - Location is automatically added from context if available
 * - Warning is only emitted if context.options.onWarning is configured
 * - Used by all converters for consistent warning behavior
 *
 * @example Emitting Unsupported Type Warning
 * ```typescript
 * emitWarning(context, {
 *   type: 'unsupported_type',
 *   message: 'z.literal(undefined) has no Convex equivalent',
 *   zodType: 'literal(undefined)'
 * });
 * ```
 *
 * @example Emitting Unregistered Transform Warning
 * ```typescript
 * emitWarning(context, {
 *   type: 'unsupported_type',
 *   message: 'transform type has no registered codec',
 *   zodType: 'transform'
 * });
 * ```
 *
 * @see {@link ConversionContext}
 * @see {@link ConversionWarning}
 */
export function emitWarning(
  context: ConversionContext,
  warning: Omit<ConversionWarning, 'location'> & { location?: string }
): void {
  const fullWarning: ConversionWarning = {
    ...warning,
    ...(context.location !== undefined && { location: context.location }),
  };
  if (context.options?.onWarning) {
    context.options.onWarning(fullWarning);
  }
}
