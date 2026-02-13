/**
 * Converter Registry Infrastructure
 *
 * @module converters/registry
 *
 * This module provides the core registry system for modular Zod-to-Convex type converters.
 * Replaces the monolithic 514-line switch statement with a pluggable converter pattern.
 *
 * @architectural-directive: converter-registry-pattern
 * Reason: Modular, testable, and extensible converter system
 * Impact: Each type handler becomes an independent, testable unit
 *
 * Design Principles:
 * 1. Each converter is a pure function: (schema, context) => validator
 * 2. Context provides recursive conversion capability for nested types
 * 3. Registry allows dynamic converter registration for extensibility
 * 4. Type-safe lookup with undefined fallback for graceful handling
 *
 * @example Basic Converter Registration
 * ```typescript
 * import { registerZodConverter } from './registry.js';
 * import { v } from 'convex/values';
 *
 * registerZodConverter('string', (schema, context) => v.string());
 * ```
 *
 * @example Recursive Converter (Arrays)
 * ```typescript
 * registerZodConverter('array', (schema, context) => {
 *   const element = schema.element;
 *   return v.array(context.convert(element, `${context.location}[]`, context.depth + 1));
 * });
 * ```
 */

import type { z } from 'zod';
import type { GenericValidator } from 'convex/values';
import type { ZodToConvexOptions } from '../mapping.js';

/**
 * Conversion context passed to each converter function.
 *
 * Provides:
 * - Options: Configuration for conversion behavior
 * - Location: Current path in schema for error messages (e.g., 'user.address.street')
 * - Depth: Recursion depth for preventing infinite loops
 * - Convert: Recursive conversion function for nested schemas
 *
 * @example Using Context for Recursive Conversion
 * ```typescript
 * const arrayConverter: ZodConverter = (schema, context) => {
 *   const element = schema.element;
 *   // Use context.convert for recursive nested type conversion
 *   return v.array(context.convert(element, `${context.location}[]`, context.depth + 1));
 * };
 * ```
 */
export interface ConversionContext {
  /**
   * Configuration options for conversion behavior.
   * Controls features like strict mode, union handling, etc.
   */
  options?: ZodToConvexOptions;

  /**
   * Current location path in schema for error messages.
   * Format: 'field', 'parent.field', 'array[]', 'object.nested'
   * Used to generate helpful error messages showing where conversion failed.
   */
  location?: string;

  /**
   * Current recursion depth (starts at 0).
   * Used to prevent infinite recursion in circular schemas.
   * Most converters increment depth when recursing: context.depth + 1
   */
  depth: number;

  /**
   * Whether the original schema was wrapped with .optional().
   * Used by converters like nullable to properly handle optional(nullable(T)).
   */
  isOptional?: boolean;

  /**
   * Recursive conversion function for nested schemas.
   *
   * Call this to convert nested Zod schemas to Convex validators.
   * Automatically increments depth and appends to location path.
   *
   * @param schema - Zod schema to convert
   * @param location - Optional location override (defaults to parent location)
   * @param depth - Optional depth override (defaults to parent depth + 1)
   * @returns Convex validator for the nested schema
   *
   * @example Converting Array Elements
   * ```typescript
   * const element = schema.element;
   * const elementValidator = context.convert(element, `${context.location}[]`);
   * return v.array(elementValidator);
   * ```
   */
  convert: <Z extends z.ZodTypeAny>(
    schema: Z,
    location?: string,
    depth?: number
  ) => GenericValidator;
}

/**
 * Type converter function signature.
 *
 * Each converter receives:
 * - schema: The Zod schema to convert
 * - context: Conversion context with recursive conversion capability
 *
 * Returns: Convex GenericValidator for the schema
 *
 * @example Simple Primitive Converter
 * ```typescript
 * const stringConverter: ZodConverter = (schema, context) => v.string();
 * ```
 *
 * @example Complex Nested Converter
 * ```typescript
 * const objectConverter: ZodConverter = (schema, context) => {
 *   const shape = schema.shape;
 *   const fields: Record<string, GenericValidator> = {};
 *
 *   for (const [key, value] of Object.entries(shape)) {
 *     // Use context.convert for recursive conversion
 *     fields[key] = context.convert(value, `${context.location}.${key}`);
 *   }
 *
 *   return v.object(fields);
 * };
 * ```
 */
export type ZodConverter = (
  schema: z.ZodTypeAny,
  context: ConversionContext
) => GenericValidator;

/**
 * Internal converter registry storage.
 * Maps Zod type names to their converter functions.
 *
 * Private implementation detail - use public API functions instead:
 * - registerZodConverter() to add converters
 * - getConverter() to look up converters
 * - hasConverter() to check registration
 * - clearConverters() to reset registry (tests only)
 *
 * @future-consideration: If external registry access is needed, provide
 * read-only view (frozen copy or wrapper) to prevent external mutations.
 */
const converterRegistry = new Map<string, ZodConverter>();

/**
 * When true, suppresses the overwrite warning in registerZodConverter.
 * Used internally by initializeConverters() to avoid noisy warnings
 * during re-initialization after clearConverters().
 * @internal
 */
let _suppressOverwriteWarning = false;

/**
 * Controls whether registerZodConverter emits overwrite warnings.
 * Used by initializeConverters() to suppress warnings during bulk re-registration.
 * @internal
 */
export function _setSuppressOverwriteWarning(suppress: boolean): void {
  _suppressOverwriteWarning = suppress;
}

/**
 * Register a type converter for a Zod type name.
 *
 * Type names correspond to Zod's internal type identifiers:
 * - Primitives: 'string', 'number', 'bigint', 'boolean', 'date', 'null'
 * - Containers: 'array', 'object', 'record', 'tuple'
 * - Unions: 'union', 'discriminatedUnion'
 * - Modifiers: 'optional', 'nullable', 'default'
 * - Special: 'literal', 'enum', 'lazy', 'nan'
 *
 * @param typeName - Zod type name (e.g., 'string', 'array', 'object')
 * @param converter - Converter function for this type
 *
 * @example Registering Primitive Converter
 * ```typescript
 * registerZodConverter('string', (schema, context) => v.string());
 * ```
 *
 * @example Registering Nested Type Converter
 * ```typescript
 * registerZodConverter('array', (schema, context) => {
 *   const element = schema.element;
 *   return v.array(context.convert(element, `${context.location}[]`));
 * });
 * ```
 */
export function registerZodConverter(
  typeName: string,
  converter: ZodConverter
): void {
  if (converterRegistry.has(typeName) && !_suppressOverwriteWarning) {
    console.warn(
      `[zod-convex-core] Overwriting converter for type "${typeName}"`
    );
  }
  converterRegistry.set(typeName, converter);
}

/**
 * Get converter function for a Zod type name.
 *
 * Returns undefined if no converter is registered for this type.
 * Use hasConverter() first if you need to check existence.
 *
 * @param typeName - Zod type name to look up
 * @returns Converter function or undefined if not registered
 *
 * @example Looking Up Converter
 * ```typescript
 * const converter = getConverter('string');
 * if (converter) {
 *   const validator = converter(schema, context);
 * }
 * ```
 *
 * @example With Fallback
 * ```typescript
 * const converter = getConverter(typeName);
 * if (!converter) {
 *   throw new Error(`No converter for type: ${typeName}`);
 * }
 * ```
 */
export function getConverter(typeName: string): ZodConverter | undefined {
  return converterRegistry.get(typeName);
}

/**
 * Check if a converter is registered for a type name.
 *
 * More efficient than getConverter() when you only need existence check.
 *
 * @param typeName - Zod type name to check
 * @returns true if converter is registered, false otherwise
 *
 * @example Checking Before Conversion
 * ```typescript
 * if (hasConverter('customType')) {
 *   const converter = getConverter('customType')!;
 *   return converter(schema, context);
 * } else {
 *   // Fallback to default handling
 *   return v.any();
 * }
 * ```
 */
export function hasConverter(typeName: string): boolean {
  return converterRegistry.has(typeName);
}

/**
 * Clear all registered converters.
 *
 * **Testing utility only** - NOT for production use.
 *
 * Resets the registry to empty state. Useful for test isolation
 * to prevent converters from one test affecting another.
 *
 * @internal
 *
 * @example Test Setup/Teardown
 * ```typescript
 * import { describe, it, beforeEach } from 'vitest';
 * import { clearConverters, registerZodConverter } from './registry.js';
 *
 * describe('Converter Tests', () => {
 *   beforeEach(() => {
 *     clearConverters(); // Clean slate for each test
 *   });
 *
 *   it('should convert custom type', () => {
 *     registerZodConverter('customType', customConverter);
 *     // Test with clean registry
 *   });
 * });
 * ```
 */
export function clearConverters(): void {
  if (
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV === 'production'
  ) {
    console.warn(
      '[zod-convex-core] clearConverters() called in production - this should only be used in tests'
    );
  }
  converterRegistry.clear();
}
