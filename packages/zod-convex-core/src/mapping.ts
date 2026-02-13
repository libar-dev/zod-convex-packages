/**
 * @libar-dev/zod-convex-core - Core Conversion Engine
 *
 * Core Zod to Convex validator conversion with proper optional/nullable semantics.
 * Main conversion functions and type mapping implementation.
 *
 * @architectural-directive: validation-at-boundary
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This library file uses type-level `any` in generic constraints
 * and Zod internal API access for schema introspection.
 *
 * This is a library conversion function that transforms Zod schemas to Convex validators.
 * The conversion itself IS the validation mechanism. Input schemas are validated by
 * TypeScript (must be ZodTypeAny), output is validated by Convex runtime.
 *
 * TWO DISTINCT PATTERNS:
 *
 * 1. TYPE-LEVEL `any` (Generic Constraints - Compile-time only):
 *    - `{ [key: string]: any }` in type definitions (lines 376, 386)
 *    - `T[K] extends z.ZodOptional<any>` in conditional types (lines 389-395)
 *    - These are erased during compilation, NEVER exist at runtime
 *    - Enable flexible generic programming for schema conversion
 *
 * 2. ZOD INTERNAL API ACCESS (Runtime - Introspection):
 *    - `.def.type` for type discrimination (lines 571, 607)
 *    - `.element`, `.options`, `.value` for schema properties
 *    - `._def.valueType` for ZodRecord internal structure
 *    - Marked with `@architectural-directive: zod-internal-api-access` at each site
 *    - Required because Zod doesn't export types for these internal properties
 *
 * SAFETY GUARANTEES:
 * - Runtime values use `unknown` type (defaultValue, recordDefaultValue)
 * - Function boundaries have explicit return types
 * - Type-level `any` never impacts runtime behavior
 * - All conversions validated through Zod's type system
 *
 * See docs/patterns/architecturalDirectives.md for complete directive documentation.
 */

import { registryHelpers } from '@libar-dev/zod-convex-ids';
import {
  type GenericId,
  type GenericValidator,
  type PropertyValidators,
  type VAny,
  type VArray,
  type VBoolean,
  type VFloat64,
  type VId,
  type VInt64,
  type VLiteral,
  type VNull,
  type VObject,
  type VOptional,
  type VRecord,
  type VString,
  type VUnion,
  v,
} from 'convex/values';
import { z } from 'zod';
import { unwrapZodSchema } from './utils/unwrapZodSchema.js';
import { zodInternals } from './utils/zodInternals.js';
import {
  initializeConverters,
  getConverter,
  hasConverter,
} from './converters/index.js';
import type { ConversionContext } from './converters/registry.js';
import { buildUnion } from './converters/utils.js';

/**
 * Memory instrumentation for Phase 0 optimization analysis.
 * Note: Memory logging disabled - process.env unavailable during schema evaluation.
 */

/**
 * Warning emitted when zodToConvex encounters unsupported types or edge cases
 */
export interface ConversionWarning {
  type:
    | 'unsupported_type'
    | 'fallback_to_any'
    | 'internal_api_access'
    | 'depth_limit_warning'
    | 'depth_limit_exceeded';
  message: string;
  zodType: string;
  location?: string;
  depth?: number;
}

/**
 * Default maximum recursion depth for schema conversion.
 *
 * Guards against pathological schemas that could cause:
 * - Slow TypeScript type checking
 * - Memory exhaustion during codegen
 * - Exceeding Convex's 64MB initialization limit
 *
 * @see ZodToConvexOptions.maxDepth
 */
export const DEFAULT_MAX_DEPTH = 16;

/**
 * Options for zodToConvex conversion
 */
export interface ZodToConvexOptions {
  /**
   * Callback invoked when conversion warnings occur.
   * Use this to log unsupported types or debug conversion issues.
   */
  onWarning?: (warning: ConversionWarning) => void;

  /**
   * Maximum recursion depth for schema conversion.
   *
   * Guards against pathological schemas that could cause:
   * - Slow TypeScript type checking
   * - Memory exhaustion during codegen
   * - Exceeding Convex's 64MB initialization limit
   *
   * Warnings are emitted at 80% of maxDepth for early detection.
   * Conversion short-circuits to v.any() when maxDepth is exceeded.
   *
   * @default DEFAULT_MAX_DEPTH (16)
   * @recommended 12-16 for most use cases
   */
  maxDepth?: number;
}

// Check if a type has the _tableName property added by zid()
type IsZid<_T> = _T extends { _tableName: string } ? true : false;

// Extract table name from zid type (via _tableName property)
type ExtractTableName<_T> = _T extends { _tableName: infer TableName }
  ? TableName
  : never;

export type ZodValidator = Record<string, z.ZodTypeAny>;

// Helper to check if a schema is a Zid - metadata access from external registry
function isZid(schema: z.ZodType): boolean {
  // Check our metadata registry for ConvexId marker
  const metadata = registryHelpers.getMetadata(schema);
  return (
    metadata?.isConvexId === true &&
    typeof metadata?.tableName === 'string' &&
    metadata.tableName.length > 0
  );
}

// Initialize converter registry (called at module load time)
initializeConverters();

// Helper type to convert optional types to union with null for container elements
// This ensures we never produce VOptional which has "optional" constraint
type ConvexValidatorFromZodRequired<Z extends z.ZodTypeAny> =
  Z extends z.ZodOptional<infer T extends z.ZodTypeAny>
    ? VUnion<
        z.infer<T> | null,
        [ConvexValidatorFromZodBase<T>, VNull<null, 'required'>],
        'required'
      >
    : ConvexValidatorFromZodBase<Z>;

// Base type mapper that never produces VOptional
type ConvexValidatorFromZodBase<Z extends z.ZodTypeAny> =
  // Check for zid types first (by _tableName property)
  IsZid<Z> extends true
    ? ExtractTableName<Z> extends infer TableName extends string
      ? VId<GenericId<TableName>, 'required'>
      : VAny<'required'>
    : Z extends z.ZodString
      ? VString<z.infer<Z>, 'required'>
      : Z extends z.ZodNumber
        ? VFloat64<z.infer<Z>, 'required'>
        : Z extends z.ZodDate
          ? VFloat64<number, 'required'>
          : Z extends z.ZodBigInt
            ? VInt64<z.infer<Z>, 'required'>
            : Z extends z.ZodBoolean
              ? VBoolean<z.infer<Z>, 'required'>
              : Z extends z.ZodNull
                ? VNull<null, 'required'>
                : Z extends z.ZodArray<infer T extends z.ZodTypeAny>
                  ? VArray<
                      z.infer<Z>,
                      ConvexValidatorFromZodRequired<T>,
                      'required'
                    >
                  : Z extends z.ZodObject<infer T>
                    ? VObject<
                        z.infer<Z>,
                        ConvexValidatorFromZodFieldsAuto<T>,
                        'required',
                        string
                      >
                    : Z extends z.ZodUnion<infer T>
                      ? T extends readonly [
                          z.ZodTypeAny,
                          z.ZodTypeAny,
                          ...z.ZodTypeAny[],
                        ]
                        ? VUnion<
                            z.infer<Z>,
                            [
                              ConvexValidatorFromZodRequired<T[0]>,
                              ConvexValidatorFromZodRequired<T[1]>,
                              ...Array<
                                ConvexValidatorFromZodRequired<T[number]>
                              >,
                            ],
                            'required'
                          >
                        : never
                      : Z extends z.ZodLiteral<infer T>
                        ? VLiteral<T, 'required'>
                        : Z extends z.ZodEnum<infer T>
                          ? T extends readonly [string, ...string[]]
                            ? T['length'] extends 1
                              ? VLiteral<T[0], 'required'>
                              : T['length'] extends 2
                                ? VUnion<
                                    T[number],
                                    [
                                      VLiteral<T[0], 'required'>,
                                      VLiteral<T[1], 'required'>,
                                    ],
                                    'required'
                                  >
                                : VUnion<
                                    T[number],
                                    [
                                      VLiteral<T[0], 'required'>,
                                      VLiteral<T[1], 'required'>,
                                      ...Array<VLiteral<T[number], 'required'>>,
                                    ],
                                    'required'
                                  >
                            : never
                          : Z extends z.ZodRecord<
                                z.ZodString,
                                infer V extends z.ZodTypeAny
                              >
                            ? VRecord<
                                Record<string, z.infer<V>>,
                                VString<string, 'required'>,
                                ConvexValidatorFromZodRequired<V>,
                                'required',
                                string
                              >
                            : Z extends z.ZodNullable<
                                  infer Inner extends z.ZodTypeAny
                                >
                              ? Inner extends z.ZodOptional<
                                  infer InnerInner extends z.ZodTypeAny
                                >
                                ? VOptional<
                                    VUnion<
                                      z.infer<InnerInner> | null,
                                      [
                                        ConvexValidatorFromZodBase<InnerInner>,
                                        VNull<null, 'required'>,
                                      ],
                                      'required'
                                    >
                                  >
                                : VUnion<
                                    z.infer<Inner> | null,
                                    [
                                      ConvexValidatorFromZodBase<Inner>,
                                      VNull<null, 'required'>,
                                    ],
                                    'required'
                                  >
                              : Z extends z.ZodAny
                                ? VAny<'required'>
                                : Z extends z.ZodUnknown
                                  ? VAny<'required'>
                                  : VAny<'required'>;

// Main type mapper with constraint system
export type ConvexValidatorFromZod<
  Z extends z.ZodTypeAny,
  Constraint extends 'required' | 'optional' = 'required',
> = Z extends z.ZodAny
  ? VAny<'required'>
  : Z extends z.ZodUnknown
    ? VAny<'required'>
    : Z extends z.ZodDefault<infer T extends z.ZodTypeAny>
      ? ConvexValidatorFromZod<T, Constraint>
      : Z extends z.ZodOptional<infer T extends z.ZodTypeAny>
        ? T extends z.ZodNullable<infer Inner extends z.ZodTypeAny>
          ? VOptional<
              VUnion<
                z.infer<Inner> | null,
                [
                  ConvexValidatorFromZod<Inner, 'required'>,
                  VNull<null, 'required'>,
                ],
                'required'
              >
            >
          : Constraint extends 'required'
            ? VUnion<
                z.infer<T> | null,
                [
                  ConvexValidatorFromZod<T, 'required'>,
                  VNull<null, 'required'>,
                ],
                'required'
              >
            : VOptional<ConvexValidatorFromZod<T, 'required'>>
        : Z extends z.ZodNullable<infer T extends z.ZodTypeAny>
          ? VUnion<
              z.infer<T> | null,
              [ConvexValidatorFromZod<T, 'required'>, VNull<null, 'required'>],
              Constraint
            >
          : IsZid<Z> extends true
            ? ExtractTableName<Z> extends infer TableName extends string
              ? VId<GenericId<TableName>, Constraint>
              : VAny<'required'>
            : Z extends z.ZodString
              ? VString<z.infer<Z>, Constraint>
              : Z extends z.ZodNumber
                ? VFloat64<z.infer<Z>, Constraint>
                : Z extends z.ZodDate
                  ? VFloat64<number, Constraint>
                  : Z extends z.ZodBigInt
                    ? VInt64<z.infer<Z>, Constraint>
                    : Z extends z.ZodBoolean
                      ? VBoolean<z.infer<Z>, Constraint>
                      : Z extends z.ZodNull
                        ? VNull<null, Constraint>
                        : Z extends z.ZodArray<infer T extends z.ZodTypeAny>
                          ? VArray<
                              z.infer<Z>,
                              ConvexValidatorFromZodRequired<T>,
                              Constraint
                            >
                          : Z extends z.ZodObject<infer T>
                            ? VObject<
                                z.infer<Z>,
                                ConvexValidatorFromZodFields<T, 'required'>,
                                Constraint,
                                string
                              >
                            : Z extends z.ZodUnion<infer T>
                              ? T extends readonly [
                                  z.ZodTypeAny,
                                  z.ZodTypeAny,
                                  ...z.ZodTypeAny[],
                                ]
                                ? VUnion<
                                    z.infer<Z>,
                                    [
                                      ConvexValidatorFromZodRequired<T[0]>,
                                      ConvexValidatorFromZodRequired<T[1]>,
                                      ...Array<
                                        ConvexValidatorFromZodRequired<
                                          T[number]
                                        >
                                      >,
                                    ],
                                    Constraint
                                  >
                                : never
                              : Z extends z.ZodLiteral<infer T>
                                ? VLiteral<T, Constraint>
                                : Z extends z.ZodEnum<infer T>
                                  ? T extends readonly [string, ...string[]]
                                    ? T['length'] extends 1
                                      ? VLiteral<T[0], Constraint>
                                      : T['length'] extends 2
                                        ? VUnion<
                                            T[number],
                                            [
                                              VLiteral<T[0], 'required'>,
                                              VLiteral<T[1], 'required'>,
                                            ],
                                            Constraint
                                          >
                                        : VUnion<
                                            T[number],
                                            [
                                              VLiteral<T[0], 'required'>,
                                              VLiteral<T[1], 'required'>,
                                              ...Array<
                                                VLiteral<T[number], 'required'>
                                              >,
                                            ],
                                            Constraint
                                          >
                                    : never
                                  : Z extends z.ZodRecord<
                                        z.ZodString,
                                        infer V extends z.ZodTypeAny
                                      >
                                    ? VRecord<
                                        Record<string, z.infer<V>>,
                                        VString<string, 'required'>,
                                        ConvexValidatorFromZodRequired<V>,
                                        Constraint,
                                        string
                                      >
                                    : VAny<'required'>;

// @architectural-directive: library-generic-constraint
// Type-level any for flexible object shapes - compile-time only, erased during compilation
type ConvexValidatorFromZodFields<
  T extends { [key: string]: any },
  Constraint extends 'required' | 'optional' = 'required',
> = {
  [K in keyof T]: T[K] extends z.ZodTypeAny
    ? ConvexValidatorFromZod<T[K], Constraint>
    : VAny<'required'>;
};

// @architectural-directive: library-generic-constraint
// Auto-detect optional fields and apply appropriate constraints
// Type-level any for flexible object shapes and conditional types - compile-time only
export type ConvexValidatorFromZodFieldsAuto<T extends { [key: string]: any }> =
  {
    // @architectural-directive: library-generic-constraint - Type-level any in conditional types
    // Type-level any in conditional types for generic pattern matching (compile-time only)
    [K in keyof T]: T[K] extends z.ZodOptional<any>
      ? ConvexValidatorFromZod<T[K], 'optional'>
      : T[K] extends z.ZodDefault<any>
        ? ConvexValidatorFromZod<T[K], 'optional'>
        : T[K] extends z.ZodNullable<any>
          ? ConvexValidatorFromZod<T[K], 'required'>
          : // @architectural-directive: library-generic-constraint
            T[K] extends z.ZodEnum<any>
            ? ConvexValidatorFromZod<T[K], 'required'>
            : T[K] extends z.ZodTypeAny
              ? ConvexValidatorFromZod<T[K], 'required'>
              : VAny<'required'>;
  };

/**
 * Create a Convex union validator from an array of validators.
 *
 * Handles edge cases like empty arrays and single-element unions by returning
 * appropriate validators. Filters out null/undefined members before creating
 * the union. Convex unions require at least 2 members, so this helper normalizes
 * edge cases.
 *
 * @param members - Array of Convex validators to combine into a union
 * @returns A Convex union validator, single validator, or v.any()
 *
 * @example Empty or Single Member
 * ```typescript
 * makeUnion([]);              // Returns v.any()
 * makeUnion([v.string()]);    // Returns v.string()
 * ```
 *
 * @example Multiple Members
 * ```typescript
 * const validator = makeUnion([
 *   v.string(),
 *   v.number(),
 *   v.boolean()
 * ]);
 * // Returns v.union(v.string(), v.number(), v.boolean())
 * ```
 *
 * @example With Null Members (filtered)
 * ```typescript
 * makeUnion([v.string(), null, undefined, v.number()]);
 * // Returns v.union(v.string(), v.number())
 * ```
 *
 * @remarks
 * - Filters out falsy values (null, undefined, false, 0)
 * - Returns v.any() for empty arrays
 * - Returns the validator directly for single-element arrays
 * - Used internally by zodToConvex for enum and union conversion
 *
 * @internal
 */
export function makeUnion(members: GenericValidator[]): GenericValidator {
  const nonNull = members.filter(Boolean) as GenericValidator[];
  return buildUnion(nonNull);
}

/**
 * Extract the shape (field definitions) from a Zod object schema.
 *
 * Uses Zod's public `.shape` property to access object field definitions.
 * Falls back to empty object for non-object schemas or malformed schemas.
 * This helper provides safe shape extraction without relying on internal `_def`.
 *
 * @param obj - Zod schema to extract shape from (typically ZodObject)
 * @returns Record mapping field names to Zod validators, or empty object
 *
 * @example Basic Object Shape
 * ```typescript
 * const UserSchema = z.object({
 *   name: z.string(),
 *   age: z.number(),
 * });
 *
 * const shape = getObjectShape(UserSchema);
 * // { name: ZodString, age: ZodNumber }
 * ```
 *
 * @example Non-Object Schema
 * ```typescript
 * getObjectShape(z.string()); // Returns {}
 * getObjectShape(z.array(z.string())); // Returns {}
 * ```
 *
 * @remarks
 * - Only works with ZodObject schemas
 * - Returns empty object for non-object schemas
 * - Uses public API only (no internal `_def` access)
 * - Fallback handles edge cases where shape property exists but schema isn't ZodObject
 *
 * @internal
 */
export function getObjectShape(obj: unknown): Record<string, z.ZodTypeAny> {
  // Use public API .shape property for ZodObject
  if (obj instanceof z.ZodObject) {
    return obj.shape as Record<string, z.ZodTypeAny>;
  }
  // Fallback for edge cases
  if (
    obj &&
    typeof obj === 'object' &&
    'shape' in obj &&
    typeof obj.shape === 'object' &&
    obj.shape !== null
  ) {
    return obj.shape as Record<string, z.ZodTypeAny>;
  }
  return {};
}

/**
 * Emit a warning through options callback.
 *
 * This is the options-based variant for use in top-level conversion before
 * a ConversionContext exists. For converter implementations, use the
 * context-based {@link utils/warnings.emitWarning} instead.
 *
 * @internal
 */
function emitWarning(
  options: ZodToConvexOptions | undefined,
  warning: ConversionWarning
): void {
  if (options?.onWarning) {
    options.onWarning(warning);
  }
}

// Internal conversion function using ZodType with def.type detection
/**
 * Internal conversion with recursive memoization.
 *
 * **Performance Optimization**: Uses WeakMap-based caching to eliminate redundant
 * conversions when the same Zod schema instance is encountered multiple times.
 * Expected 20-50% speedup for schemas with repeated structures.
 *
 * **Cache Scope**: Each top-level zodToConvex() call creates a fresh cache,
 * ensuring scope isolation and deterministic behavior.
 *
 * **Cache Benefits**:
 * - Large unions with shared schemas (convert once, reuse N times)
 * - Nested arrays with repeated element types
 * - Discriminated unions with common nested structures
 * - Record values with shared value schemas
 *
 * @internal
 */
function zodToConvexInternal<Z extends z.ZodTypeAny>(
  zodValidator: Z,
  options?: ZodToConvexOptions,
  location?: string,
  depth = 0,
  cache: WeakMap<z.ZodTypeAny, GenericValidator> = new WeakMap()
): ConvexValidatorFromZod<Z, 'required'> {
  // Unwrap optional/default wrappers using centralized helper
  const unwrapResult = unwrapZodSchema(zodValidator);
  let actualValidator = unwrapResult.unwrapped as Z;
  let isOptional = unwrapResult.isOptional;
  let hasDefault = unwrapResult.hasDefault;

  // Check cache BEFORE depth checks (cache hits should be fast-path)
  // Cache lookup uses actualValidator (unwrapped) to ensure consistent cache keys
  const cached = cache.get(actualValidator);
  if (cached) {
    // Cache HIT: Return cached validator directly
    // Apply optional/default wrapping if needed (these are call-site specific)
    const finalCached = isOptional || hasDefault ? v.optional(cached) : cached;

    return finalCached as ConvexValidatorFromZod<Z, 'required'>;
  }

  // Depth limit enforcement
  const maxDepth = options?.maxDepth ?? DEFAULT_MAX_DEPTH;
  const defType = zodInternals.getTypeName(actualValidator) || 'unknown';

  // Warn at 80% threshold (early warning system)
  if (depth >= Math.floor(maxDepth * 0.8)) {
    emitWarning(options, {
      type: 'depth_limit_warning',
      message: `Approaching recursion depth limit (${depth}/${maxDepth}) - consider simplifying schema or increasing maxDepth`,
      zodType: defType,
      ...(location !== undefined && { location }),
      depth,
    });
  }

  // Short-circuit at max depth (DON'T cache v.any() fallbacks - they're temporary failures)
  if (depth >= maxDepth) {
    emitWarning(options, {
      type: 'depth_limit_exceeded',
      message: `Maximum recursion depth (${maxDepth}) exceeded - falling back to v.any()`,
      zodType: defType,
      ...(location !== undefined && { location }),
      depth,
    });
    // @architectural-directive: schema-compatibility
    // Depth limit exceeded - fallback to v.any() prevents stack overflow
    return v.any() as ConvexValidatorFromZod<Z, 'required'>;
  }

  let convexValidator: GenericValidator;

  // Check for Zid first (special case)
  if (isZid(actualValidator)) {
    const metadata = registryHelpers.getMetadata(actualValidator);
    const tableName = metadata?.tableName || 'unknown';
    convexValidator = v.id(tableName);
  } else {
    // Get type name for registry lookup
    const registryDefType = zodInternals.getTypeName(actualValidator);

    // Create conversion context for recursive conversion
    // CRITICAL: Pass cache to recursive calls to enable memoization across entire conversion tree
    const context: ConversionContext = {
      ...(options !== undefined && { options }),
      ...(location !== undefined && { location }),
      depth,
      isOptional,
      convert: (schema, loc, d) =>
        zodToConvexInternal(schema, options, loc, d ?? depth + 1, cache),
    };

    // Lookup converter in registry
    const converter = getConverter(registryDefType || '');

    if (converter) {
      // Use registered converter
      convexValidator = converter(actualValidator, context);
    } else {
      // Fallback for unknown types
      emitWarning(options, {
        type: 'fallback_to_any',
        message: `Unrecognized Zod type "${registryDefType || 'unknown'}" will fall back to v.any()`,
        zodType: registryDefType || 'unknown',
        ...(location !== undefined && { location }),
      });
      // @architectural-directive: schema-compatibility
      // Unknown type fallback - extensibility for future Zod types
      convexValidator = v.any();
    }
  }

  // Store in cache BEFORE applying optional/default wrappers
  // Cache the base validator (without optional/default) for maximum reuse
  // DON'T cache v.any() results (neither intentional z.any()/z.unknown() nor fallbacks):
  // - v.any() creation is trivial (no performance benefit from caching)
  // - Prevents caching fallbacks from depth limits, unknown types, transforms without codecs
  // - Simpler mental model: "v.any() is never cached"
  // Use .kind property check (NOT reference equality: v.any() creates new instances)
  if (convexValidator.kind !== 'any') {
    cache.set(actualValidator, convexValidator);
  }

  // For optional or default fields, always use v.optional()
  const finalValidator =
    isOptional || hasDefault ? v.optional(convexValidator) : convexValidator;

  return finalValidator as ConvexValidatorFromZod<Z, 'required'>;
}

/**
 * Convert a Zod schema to a Convex validator (RECOMMENDED DEFAULT).
 *
 * This is the main entry point and recommended function for converting Zod schemas
 * to Convex validators. It intelligently handles both ZodObject schemas and plain
 * objects containing Zod validators.
 *
 * Uses const type parameters to preserve literal types through the conversion pipeline,
 * enabling better autocomplete and stricter type checking for discriminated unions.
 *
 * Use this function for:
 * - Mutation/Query/Action arguments
 * - Simple table definitions
 * - Any standard Zod-to-Convex conversion needs
 *
 * Only use zodToConvexFields() when you need to spread fields into a larger object
 * (typically for hybrid tables combining Zod fields with native Convex validators).
 *
 * @template Z - The Zod schema or validator type (const-inferred for literal preservation)
 * @param zod - Zod schema or object of Zod schemas to convert
 * @param options - Optional conversion options including warning callback
 * @returns Convex validator matching the Zod schema structure
 *
 * @example Basic Usage (Recommended Pattern)
 * ```typescript
 * const UserSchema = z.object({
 *   name: z.string(),
 *   age: z.number().optional(),
 * });
 *
 * // Use in mutations/queries/actions
 * export const createUser = mutation({
 *   args: zodToConvex(UserSchema), // ✅ Recommended
 *   handler: async (ctx, args) => { ... }
 * });
 * ```
 *
 * @example Literal Type Preservation
 * ```typescript
 * const RoleSchema = z.object({
 *   role: z.literal('admin'),
 *   status: z.enum(['active', 'inactive'] as const),
 * });
 *
 * const validator = zodToConvex(RoleSchema);
 * // role type: 'admin' (not string) ✅
 * // status type: 'active' | 'inactive' (not string) ✅
 * ```
 *
 * @example Plain Object Support (Auto-delegates to zodToConvexFields)
 * ```typescript
 * const validator = zodToConvex({
 *   name: z.string(),
 *   userId: zid('users'),
 * });
 * // Internally calls zodToConvexFields for plain objects
 * ```
 *
 * @see zodToConvexFields - For spreading fields in hybrid tables
 */
export function zodToConvex<const Z extends z.ZodTypeAny | ZodValidator>(
  zod: Z,
  options?: ZodToConvexOptions
): Z extends z.ZodTypeAny
  ? ConvexValidatorFromZod<Z, 'required'>
  : Z extends ZodValidator
    ? ConvexValidatorFromZodFieldsAuto<Z>
    : never {
  // Ensure converter registry is initialized before any conversion
  if (!hasConverter('string')) {
    initializeConverters();
  }

  // Create fresh cache for this conversion tree (scope isolation)
  // Each top-level zodToConvex() call gets its own cache to prevent
  // cross-conversion pollution and ensure deterministic behavior
  const freshCache = new WeakMap<z.ZodTypeAny, GenericValidator>();

  if (typeof zod === 'object' && zod !== null && !(zod instanceof z.ZodType)) {
    // Plain object: delegate to zodToConvexFields
    // @architectural-directive: library-generic-constraint - Conditional return type prevents branch-specific verification
    return zodToConvexFields(zod as ZodValidator, options, freshCache) as any;
  }

  // ZodTypeAny: use internal conversion with fresh cache
  // @architectural-directive: library-generic-constraint - Conditional return type prevents branch-specific verification
  return zodToConvexInternal(
    zod as z.ZodTypeAny,
    options,
    undefined,
    0,
    freshCache
  ) as any;
}

/**
 * Convert an object of Zod validators to Convex field validators (SPECIAL CASES ONLY).
 *
 * Use this function ONLY when you need to spread fields into a larger object definition,
 * typically for hybrid tables that combine Zod fields with native Convex validators.
 *
 * For standard use cases (mutations, queries, actions, simple tables), use zodToConvex()
 * instead, which provides a simpler API and automatically delegates to this function
 * when needed.
 *
 * Uses const type parameters to preserve literal types through the conversion pipeline.
 *
 * ⚠️ IMPORTANT: If your schema contains enum fields (z.enum()), you may encounter
 * TypeScript type inference issues where enums are inferred as `undefined`.
 * Use the hybrid approach instead: combine zodToConvexFields() for regular fields
 * with Convex v.union() for enums. See README.md "Known Limitations & Solutions" section.
 *
 * This function is used internally by zodToConvex when passed a plain object
 * instead of a ZodTypeAny instance.
 *
 * @template Z - The validator fields type (ZodValidator or ZodRawShape, const-inferred)
 * @param zod - Plain object of Zod validators or ZodObject instance
 * @param options - Optional conversion options including warning callback
 * @returns Record mapping field names to Convex validators with auto-detected constraints
 *
 * @example Hybrid Table Pattern (Primary Use Case)
 * ```typescript
 * // Define Zod fields for type safety and validation
 * const BaseSchema = z.object({
 *   name: z.string(),
 *   email: z.string().email(),
 *   amount: z.number(),
 * }).strict();
 *
 * // Combine with native Convex validators for better enum support
 * export const users = defineTable({
 *   ...zodToConvexFields(BaseSchema.shape), // Spread Zod fields
 *
 *   // Use native Convex for enums (better type inference)
 *   status: v.union(
 *     v.literal('active'),
 *     v.literal('inactive')
 *   ),
 * });
 * ```
 *
 * @example Plain Object Conversion
 * ```typescript
 * const fields = zodToConvexFields({
 *   name: z.string(),
 *   age: z.number().optional(),
 * });
 * // Returns: { name: v.string(), age: v.optional(v.number()) }
 * ```
 *
 * @example Optional and Default Fields
 * ```typescript
 * const fields = zodToConvexFields({
 *   required: z.string(),
 *   optional: z.string().optional(),
 *   withDefault: z.number().default(0),
 *   nullable: z.boolean().nullable(),
 * });
 * // Properly handles constraint detection for each field type
 * ```
 *
 * @remarks
 * - Prefer zodToConvex() for standard use cases - it delegates here when needed
 * - Automatically unwraps ZodObject to extract .shape property
 * - Detects optional fields via z.optional() and applies v.optional()
 * - Detects default fields via z.default() and preserves default value
 * - Nullable fields become v.union(T, v.null())
 * - Used internally by zodToConvex for plain object inputs
 *
 * @see zodToConvex - Recommended default function for most use cases
 * @public
 */
export function zodToConvexFields<const Z extends ZodValidator | z.ZodRawShape>(
  zod: Z,
  options?: ZodToConvexOptions,
  cache?: WeakMap<z.ZodTypeAny, GenericValidator>
): ConvexValidatorFromZodFieldsAuto<Z> {
  // Use provided cache or create fresh one for standalone calls
  const conversionCache =
    cache ?? new WeakMap<z.ZodTypeAny, GenericValidator>();

  // If it's a ZodObject, extract the shape
  const fields = zod instanceof z.ZodObject ? zod.shape : zod;

  // Build the result object directly to preserve types
  const result: PropertyValidators = {};
  for (const [key, value] of Object.entries(fields)) {
    result[key] = zodToConvexInternal(
      value as z.ZodTypeAny,
      options,
      key,
      0,
      conversionCache
    );
  }

  return result as ConvexValidatorFromZodFieldsAuto<Z>;
}
