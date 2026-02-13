/**
 * @libar-dev/zod-convex-core - Codec Registry
 *
 * Registry system for custom type mappings and codecs with branded IDs.
 * Supports extensible type conversion with codec registration and management.
 *
 * @architectural-directive: validation-at-boundary
 * Validation Strategy: Codec registry uses structural validation via BaseCodec type.
 * Runtime validation happens at codec registration (check function), not at file boundary.
 *
 * BaseCodec interface uses z.ZodTypeAny and unknown for type-safe codec abstraction.
 * All codec operations validate data using registered Zod schemas.
 */

import { v, type GenericValidator } from 'convex/values';
import { z } from 'zod';
import { asCodecId, type CodecId } from './types/branded.js';

/**
 * Codec for handling specialized Zod types in Convex.
 *
 * A codec defines how to convert between Zod schemas, Convex validators,
 * and runtime values for types that need special handling (like Date).
 *
 * @example Date Codec
 * ```typescript
 * registerBaseCodec({
 *   check: (schema) => schema instanceof z.ZodDate,
 *   toValidator: () => v.float64(),
 *   fromConvex: (value) => new Date(value),
 *   toConvex: (value) => value.getTime(),
 * }, 'date-codec');
 * ```
 *
 * @example BigInt Codec
 * ```typescript
 * const codecId = registerBaseCodec({
 *   check: (schema) => schema instanceof z.ZodBigInt,
 *   toValidator: () => v.int64(),
 *   fromConvex: (value) => BigInt(value),
 *   toConvex: (value) => Number(value),
 * }, 'bigint-codec');
 *
 * // Later: unregister if needed
 * unregisterCodec(codecId);
 * ```
 */
export type BaseCodec = {
  /**
   * Optional unique identifier for this codec.
   * Automatically assigned during registration if not provided.
   * Used for codec management and unregistration.
   */
  id?: CodecId;

  /**
   * Check if this codec can handle the given schema.
   * @param schema - Zod schema to check
   * @returns true if this codec handles this schema type
   */
  check: (schema: z.ZodTypeAny) => boolean;

  /**
   * Convert the Zod schema to a Convex validator.
   * @param schema - Zod schema to convert
   * @returns Convex validator for this type
   */
  toValidator: (schema: z.ZodTypeAny) => GenericValidator;

  /**
   * Convert a value from Convex storage to the expected type.
   * @param value - Value from Convex database
   * @param schema - Original Zod schema for validation context
   * @returns Converted value matching Zod schema expectations
   */
  fromConvex: (value: unknown, schema: z.ZodTypeAny) => unknown;

  /**
   * Convert a value to Convex-compatible format for storage.
   * @param value - Value matching Zod schema
   * @param schema - Zod schema for conversion context
   * @returns Value in Convex-compatible format
   */
  toConvex: (value: unknown, schema: z.ZodTypeAny) => unknown;
};

const baseCodecs: BaseCodec[] = [] satisfies BaseCodec[];

/**
 * Registry mapping codec IDs to codec implementations.
 * Enables O(1) lookup by ID and supports unregistration.
 */
const codecRegistry = new Map<CodecId, BaseCodec>();

/**
 * Counter for generating unique codec IDs when none is provided.
 */
let codecIdCounter = 0;

/**
 * Cache for schema → codec lookups to avoid O(n) searches.
 *
 * Cache Strategy:
 * - Stores codec lookup results keyed by schema object reference (identity-based)
 * - Caches both found codecs (BaseCodec) and not-found results (null)
 * - Null caching prevents repeated O(n) searches for schemas without codecs
 *
 * Lifecycle:
 * - Never manually cleared or invalidated (eventual consistency via GC)
 * - Automatic cleanup when schema instances are garbage collected (no memory leaks)
 * - Persists across codec registration/unregistration (stale cache possible)
 *
 * Performance Trade-off:
 * - Benefit: O(1) cache hits with zero invalidation overhead
 * - Cost: Stale cache entries until schema GC (eventual consistency)
 * - Mitigation: Register codecs at startup before conversions
 *
 * Uses WeakMap to prevent memory leaks when schemas are garbage collected.
 */
const codecCache = new WeakMap<object, BaseCodec | null>();

/**
 * Register a custom codec for handling specialized Zod types.
 *
 * Codecs are checked in reverse registration order (last registered = highest priority).
 * Built-in Date codec is registered by default.
 *
 * @param codec - The codec implementation
 * @param id - Optional unique identifier (auto-generated if not provided)
 * @returns Branded CodecId for codec management
 *
 * @example Custom BigInt Support
 * ```typescript
 * const codecId = registerBaseCodec({
 *   check: (schema) => schema instanceof z.ZodBigInt,
 *   toValidator: () => v.int64(),
 *   fromConvex: (value) => BigInt(value),
 *   toConvex: (value) => Number(value),
 * }, 'bigint-codec');
 *
 * // Later: unregister if needed
 * unregisterCodec(codecId);
 * ```
 *
 * @remarks
 * **Registration Order:**
 * - New codecs only apply to schemas checked after registration
 * - Codecs registered later have higher priority (checked first)
 * - Codec IDs must be unique - registering with duplicate ID replaces existing codec
 *
 * **Cache Behavior:**
 * - Existing cached lookups from findBaseCodec() persist after registration (not invalidated)
 * - WeakMap cache automatically cleans up when schema instances are garbage collected
 * - For optimal cache performance: register all codecs BEFORE calling zodToConvex()
 * - Schemas converted before registration will have cached "no codec" results
 * - New conversions after registration will see the updated codec registry
 *
 * **Performance Best Practice:**
 * Register all codecs at application startup before any zodToConvex() conversions.
 * This ensures maximum cache hit rate and avoids stale "no codec" cache entries.
 *
 * @public
 */
export function registerBaseCodec(
  codec: Omit<BaseCodec, 'id'>,
  id?: string
): CodecId {
  // Generate ID if not provided
  const codecId = id
    ? asCodecId(id)
    : asCodecId(`auto-codec-${codecIdCounter++}`);

  // Create enhanced codec with ID
  const enhancedCodec: BaseCodec = { ...codec, id: codecId };

  // If codec with this ID already exists, remove it first
  const existingCodec = codecRegistry.get(codecId);
  if (existingCodec) {
    const existingIndex = baseCodecs.findIndex(c => c.id === codecId);
    if (existingIndex >= 0) {
      baseCodecs.splice(existingIndex, 1);
    }
  }

  // Add to front of array for priority and store in registry
  baseCodecs.unshift(enhancedCodec);
  codecRegistry.set(codecId, enhancedCodec);

  return codecId;
}

/**
 * Unregister a previously registered codec.
 *
 * Removes codec from both the priority array and registry. Returns true if
 * codec was found and removed, false if codec ID was not registered.
 *
 * @param id - CodecId returned from registerBaseCodec()
 * @returns true if codec was unregistered, false if not found
 *
 * @example Temporary Codec
 * ```typescript
 * // Register for specific operation
 * const codecId = registerBaseCodec(myCodec, 'temp-codec');
 *
 * // Use codec...
 * const validator = zodToConvex(schema);
 *
 * // Clean up
 * const removed = unregisterCodec(codecId);
 * console.log(removed); // true
 * ```
 *
 * @remarks
 * **Codec Removal:**
 * - Removes codec from both priority array and ID registry
 * - Safe to call multiple times with same ID (returns false if already removed)
 * - Useful for testing and temporary codec registration
 *
 * **Cache Invalidation Strategy:**
 * - Does NOT clear the WeakMap cache when codec is unregistered
 * - Existing cached lookups remain until schemas are garbage collected
 * - Schemas with cached codec references will continue using the OLD codec
 * - Only NEW schema conversions (cache misses) will see the updated registry
 *
 * **Implications:**
 * If you need complete cache invalidation, create new schema instances after
 * unregistering. The WeakMap will not have entries for new instances, forcing
 * fresh codec lookups against the updated registry.
 *
 * **Rationale:**
 * WeakMap cache is intentionally not cleared to avoid O(n) iteration overhead.
 * Automatic garbage collection provides eventual consistency without performance cost.
 *
 * @public
 */
export function unregisterCodec(id: CodecId): boolean {
  const codec = codecRegistry.get(id);
  if (!codec) return false;

  // Remove from priority array
  const index = baseCodecs.findIndex(c => c.id === id);
  if (index >= 0) {
    baseCodecs.splice(index, 1);
  }

  // Remove from registry
  return codecRegistry.delete(id);
}

/**
 * Get codec by ID from registry.
 *
 * Useful for inspecting registered codecs or validating codec registration.
 *
 * @param id - CodecId to lookup
 * @returns Codec implementation or undefined if not found
 *
 * @example Codec Inspection
 * ```typescript
 * const codecId = registerBaseCodec(myCodec, 'my-codec');
 * const codec = getCodecById(codecId);
 *
 * if (codec) {
 *   console.log('Codec registered:', codec.id);
 * }
 * ```
 *
 * @public
 */
export function getCodecById(id: CodecId): BaseCodec | undefined {
  return codecRegistry.get(id);
}

/**
 * Get all registered codec IDs.
 *
 * Returns array of codec IDs in priority order (highest priority first).
 * Useful for debugging and testing.
 *
 * @returns Array of registered codec IDs
 *
 * @example List All Codecs
 * ```typescript
 * const ids = getAllCodecIds();
 * console.log('Registered codecs:', ids);
 * // ['date-codec', 'bigint-codec', 'auto-codec-0']
 * ```
 *
 * @public
 */
export function getAllCodecIds(): CodecId[] {
  return baseCodecs
    .map(c => c.id)
    .filter((id): id is CodecId => id !== undefined);
}

/**
 * Find the registered codec for a given schema.
 *
 * Uses WeakMap caching to optimize repeated lookups from O(n) to O(1).
 * The cache is automatically cleaned up when schemas are garbage collected.
 *
 * @param schema - Zod schema to find codec for
 * @returns The matching codec or undefined if none found
 *
 * @example Basic Usage
 * ```typescript
 * const dateSchema = z.date();
 * const codec = findBaseCodec(dateSchema);
 * if (codec) {
 *   const timestamp = codec.toConvex(new Date());
 * }
 * ```
 *
 * @example Cache Behavior
 * ```typescript
 * const schema = z.date();
 *
 * // First call: O(n) search through all registered codecs
 * const codec1 = findBaseCodec(schema);
 *
 * // Second call: O(1) cache hit (same schema instance)
 * const codec2 = findBaseCodec(schema);
 *
 * // Different instance: O(n) search (new cache entry)
 * const codec3 = findBaseCodec(z.date());
 * ```
 *
 * @remarks
 * **Performance Characteristics:**
 * - First lookup for a schema instance: O(n) where n = number of registered codecs
 * - Subsequent lookups for same schema instance: O(1) via WeakMap cache
 * - Cache miss (no matching codec): Cached as null to avoid repeated O(n) searches
 *
 * **Caching Strategy:**
 * - Uses WeakMap keyed by schema object reference (identity-based, not structural)
 * - Each unique schema instance gets its own cache entry
 * - `z.date()` creates a NEW instance, so separate z.date() calls = separate cache entries
 * - Reusing schema variables maximizes cache hits: `const mySchema = z.date()`
 *
 * **Cache Lifecycle:**
 * - Cache entries persist for the lifetime of the schema instance
 * - Automatic cleanup via WeakMap when schema is garbage collected (no memory leaks)
 * - Cache is NEVER manually cleared or invalidated (by design)
 * - Survives codec registration/unregistration (eventual consistency model)
 *
 * **Cache Invalidation (or Lack Thereof):**
 * - registerBaseCodec() does NOT clear cache (new codecs only affect cache misses)
 * - unregisterCodec() does NOT clear cache (existing entries remain until GC)
 * - Schemas cached before codec changes continue using OLD codec lookups
 * - Only NEW schema instances (cache misses) see updated codec registry
 *
 * **Why No Manual Invalidation?**
 * WeakMap cannot be iterated or cleared without O(n) overhead. Trade-off:
 * - Benefit: O(1) lookups with zero invalidation cost
 * - Cost: Eventual consistency (stale cache until GC)
 * - Mitigation: Register codecs at startup before any conversions
 *
 * **Best Practices:**
 * 1. Register all codecs BEFORE calling zodToConvex() for first time
 * 2. Reuse schema instances: `const schema = z.object({...})` instead of inline `z.object({...})`
 * 3. If codec changes needed, create new schema instances to bypass cache
 *
 * @public
 */
export function findBaseCodec(schema: z.ZodTypeAny): BaseCodec | undefined {
  // Check cache first
  if (codecCache.has(schema)) {
    const cached = codecCache.get(schema);
    return cached === null ? undefined : cached;
  }

  // Perform O(n) search and cache result
  const codec = baseCodecs.find(c => c.check(schema));

  // Cache result (null for "not found" to avoid repeated searches)
  codecCache.set(schema, codec ?? null);

  return codec;
}

// Built-in codec for Date (auto-registered on module load)
registerBaseCodec(
  {
    check: (schema): boolean => schema instanceof z.ZodDate,
    toValidator: (): GenericValidator => v.float64(),
    fromConvex: (value): Date | unknown => {
      if (typeof value === 'number') {
        return new Date(value);
      }
      return value;
    },
    toConvex: (value): number | unknown => {
      if (value instanceof Date) {
        return value.getTime();
      }
      return value;
    },
  } satisfies Omit<BaseCodec, 'id'>,
  'date-codec'
);

/**
 * Helper to convert Zod's internal types to ZodTypeAny.
 *
 * Provides a type-safe way to cast generic Zod schema types to ZodTypeAny
 * when working with schema introspection APIs that require this base type.
 *
 * @param schema - Any Zod schema type
 * @returns The schema cast as ZodTypeAny
 */
export function asZodType<T>(schema: T): z.ZodTypeAny {
  return schema as unknown as z.ZodTypeAny;
}

// Helper to check if a schema is a Date type through the registry
export function isDateSchema(schema: z.ZodTypeAny): boolean {
  if (schema instanceof z.ZodDate) return true;

  // Check through optional/nullable (these have public unwrap())
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    return isDateSchema(asZodType(schema.unwrap()));
  }

  // Cannot check transforms/pipes without _def access
  // This is a limitation of using only public APIs

  return false;
}
