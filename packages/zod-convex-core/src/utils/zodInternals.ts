/**
 * Zod Internal API Isolation Layer
 *
 * This module centralizes all unavoidable internal API accesses for Zod v4.
 * Each function is designed to safely access Zod's internal structure while preferring
 * public APIs where available.
 *
 * @architectural-directive: zod-internal-api-access
 * Reason: Zod doesn't expose public APIs for all type introspection operations.
 * Impact: Centralizes internal API access patterns with safe fallback strategies.
 *
 * Design Principles:
 * 1. Prefer public APIs over internal APIs
 * 2. Provide fallback strategies for robustness
 * 3. Document WHY each internal access is necessary
 * 4. Return undefined for unsupported operations (fail gracefully)
 *
 * Zod 4 Compatibility:
 * - Uses official `._zod.def` internal API pattern (migrated from deprecated `._def`)
 * - Detects string format types via constructor names (ZodEmail, ZodUUID, etc.)
 * - Triple-strategy detection: internal API → constructor name → instanceof
 * - Fully supports all 16 Zod 4 top-level string format functions
 *
 * String Format Detection:
 * Zod 4 promotes string formats to top-level tree-shakable functions (z.email(), z.uuid(), etc.).
 * These create instances with distinct constructor names (ZodEmail, ZodUUID) enabling reliable
 * type discrimination without relying solely on internal APIs.
 *
 * @module zodInternals
 */

import { z } from 'zod';
import { unwrapZodSchema, type UnwrapResult } from './unwrapZodSchema.js';

// ─── Zod Internal Access Types ──────────────────────────────────────
// Zod v4 doesn't export types for its internal _zod property.
// These types replace `as any` casts with structured access,
// providing documentation and some type checking while acknowledging
// these are unstable internal APIs.

/** Zod v4 internal definition structure accessed via `schema._zod.def` */
interface ZodInternalDef {
  type?: string;
  checks?: ReadonlyArray<{ kind: string }>;
  items?: z.ZodTypeAny[];
  getter?: () => z.ZodTypeAny;
  valueType?: z.ZodTypeAny;
  keyType?: z.ZodTypeAny;
  discriminator?: string;
  options?: z.ZodTypeAny[];
  optionsMap?: { values(): Iterable<z.ZodTypeAny> };
  schema?: z.ZodTypeAny;
  fn?: (data: unknown) => boolean;
}

/** Zod legacy `_def` structure (used by some Zod types) */
interface ZodLegacyDef {
  typeName?: string;
  cls?: new (...args: unknown[]) => unknown;
  innerType?: z.ZodTypeAny;
}

/**
 * Structured type for accessing Zod's internal properties.
 *
 * Used via `(schema as unknown as ZodInternalAccess)` instead of `(schema as any)`
 * to provide documentation and type checking for Zod internal API access patterns.
 */
export interface ZodInternalAccess {
  _zod?: { def?: ZodInternalDef };
  _def?: ZodLegacyDef;
  element?: z.ZodTypeAny;
  options?: readonly unknown[];
  value?: unknown;
  removeDefault?: () => z.ZodTypeAny;
}

/**
 * Zod Internal API Access Interface
 *
 * All functions in this interface abstract over Zod's internal API surface,
 * providing a stable API for type introspection and property extraction.
 */
export interface ZodInternals {
  /**
   * Get Zod type name for type discrimination in switch statements.
   *
   * Strategy:
   * 1. Try ._zod.def.typeName first (fastest, internal API)
   * 2. Fallback to instanceof detection (slower, public API)
   *
   * @architectural-directive: zod-internal-api-access
   * Reason: ._zod.def.typeName is the primary type discriminator (no public API)
   * Impact: Enables efficient type routing in zodToConvex conversion
   *
   * @param schema - Any Zod schema
   * @returns Type name string (e.g., 'ZodString', 'ZodNumber') or undefined
   */
  getTypeName: (schema: z.ZodTypeAny) => string | undefined;

  /**
   * Get array element type from ZodArray schema.
   *
   * Strategy: Use .element property (public API)
   *
   * @param schema - Zod array schema
   * @returns Element type or undefined
   */
  getArrayElement: (schema: z.ZodArray<any>) => z.ZodTypeAny | undefined;

  /**
   * Get union options array from ZodUnion schema.
   *
   * Strategy: Use .options property (public API)
   *
   * @param schema - Zod union schema
   * @returns Array of union option types or undefined
   */
  getUnionOptions: (schema: z.ZodUnion<any>) => z.ZodTypeAny[] | undefined;

  /**
   * Get enum values from ZodEnum schema.
   *
   * Strategy: Use .options property (public API)
   *
   * @param schema - Zod enum schema
   * @returns Readonly enum values array or undefined
   */
  getEnumValues: (
    schema: z.ZodEnum<any>
  ) => readonly [string, ...string[]] | undefined;

  /**
   * Get literal value from ZodLiteral schema.
   *
   * Strategy: Use .value property (public API)
   *
   * @param schema - Zod literal schema
   * @returns Literal value (string, number, boolean, null)
   */
  getLiteralValue: (schema: z.ZodLiteral<any>) => unknown;

  /**
   * Get record value type from ZodRecord schema.
   *
   * Strategy:
   * 1. Try ._zod.def.valueType first (dual-arg form: z.record(key, value))
   * 2. Fallback to ._zod.def.valueType for single-arg form (z.record(value))
   *
   * @architectural-directive: zod-internal-api-access
   * Reason: ZodRecord stores value type differently for single-arg vs dual-arg forms.
   * Impact: Handles both z.record(valueType) and z.record(keyType, valueType) correctly.
   *
   * Context:
   * - Dual-arg: z.record(z.string(), z.number()) → valueType in ._zod.def.valueType
   * - Single-arg: z.record(z.number()) → valueType in ._zod.def.valueType, keyType defaults to z.string()
   *
   * @param schema - Zod record schema
   * @returns Value type or undefined
   */
  getRecordValueType: (
    schema: z.ZodRecord<any, any>
  ) => z.ZodTypeAny | undefined;

  /**
   * Get tuple item types from ZodTuple schema.
   *
   * Strategy: Use ._zod.def.items (no public API available)
   *
   * @architectural-directive: zod-internal-api-access
   * Reason: ZodTuple stores item types in ._zod.def.items (no public accessor)
   * Impact: Enables tuple conversion to Convex object with numeric keys
   *
   * @param schema - Zod tuple schema
   * @returns Array of tuple item types or undefined
   */
  getTupleItems: (schema: z.ZodTuple<any>) => z.ZodTypeAny[] | undefined;

  /**
   * Get lazy schema getter function from ZodLazy schema.
   *
   * Strategy: Use ._zod.def.getter (no public API available)
   *
   * @architectural-directive: zod-internal-api-access
   * Reason: ZodLazy stores getter function in ._zod.def.getter (no public accessor)
   * Impact: Enables lazy schema resolution for recursive type conversion
   *
   * @param schema - Zod lazy schema
   * @returns Getter function or undefined
   */
  getLazyGetter: (schema: z.ZodLazy<any>) => (() => z.ZodTypeAny) | undefined;

  /**
   * Get discriminated union discriminator key and options.
   *
   * Strategy:
   * 1. Extract ._zod.def.discriminator (string key)
   * 2. Extract ._zod.def.options (array) or ._zod.def.optionsMap (Map)
   *
   * @architectural-directive: zod-internal-api-access
   * Reason: ZodDiscriminatedUnion stores discriminator key in ._zod.def.discriminator
   *         and options in ._zod.def.options or ._zod.def.optionsMap (no public API)
   * Impact: Enables better error messages by including discriminator field name in paths
   *         and enables discriminated union conversion to Convex v.union()
   *
   * @param schema - Zod discriminated union schema
   * @returns Object with discriminatorKey and options array
   */
  getDiscriminatedUnionInfo: (schema: z.ZodTypeAny) => {
    discriminatorKey?: string;
    options?: z.ZodTypeAny[];
  };

  /**
   * Get the class constructor from a ZodInstanceOf schema.
   *
   * Strategy: Use legacy ._def.cls property (no public API available)
   *
   * @architectural-directive: zod-internal-api-access
   * Reason: ZodInstanceOf stores the class constructor in ._def.cls (no public accessor)
   * Impact: Enables mapping known classes (Date, ArrayBuffer) to Convex validators
   *
   * @param schema - Zod instanceof schema
   * @returns Class constructor or undefined
   */
  getInstanceofClass: (schema: z.ZodTypeAny) => Function | undefined;

  /**
   * Unwrap nested Zod optional/default wrappers.
   *
   * Uses Zod v4 public APIs to safely unwrap schemas.
   *
   * @param schema - Any Zod schema
   * @returns Unwrap result with innermost schema and metadata
   */
  unwrapZodSchema: (schema: z.ZodTypeAny) => UnwrapResult;
}

/**
 * Get Zod type name for type discrimination.
 *
 * Implementation uses triple strategy:
 * 1. Special cases for constructor-based discrimination (ZodDiscriminatedUnion, ZodPipe)
 * 2. Internal API (.def.type) - fast path, returns lowercase type names
 * 3. Constructor name - for Zod 4 string format types (ZodEmail, ZodUUID, etc.)
 * 4. instanceof checks - slow but reliable fallback
 *
 * @param schema - Any Zod schema
 * @returns Type name string (lowercase like 'string', 'array', 'object', or special names like 'discriminatedUnion') or undefined
 */
function getTypeName(schema: z.ZodTypeAny): string | undefined {
  // Special case: ZodDiscriminatedUnion returns 'union' from .def.type
  // but we need to distinguish it for the registry
  const constructorName = schema.constructor.name;
  if (constructorName === 'ZodDiscriminatedUnion') {
    return 'discriminatedUnion';
  }

  // Special case: instanceof checks return 'custom' from .def.type
  // but we need 'instanceof' for the registry
  if (constructorName === 'ZodCustom') {
    // @architectural-directive: zod-internal-api-access
    // Reason: In Zod v4, z.instanceof() creates a ZodCustom with a closure fn
    // containing `instanceof`. We detect this via fn.toString() since there's
    // no explicit marker property.
    const fn = (schema as unknown as ZodInternalAccess)._zod?.def?.fn;
    if (typeof fn === 'function' && fn.toString().includes('instanceof')) {
      return 'instanceof';
    }
    // Otherwise keep as 'custom' (will fall through to .def.type)
  }

  // @architectural-directive: zod-internal-api-access
  // Fast path: Try internal ._zod.def.type first (returns lowercase type names)
  const defType = (schema as unknown as ZodInternalAccess)._zod?.def?.type;
  if (typeof defType === 'string') return defType;

  // Zod 4 string format types: Use constructor name
  // These types (ZodEmail, ZodUUID, etc.) are subclasses of ZodString
  // but have distinct constructor names for type discrimination
  if (constructorName.startsWith('Zod') && constructorName !== 'ZodString') {
    return constructorName;
  }

  // Fallback: instanceof detection (slower but public)
  // Returns lowercase type names to match .def.type format
  if (schema instanceof z.ZodString) return 'string';
  if (schema instanceof z.ZodNumber) return 'number';
  if (schema instanceof z.ZodBigInt) return 'bigint';
  if (schema instanceof z.ZodBoolean) return 'boolean';
  if (schema instanceof z.ZodDate) return 'date';
  if (schema instanceof z.ZodNull) return 'null';
  if (schema instanceof z.ZodUndefined) return 'undefined';
  if (schema instanceof z.ZodNaN) return 'nan';
  if (schema instanceof z.ZodAny) return 'any';
  if (schema instanceof z.ZodUnknown) return 'unknown';
  if (schema instanceof z.ZodVoid) return 'void';
  if (schema instanceof z.ZodNever) return 'never';
  if (schema instanceof z.ZodArray) return 'array';
  if (schema instanceof z.ZodObject) return 'object';
  if (schema instanceof z.ZodUnion) return 'union';
  if (schema instanceof z.ZodEnum) return 'enum'; // Handles both z.enum() and z.nativeEnum()
  if (schema instanceof z.ZodLiteral) return 'literal';
  if (schema instanceof z.ZodRecord) return 'record';
  if (schema instanceof z.ZodTuple) return 'tuple';
  if (schema instanceof z.ZodLazy) return 'lazy';
  if (schema instanceof z.ZodOptional) return 'optional';
  if (schema instanceof z.ZodNullable) return 'nullable';
  if (schema instanceof z.ZodDefault) return 'default';
  if (schema instanceof z.ZodIntersection) return 'intersection';

  return undefined;
}

/**
 * Get array element type.
 *
 * Uses public .element property.
 *
 * @param schema - Zod array schema
 * @returns Element type or undefined
 */
function getArrayElement(schema: z.ZodArray<any>): z.ZodTypeAny | undefined {
  // Public API
  return (schema as unknown as ZodInternalAccess).element;
}

/**
 * Get union options array.
 *
 * Uses public .options property.
 *
 * @param schema - Zod union schema
 * @returns Array of union option types or undefined
 */
function getUnionOptions(schema: z.ZodUnion<any>): z.ZodTypeAny[] | undefined {
  // Public API
  const options = (schema as unknown as ZodInternalAccess).options;
  return Array.isArray(options) ? options : undefined;
}

/**
 * Get enum values.
 *
 * Uses public .options property.
 *
 * @param schema - Zod enum schema
 * @returns Readonly enum values array or undefined
 */
function getEnumValues(
  schema: z.ZodEnum<any>
): readonly [string, ...string[]] | undefined {
  // Public API
  const options = (schema as unknown as ZodInternalAccess).options;
  // Ensure we have at least one element for the required tuple type
  return Array.isArray(options) && options.length > 0
    ? (options as unknown as readonly [string, ...string[]])
    : undefined;
}

/**
 * Get literal value.
 *
 * Uses public .value property.
 *
 * @param schema - Zod literal schema
 * @returns Literal value
 */
function getLiteralValue(schema: z.ZodLiteral<any>): unknown {
  // Public API
  return (schema as unknown as ZodInternalAccess).value;
}

/**
 * Get record value type.
 *
 * Handles both single-arg and dual-arg forms of z.record():
 * - Dual-arg: z.record(z.string(), z.number()) → valueType in _def.valueType
 * - Single-arg: z.record(z.number()) → valueType in _def.keyType
 *
 * @param schema - Zod record schema
 * @returns Value type or undefined
 */
function getRecordValueType(
  schema: z.ZodRecord<any, any>
): z.ZodTypeAny | undefined {
  // @architectural-directive: zod-internal-api-access
  // Try dual-arg form first (standard case)
  const internal = schema as unknown as ZodInternalAccess;
  let valueType = internal._zod?.def?.valueType;

  // Fallback to single-arg form
  if (!valueType) {
    valueType = internal._zod?.def?.keyType;
  }

  return valueType;
}

/**
 * Get tuple item types.
 *
 * Uses internal ._zod.def.items (no public API available).
 *
 * @param schema - Zod tuple schema
 * @returns Array of tuple item types or undefined
 */
function getTupleItems(schema: z.ZodTuple<any>): z.ZodTypeAny[] | undefined {
  // @architectural-directive: zod-internal-api-access
  const items = (schema as unknown as ZodInternalAccess)._zod?.def?.items;
  return items && items.length > 0 ? items : undefined;
}

/**
 * Get lazy schema getter function.
 *
 * Uses internal ._zod.def.getter (no public API available).
 *
 * @param schema - Zod lazy schema
 * @returns Getter function or undefined
 */
function getLazyGetter(
  schema: z.ZodLazy<any>
): (() => z.ZodTypeAny) | undefined {
  // @architectural-directive: zod-internal-api-access
  const getter = (schema as unknown as ZodInternalAccess)._zod?.def?.getter;
  return typeof getter === 'function' ? getter : undefined;
}

/**
 * Get discriminated union info.
 *
 * Extracts both discriminator key and options array from internal _def properties.
 *
 * @param schema - Zod discriminated union schema
 * @returns Object with discriminatorKey and options
 */
function getDiscriminatedUnionInfo(schema: z.ZodTypeAny): {
  discriminatorKey?: string;
  options?: z.ZodTypeAny[];
} {
  // @architectural-directive: zod-internal-api-access
  const internal = schema as unknown as ZodInternalAccess;
  const discriminatorKey = internal._zod?.def?.discriminator;

  // Options can be array or Map
  const unionOptions =
    internal._zod?.def?.options || internal._zod?.def?.optionsMap?.values();

  const options = unionOptions
    ? Array.isArray(unionOptions)
      ? unionOptions
      : Array.from(unionOptions)
    : undefined;

  const result: {
    discriminatorKey?: string;
    options?: z.ZodTypeAny[];
  } = {};

  if (typeof discriminatorKey === 'string') {
    result.discriminatorKey = discriminatorKey;
  }

  if (options && options.length > 0) {
    result.options = options;
  }

  return result;
}

/**
 * Get the class constructor from a ZodInstanceOf schema.
 *
 * @architectural-directive: zod-internal-api-access
 * Reason: In Zod v4, z.instanceof() creates a ZodCustom with a closure fn
 * that captures the class. We probe with known class instances to identify
 * which class the schema checks against. Falls back to ._def.cls for
 * compatibility with other Zod versions.
 * Impact: Enables mapping known classes (Date, ArrayBuffer, Uint8Array) to Convex validators
 *
 * @param schema - Zod instanceof schema
 * @returns Class constructor or undefined if not a known class
 */
function getInstanceofClass(schema: z.ZodTypeAny): Function | undefined {
  // Zod v4: z.instanceof() stores the check as a closure fn
  const fn = (schema as unknown as ZodInternalAccess)._zod?.def?.fn;
  if (typeof fn === 'function') {
    // Probe known class constructors against the closure
    try { if (fn(new Date(0))) return Date; } catch { /* not Date */ }
    try { if (fn(new ArrayBuffer(0))) return ArrayBuffer; } catch { /* not ArrayBuffer */ }
    try { if (fn(new Uint8Array(0))) return Uint8Array; } catch { /* not Uint8Array */ }
  }
  // Legacy fallback: Zod v3 stored class in ._def.cls
  return (schema as unknown as ZodInternalAccess)._def?.cls;
}

/**
 * Centralized Zod Internal API access layer.
 *
 * All internal API accesses go through this object to enable:
 * 1. Centralized internal API access patterns
 * 2. Consistent fallback strategies
 * 3. Easier testing and mocking
 * 4. Future migration paths
 */
export const zodInternals: ZodInternals = {
  getTypeName,
  getArrayElement,
  getUnionOptions,
  getEnumValues,
  getLiteralValue,
  getRecordValueType,
  getTupleItems,
  getLazyGetter,
  getDiscriminatedUnionInfo,
  getInstanceofClass,
  unwrapZodSchema,
};
