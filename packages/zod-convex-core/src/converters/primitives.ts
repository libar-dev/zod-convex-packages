/**
 * Primitive Type Converters
 *
 * @module converters/primitives
 *
 * Converts Zod primitive types to Convex validators.
 * These are the simplest converters - they take any Zod primitive and return
 * the corresponding Convex validator without needing the schema or context.
 *
 * Supported Primitive Types:
 * - string: All string types (plain, email, url, uuid, etc.)
 * - number: All number types (int, float, positive, etc.)
 * - bigint: BigInt values
 * - boolean: Boolean values
 * - date: Date objects (stored as timestamps in Convex)
 * - null: Null literal
 * - nan: NaN literal (stored as float64 in Convex)
 *
 * Design Notes:
 * - All primitives ignore schema refinements (formats, validations)
 * - Convex has simpler type system than Zod, so many Zod features collapse
 * - Date is special: stored as float64 timestamp, not native Date
 * - NaN is treated as float64 (Convex doesn't distinguish NaN type)
 *
 * @example Usage in Registry
 * ```typescript
 * import { registerZodConverter } from './registry.js';
 * import { stringConverter, numberConverter } from './primitives.js';
 *
 * registerZodConverter('string', stringConverter);
 * registerZodConverter('number', numberConverter);
 * ```
 */

import { v } from 'convex/values';
import type { ZodConverter } from './registry.js';

/**
 * Converts Zod string schemas to Convex v.string() validators.
 *
 * Simple 1:1 mapping with no special processing required. All Zod string
 * refinements (email, url, regex, etc.) are discarded as Convex validators
 * only describe storage format, not validation rules.
 *
 * @param schema - The ZodString schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex string validator
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.string()
 * - All format constraints (.email(), .url(), .uuid()) are discarded
 * - Runtime validation happens at Zod layer before Convex storage
 * - No special handling needed for empty strings or length constraints
 *
 * @example Basic String
 * ```typescript
 * const schema = z.string();
 * const validator = stringConverter(schema, context);
 * // Result: v.string()
 * ```
 *
 * @example String with Refinements (Discarded)
 * ```typescript
 * const schema = z.string().email().min(5);
 * const validator = stringConverter(schema, context);
 * // Result: v.string() (refinements discarded)
 * ```
 *
 * @see {@link ZodConverter}
 */
export const stringConverter: ZodConverter = () => v.string();

/**
 * Converts Zod number schemas to Convex v.float64() validators.
 *
 * All JavaScript numbers are mapped to float64 for IEEE 754 double precision.
 * Integer constraints and range validations are discarded as Convex only
 * describes storage format.
 *
 * @param schema - The ZodNumber schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex float64 validator
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.float64()
 * - All refinements (.int(), .positive(), .min(), .max()) are discarded
 * - Convex stores all numbers as 64-bit IEEE 754 floats
 * - Runtime validation happens at Zod layer before storage
 *
 * @example Basic Number
 * ```typescript
 * const schema = z.number();
 * const validator = numberConverter(schema, context);
 * // Result: v.float64()
 * ```
 *
 * @example Integer Constraint (Discarded)
 * ```typescript
 * const schema = z.number().int().positive().min(1).max(100);
 * const validator = numberConverter(schema, context);
 * // Result: v.float64() (constraints discarded)
 * ```
 *
 * @see {@link ZodConverter}
 */
export const numberConverter: ZodConverter = () => v.float64();

/**
 * Converts Zod bigint schemas to Convex v.int64() validators.
 *
 * Maps JavaScript BigInt to 64-bit signed integer storage. Values must be
 * within int64 range or runtime errors will occur during Convex validation.
 *
 * @param schema - The ZodBigInt schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex int64 validator
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.int64()
 * - Convex int64 range: -2^63 to 2^63-1 (-9,223,372,036,854,775,808 to 9,223,372,036,854,775,807)
 * - BigInt values outside this range will fail at Convex validation
 * - All BigInt refinements (.positive(), .min(), .max()) are discarded
 *
 * @example Basic BigInt
 * ```typescript
 * const schema = z.bigint();
 * const validator = bigintConverter(schema, context);
 * // Result: v.int64()
 * ```
 *
 * @example BigInt with Constraints (Discarded)
 * ```typescript
 * const schema = z.bigint().positive().min(1n);
 * const validator = bigintConverter(schema, context);
 * // Result: v.int64() (constraints discarded)
 * ```
 *
 * @see {@link ZodConverter}
 */
export const bigintConverter: ZodConverter = () => v.int64();

/**
 * Converts Zod boolean schemas to Convex v.boolean() validators.
 *
 * Simple 1:1 mapping with no special processing. Boolean is one of the
 * simplest type conversions as both systems have identical semantics.
 *
 * @param schema - The ZodBoolean schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex boolean validator
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.boolean()
 * - Direct mapping with no refinements or special cases
 * - Both Zod and Convex support true/false values identically
 *
 * @example Basic Boolean
 * ```typescript
 * const schema = z.boolean();
 * const validator = booleanConverter(schema, context);
 * // Result: v.boolean()
 * ```
 *
 * @see {@link ZodConverter}
 */
export const booleanConverter: ZodConverter = () => v.boolean();

/**
 * Converts Zod date schemas to Convex v.float64() validators.
 *
 * Dates are stored as numeric timestamps (milliseconds since Unix epoch in UTC).
 * The Date object is NOT stored directly - only the timestamp number.
 * For automatic conversion, use @libar-dev/zod-convex-codecs package.
 *
 * @param schema - The ZodDate schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex float64 validator (stores timestamp)
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.float64()
 * - Storage format: number (milliseconds since Unix epoch in UTC)
 * - Date.getTime() produces UTC-based milliseconds; consumers should convert
 *   with new Date(timestamp) which interprets the value as UTC
 * - All date refinements (.min(), .max()) are discarded
 * - Manual conversion: date.getTime() to store, new Date(timestamp) to read
 * - Automatic conversion: use @libar-dev/zod-convex-codecs Date codec
 *
 * @example Basic Date
 * ```typescript
 * const schema = z.date();
 * const validator = dateConverter(schema, context);
 * // Result: v.float64() (timestamp storage)
 * ```
 *
 * @example Date with Constraints (Discarded)
 * ```typescript
 * const schema = z.date().min(new Date('2020-01-01'));
 * const validator = dateConverter(schema, context);
 * // Result: v.float64() (constraints discarded)
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link @libar-dev/zod-convex-codecs} - Automatic Date conversion
 */
export const dateConverter: ZodConverter = () => v.float64();

/**
 * Converts Zod null schemas to Convex v.null() validators.
 *
 * Simple 1:1 mapping for null literal type. Commonly used in union types
 * to represent nullable fields via z.nullable() or explicit unions.
 *
 * @param schema - The ZodNull schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex null validator
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.null()
 * - Direct mapping with no refinements or special cases
 * - Commonly appears in nullable unions: v.union(v.string(), v.null())
 * - Part of nullable type handling (see nullableConverter)
 *
 * @example Basic Null
 * ```typescript
 * const schema = z.null();
 * const validator = nullConverter(schema, context);
 * // Result: v.null()
 * ```
 *
 * @example Nullable Union
 * ```typescript
 * const schema = z.union([z.string(), z.null()]);
 * // stringConverter() + nullConverter() → v.union(v.string(), v.null())
 * ```
 *
 * @see {@link ZodConverter}
 * @see {@link nullableConverter} - Handles z.nullable() wrapper
 */
export const nullConverter: ZodConverter = () => v.null();

/**
 * Converts Zod NaN schemas to Convex v.float64() validators.
 *
 * NaN is treated as a special float64 value. Convex doesn't distinguish
 * NaN as a separate type - it's simply a float64 that satisfies Number.isNaN().
 *
 * @param schema - The ZodNaN schema to convert (unused)
 * @param context - Conversion context (unused for primitives)
 * @returns Convex float64 validator
 *
 * @remarks
 * - Type dispatch is performed by the registry; this converter simply maps to v.float64()
 * - NaN is stored as IEEE 754 NaN float64 value
 * - Convex doesn't validate NaN specifically - accepts any float64
 * - Runtime validation by Zod ensures value is actually NaN before storage
 *
 * @example Basic NaN
 * ```typescript
 * const schema = z.nan();
 * const validator = nanConverter(schema, context);
 * // Result: v.float64()
 * ```
 *
 * @example NaN Storage
 * ```typescript
 * const value = NaN;  // Validated by Zod
 * // Stored as: float64 NaN value
 * // Number.isNaN(storedValue) === true
 * ```
 *
 * @see {@link ZodConverter}
 */
export const nanConverter: ZodConverter = () => v.float64();

/**
 * Zod 4 String Format Converters
 *
 * Zod 4 introduced top-level string format functions (z.email(), z.uuid(), etc.)
 * as replacements for method chaining (.email(), .uuid()). These are subclasses
 * of ZodString with distinct constructor names for type discrimination.
 *
 * All string formats convert to v.string() as Convex validators only describe
 * storage format. Runtime validation happens at the Zod layer before storage.
 *
 * Supported formats (32 total):
 * - Email: z.email()
 * - UUID: z.uuid() - Strict RFC 9562/4122 validation
 * - GUID: z.guid() - Permissive 8-4-4-4-12 pattern
 * - URL: z.url(), z.httpUrl()
 * - IP addresses: z.ipv4(), z.ipv6()
 * - CIDR: z.cidrv4(), z.cidrv6()
 * - Encoding: z.base64(), z.base64url()
 * - Phone: z.e164()
 * - JWT: z.jwt()
 * - ISO formats: z.iso.date(), z.iso.time(), z.iso.datetime(), z.iso.duration()
 * - Identifiers: z.emoji(), z.nanoid(), z.cuid(), z.cuid2(), z.ulid(), z.xid(), z.ksuid()
 * - UUID variants: z.uuidv4(), z.uuidv6(), z.uuidv7(), z.uuidv8()
 * - Custom formats: z.hostname(), z.hex(), z.hash()
 *
 * @see https://zod.dev/upgrade-guides/zod-4#string-formats-promoted-to-top-level
 */

/**
 * All Zod 4 string format type names that map to v.string().
 * Used for loop-based registration in the converter registry.
 */
export const STRING_FORMAT_TYPES = [
  // Core formats
  'ZodEmail',
  'ZodUUID',
  'ZodGUID',
  'ZodURL',
  'ZodIPv4',
  'ZodIPv6',
  'ZodCIDRv4',
  'ZodCIDRv6',
  'ZodBase64',
  'ZodBase64URL',
  'ZodE164',
  'ZodJWT',
  'ZodISODate',
  'ZodISOTime',
  'ZodISODateTime',
  'ZodISODuration',
  // Additional formats
  'ZodHttpUrl',
  'ZodHostname',
  'ZodHex',
  'ZodEmoji',
  'ZodHash',
  'ZodCUID',
  'ZodCUID2',
  'ZodULID',
  'ZodNanoID',
  'ZodXID',
  'ZodKSUID',
  'ZodUUIDv4',
  'ZodUUIDv6',
  'ZodUUIDv7',
  'ZodUUIDv8',
  // Generic handler for custom string formats (hostname, hex, hash variants)
  'ZodCustomStringFormat',
] as const;

/**
 * Universal converter for all Zod 4 string format types.
 * All string formats map to v.string() as Convex only describes storage format.
 */
export const stringFormatConverter: ZodConverter = () => v.string();
