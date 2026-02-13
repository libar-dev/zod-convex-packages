/**
 * @libar-dev/zod-convex-codecs - Bidirectional Type Codecs
 *
 * Encoding/decoding utilities for converting between Zod-typed data and Convex-safe JSON.
 * Provides automatic Date conversion and custom type support for Convex storage.
 *
 * Note: Type-level `any` in generic constraints enables codec abstraction over arbitrary
 * Zod schemas. All runtime values are validated via Zod schemas at function boundaries.
 */

import type { GenericValidator } from 'convex/values';
import {
  zodToConvex,
  findBaseCodec,
  asZodType,
} from '@libar-dev/zod-convex-core';
import type { ZodInternalAccess } from '@libar-dev/zod-convex-core';
import { z } from 'zod';

/**
 * Type representing the Convex-encoded form of a value.
 * Dates are converted to numbers (timestamps), arrays and objects are recursively converted.
 */
export type ConvexEncoded<T> = T extends Date
  ? number
  : T extends Array<infer U>
    ? ConvexEncoded<U>[]
    : T extends object
      ? { [K in keyof T]: ConvexEncoded<T[K]> }
      : T;

/**
 * Bidirectional codec for type-safe value encoding/decoding with Zod validation.
 *
 * Provides validator for Convex function args, encode() for preparing data for storage,
 * decode() for restoring data from storage, and pick() for creating subset codecs.
 *
 * @template T - The TypeScript type inferred from the Zod schema
 */
export type ConvexCodec<T> = {
  /** Convex validator for function args validation */
  validator: GenericValidator;
  /** Encode TypeScript value to Convex-safe JSON (Dates → timestamps, remove undefined) */
  encode: (value: T) => ConvexEncoded<T>;
  /** Decode Convex JSON to TypeScript value (timestamps → Dates) */
  decode: (value: ConvexEncoded<T>) => T;
  /** Create a codec for a subset of object fields */
  pick: <K extends keyof T>(keys: K[]) => ConvexCodec<Pick<T, K>>;
};

/**
 * Create a bidirectional codec for encoding/decoding values with Zod validation.
 *
 * Generates a codec that can convert between TypeScript values and Convex-safe JSON,
 * handling special types like Dates (to timestamps), removing undefined fields, and
 * providing type-safe pick operations for selecting subsets of object schemas.
 *
 * The codec includes a Convex validator for runtime validation, encode function for
 * preparing data for Convex storage, decode function for restoring data from Convex,
 * and pick method for creating subset codecs.
 *
 * @template T - The TypeScript type inferred from the Zod schema
 * @param schema - Zod schema to create codec for
 * @returns Codec with validator, encode, decode, and pick methods
 *
 * @example Basic Codec Usage
 * ```typescript
 * import { convexCodec } from '@libar-dev/zod-convex-codecs';
 * import { z } from 'zod';
 *
 * const UserCodec = convexCodec(z.object({
 *   name: z.string(),
 *   age: z.number(),
 *   createdAt: z.date(),
 * }));
 *
 * // Use in Convex mutation
 * export const createUser = mutation({
 *   args: UserCodec.validator,
 *   handler: async (ctx, args) => {
 *     const user = UserCodec.decode(args); // Restores Date objects
 *     return await ctx.db.insert('users', UserCodec.encode(user));
 *   },
 * });
 * ```
 *
 * @example Date Encoding/Decoding
 * ```typescript
 * const EventCodec = convexCodec(z.object({
 *   title: z.string(),
 *   scheduledAt: z.date(),
 * }));
 *
 * const event = { title: 'Meeting', scheduledAt: new Date() };
 * const encoded = EventCodec.encode(event);
 * // { title: 'Meeting', scheduledAt: 1701234567890 } (Unix timestamp)
 *
 * const decoded = EventCodec.decode(encoded);
 * // { title: 'Meeting', scheduledAt: Date object }
 * ```
 *
 * @example Pick Subset of Fields
 * ```typescript
 * const UserCodec = convexCodec(z.object({
 *   id: z.string(),
 *   name: z.string(),
 *   email: z.string(),
 *   role: z.enum(['admin', 'user']),
 * }));
 *
 * // Create codec for subset of fields
 * const PublicUserCodec = UserCodec.pick(['name', 'role']);
 * // or: UserCodec.pick({ name: true, role: true });
 * ```
 *
 * @remarks
 * - Automatically converts Date objects to Unix timestamps for Convex storage
 * - Removes undefined fields during encoding (Convex doesn't support undefined)
 * - Decode restores timestamps back to Date objects
 * - Pick method only works with ZodObject schemas, throws for other types
 * - Pick accepts both array format ['field1', 'field2'] and object format {field1: true}
 *
 * @public
 */
export function convexCodec<T>(schema: z.ZodType<T>): ConvexCodec<T> {
  const validator = zodToConvex(schema) as GenericValidator;

  return {
    validator,
    encode: (value: T): ConvexEncoded<T> => toConvexJS(schema, value),
    decode: (value: ConvexEncoded<T>): T => fromConvexJS(value, schema),
    pick: <K extends keyof T>(
      keys: K[] | Record<K, true>
    ): ConvexCodec<Pick<T, K>> => {
      if (!(schema instanceof z.ZodObject)) {
        throw new Error('pick() can only be called on object schemas');
      }
      // Handle both array and object formats
      const pickObj = Array.isArray(keys)
        ? keys.reduce(
            (acc, k) => ({ ...acc, [k]: true }),
            {} as Record<K, true>
          )
        : keys;
      const pickedSchema = schema.pick(pickObj as Record<string, true>);
      return convexCodec(pickedSchema) as ConvexCodec<Pick<T, K>>;
    },
  };
}

/**
 * Convert JavaScript values to Convex-safe JSON format.
 *
 * Handles special conversions required for Convex storage including Date to timestamp
 * conversion, undefined field removal, and schema-aware encoding for complex types.
 * Can be used with or without a schema for basic or schema-aware conversion.
 *
 * When called with a schema, performs schema-aware conversion using registered codecs
 * and proper handling of custom types. Without a schema, performs basic conversion
 * handling only Dates and undefined values.
 *
 * @param schema - Optional Zod schema for schema-aware conversion
 * @param value - Value to convert (if schema provided) or value to convert (if no schema)
 * @returns Convex-safe JSON value
 *
 * @example Basic Conversion (No Schema)
 * ```typescript
 * import { toConvexJS } from '@libar-dev/zod-convex-codecs';
 *
 * const data = {
 *   name: 'John',
 *   age: 30,
 *   createdAt: new Date(),
 *   optional: undefined, // Will be removed
 * };
 *
 * const convexSafe = toConvexJS(data);
 * // { name: 'John', age: 30, createdAt: 1701234567890 }
 * // undefined fields automatically removed
 * ```
 *
 * @example Schema-Aware Conversion
 * ```typescript
 * const EventSchema = z.object({
 *   title: z.string(),
 *   startDate: z.date(),
 *   tags: z.array(z.string()),
 * });
 *
 * const event = {
 *   title: 'Conference',
 *   startDate: new Date('2024-12-01'),
 *   tags: ['tech', 'ai'],
 * };
 *
 * const encoded = toConvexJS(EventSchema, event);
 * // Uses schema to guide conversion, handles nested structures
 * ```
 *
 * @example Nested Objects and Arrays
 * ```typescript
 * const data = {
 *   users: [
 *     { name: 'Alice', joinedAt: new Date() },
 *     { name: 'Bob', joinedAt: new Date() },
 *   ],
 *   metadata: {
 *     lastUpdated: new Date(),
 *     version: 2,
 *   },
 * };
 *
 * const encoded = toConvexJS(data);
 * // Recursively converts all Date objects in nested structures
 * ```
 *
 * @remarks
 * - Date objects are converted to Unix timestamps (milliseconds)
 * - undefined values are removed (Convex doesn't support undefined)
 * - null values are preserved
 * - With schema: uses registered codecs for custom type handling
 * - Without schema: performs basic conversion only
 * - Recursively processes nested objects and arrays
 *
 * @public
 */
// Function overloads for type-safe conversion
/** Schema-aware conversion (primary use case) */
export function toConvexJS<T>(schema: z.ZodType<T>, value: T): ConvexEncoded<T>;
/** Basic conversion without schema */
export function toConvexJS<T>(value: T): ConvexEncoded<T>;
/** Implementation */
export function toConvexJS<T>(
  schemaOrValue: z.ZodType<T> | T,
  value?: T
): ConvexEncoded<T> {
  // If only one argument, do basic conversion
  if (value === undefined) {
    return basicToConvex(schemaOrValue) as ConvexEncoded<T>;
  }

  // Use schema-aware conversion
  return schemaToConvex(value, schemaOrValue as z.ZodType) as ConvexEncoded<T>;
}

function basicToConvex(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (value instanceof Date) return value.getTime();

  if (Array.isArray(value)) {
    return value.map(basicToConvex);
  }

  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        result[k] = basicToConvex(v);
      }
    }
    return result;
  }

  return value;
}

/**
 * Unwrap optional/nullable/default wrapper schemas to get the inner schema.
 * Returns null if the schema is not a wrapper type.
 */
function unwrapSchema(
  schema: z.ZodType
): z.ZodType | null {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    const inner = schema.unwrap();
    return asZodType(inner);
  }
  return null;
}

/**
 * Internal schema-aware conversion function.
 * Uses `unknown` internally for recursive schema traversal.
 */
function schemaToConvex(value: unknown, schema: z.ZodType): unknown {
  if (value === undefined || value === null) return value;

  // Check base codec registry first
  const codec = findBaseCodec(schema);
  if (codec) {
    return codec.toConvex(value, schema);
  }

  // Handle wrapper types (optional, nullable, default)
  const innerSchema = unwrapSchema(schema);
  if (innerSchema) {
    return schemaToConvex(value, innerSchema);
  }

  // Note: ZodDate is handled by the date codec in the registry via findBaseCodec above

  // Handle arrays
  if (schema instanceof z.ZodArray) {
    if (!Array.isArray(value)) return value;
    return value.map((item: unknown) =>
      schemaToConvex(item, schema.element as z.ZodType)
    );
  }

  // Handle objects
  if (schema instanceof z.ZodObject) {
    if (!value || typeof value !== 'object') return value;
    const shape = schema.shape as Record<string, z.ZodType>;
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = shape[k] ? schemaToConvex(v, shape[k]) : basicToConvex(v);
      }
    }
    return result;
  }

  // Handle discriminated unions (more efficient than regular unions)
  if (schema instanceof z.ZodDiscriminatedUnion) {
    if (value && typeof value === 'object') {
      // @architectural-directive: library-generic-constraint
      // Zod v4 internal API access required for discriminator - no public API available
      const discriminator = (schema as unknown as ZodInternalAccess)._zod?.def?.discriminator;
      if (discriminator) {
        const discriminatorValue = (value as Record<string, unknown>)[discriminator];
        // Find matching option by discriminator value
        for (const option of schema.options as z.ZodType[]) {
          if (option instanceof z.ZodObject) {
            const discField = (option.shape as Record<string, z.ZodType>)[discriminator];
            if (discField instanceof z.ZodLiteral && discField.value === discriminatorValue) {
              return schemaToConvex(value, option);
            }
          }
        }
      }
    }
    // Fall through to basic conversion if no match found
  }

  // Handle regular unions
  if (schema instanceof z.ZodUnion) {
    // Use safeParse instead of try-catch for better performance
    for (const option of schema.options as z.ZodType[]) {
      const result = option.safeParse(value);
      if (result.success) {
        return schemaToConvex(value, option);
      }
    }
  }

  // Handle tuples (convert to object with _0, _1, etc. keys to match core converter)
  if (schema instanceof z.ZodTuple) {
    if (!Array.isArray(value)) return value;
    // @architectural-directive: library-generic-constraint
    // Zod v4 internal API access required for tuple items - no public API available
    const items = (schema as unknown as ZodInternalAccess)._zod?.def?.items;
    if (items) {
      const result: Record<string, unknown> = {};
      items.forEach((itemSchema: z.ZodType, index: number) => {
        const tupleValue = value[index];
        if (tupleValue !== undefined) {
          result[`_${index}`] = schemaToConvex(tupleValue, itemSchema);
        }
      });
      return result;
    }
  }

  // Handle records
  if (schema instanceof z.ZodRecord) {
    if (!value || typeof value !== 'object') return value;
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = schemaToConvex(v, schema.valueType as z.ZodType);
      }
    }
    return result;
  }

  // Default passthrough
  return basicToConvex(value);
}

/**
 * Convert Convex JSON back to JavaScript values with proper types.
 *
 * Reverses the encoding performed by toConvexJS, restoring timestamps to Date objects
 * and handling schema-specific decoding for complex types. Requires a schema to perform
 * schema-aware decoding with registered codec support.
 *
 * Uses the schema to identify Date fields and other special types that need restoration
 * after retrieval from Convex storage. Handles nested structures, arrays, objects,
 * unions, and custom types registered in the codec registry.
 *
 * @param value - Convex JSON value to decode
 * @param schema - Zod schema for schema-aware decoding
 * @returns Decoded JavaScript value with proper types
 *
 * @example Basic Decoding
 * ```typescript
 * import { fromConvexJS } from '@libar-dev/zod-convex-codecs';
 * import { z } from 'zod';
 *
 * const EventSchema = z.object({
 *   title: z.string(),
 *   scheduledAt: z.date(),
 * });
 *
 * const convexData = {
 *   title: 'Meeting',
 *   scheduledAt: 1701234567890, // Unix timestamp
 * };
 *
 * const decoded = fromConvexJS(convexData, EventSchema);
 * // { title: 'Meeting', scheduledAt: Date object }
 * ```
 *
 * @example Nested Structures
 * ```typescript
 * const UserSchema = z.object({
 *   profile: z.object({
 *     name: z.string(),
 *     joinedAt: z.date(),
 *   }),
 *   events: z.array(z.object({
 *     title: z.string(),
 *     date: z.date(),
 *   })),
 * });
 *
 * const convexData = {
 *   profile: { name: 'Alice', joinedAt: 1701234567890 },
 *   events: [
 *     { title: 'Event 1', date: 1701234567890 },
 *     { title: 'Event 2', date: 1701234599999 },
 *   ],
 * };
 *
 * const decoded = fromConvexJS(convexData, UserSchema);
 * // All timestamps restored to Date objects
 * ```
 *
 * @example Union Type Decoding
 * ```typescript
 * const DataSchema = z.union([
 *   z.object({ type: z.literal('text'), content: z.string() }),
 *   z.object({ type: z.literal('timestamp'), value: z.date() }),
 * ]);
 *
 * const convexData = { type: 'timestamp', value: 1701234567890 };
 * const decoded = fromConvexJS(convexData, DataSchema);
 * // { type: 'timestamp', value: Date object }
 * // Automatically detects correct union member and decodes
 * ```
 *
 * @remarks
 * - Timestamps (numbers) are converted to Date objects for z.date() fields
 * - Uses registered codecs for custom type decoding
 * - Handles wrapper types (optional, nullable, default) transparently
 * - For unions, tries each option until one validates successfully
 * - Recursively processes nested objects, arrays, and records
 * - Transform and pipe types fall back to passthrough if not registered
 *
 * @public
 */
export function fromConvexJS<T>(
  value: ConvexEncoded<T>,
  schema: z.ZodType<T>
): T {
  return fromConvexJSInternal(value, schema) as T;
}

/**
 * Internal implementation of fromConvexJS.
 * Uses `unknown` internally to handle the runtime type transformations.
 */
function fromConvexJSInternal(value: unknown, schema: z.ZodType): unknown {
  if (value === undefined || value === null) return value;

  // Check base codec registry first
  const codec = findBaseCodec(schema);
  if (codec) {
    return codec.fromConvex(value, schema);
  }

  // Handle wrapper types (optional, nullable, default)
  const innerSchema = unwrapSchema(schema);
  if (innerSchema) {
    return fromConvexJSInternal(value, innerSchema);
  }

  // Note: ZodDate is handled by the date codec in the registry via findBaseCodec above
  // The isDateSchema check is also handled through the codec registry

  // Handle arrays
  if (schema instanceof z.ZodArray) {
    if (!Array.isArray(value)) return value;
    return value.map((item: unknown) =>
      fromConvexJSInternal(item, schema.element as z.ZodType)
    );
  }

  // Handle objects
  if (schema instanceof z.ZodObject) {
    if (!value || typeof value !== 'object') return value;
    const shape = schema.shape as Record<string, z.ZodType>;
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = shape[k] ? fromConvexJSInternal(v, shape[k]) : v;
    }
    return result;
  }

  // Handle discriminated unions (more efficient than regular unions)
  if (schema instanceof z.ZodDiscriminatedUnion) {
    if (value && typeof value === 'object') {
      // @architectural-directive: library-generic-constraint
      // Zod v4 internal API access required for discriminator - no public API available
      const discriminator = (schema as unknown as ZodInternalAccess)._zod?.def?.discriminator;
      if (discriminator) {
        const discriminatorValue = (value as Record<string, unknown>)[discriminator];
        // Find matching option by discriminator value
        for (const option of schema.options as z.ZodType[]) {
          if (option instanceof z.ZodObject) {
            const discField = (option.shape as Record<string, z.ZodType>)[discriminator];
            if (discField instanceof z.ZodLiteral && discField.value === discriminatorValue) {
              return fromConvexJSInternal(value, option);
            }
          }
        }
      }
    }
    // Fall through to basic passthrough if no match found
  }

  // Handle regular unions
  if (schema instanceof z.ZodUnion) {
    // Use safeParse instead of try-catch for better performance
    for (const option of schema.options as z.ZodType[]) {
      const decoded = fromConvexJSInternal(value, option);
      const result = option.safeParse(decoded);
      if (result.success) {
        return decoded;
      }
    }
  }

  // Handle tuples (convert from object with _0, _1 keys back to array)
  if (schema instanceof z.ZodTuple) {
    if (!value || typeof value !== 'object') return value;
    // @architectural-directive: library-generic-constraint
    // Zod v4 internal API access required for tuple items - no public API available
    const items = (schema as unknown as ZodInternalAccess)._zod?.def?.items;
    if (items) {
      return items.map((itemSchema, index) => {
        const key = `_${index}`;
        const tupleValue = (value as Record<string, unknown>)[key];
        return tupleValue !== undefined ? fromConvexJSInternal(tupleValue, itemSchema) : undefined;
      });
    }
  }

  // Handle records
  if (schema instanceof z.ZodRecord) {
    if (!value || typeof value !== 'object') return value;
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = fromConvexJSInternal(v, schema.valueType as z.ZodType);
    }
    return result;
  }

  // Handle effects and transforms
  if (schema instanceof z.ZodTransform || schema instanceof z.ZodPipe) {
    // Cannot access inner schema without _def, return value as-is
    return value;
  }

  return value;
}
