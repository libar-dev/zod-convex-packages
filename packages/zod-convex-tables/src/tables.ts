/**
 * @libar-dev/zod-convex-tables - Zod Table Definitions
 *
 * @architectural-directive: schema-composition-utility
 * Utilities for creating Convex table definitions with Zod schemas.
 * Provides helpers for document schemas with system fields (_id, _creationTime).
 *
 * MIT License
 */

import {
  type ConvexValidatorFromZodFieldsAuto,
  zodToConvexFields,
} from '@libar-dev/zod-convex-core';
import { zid } from '@libar-dev/zod-convex-ids';
import { Table } from 'convex-helpers/server';
import { z } from 'zod';

/**
 * Helper to create a Zod schema for a Convex document (includes _id and _creationTime).
 *
 * Adds the Convex system fields to any Zod object schema:
 * - `_id`: Type-safe ID validator using `zid(tableName)`
 * - `_creationTime`: Number timestamp
 *
 * @param tableName - The Convex table name (used for _id typing)
 * @param schema - The base Zod object schema
 * @returns Extended schema with _id and _creationTime fields
 *
 * @example
 * ```typescript
 * const UserSchema = z.object({
 *   name: z.string(),
 *   email: z.string().email(),
 * });
 *
 * const UserDocSchema = zodDoc('users', UserSchema);
 * // Result: z.object({ name, email, _id: zid('users'), _creationTime: z.number() })
 *
 * type UserDoc = z.infer<typeof UserDocSchema>;
 * // { name: string; email: string; _id: Id<'users'>; _creationTime: number }
 * ```
 */
/**
 * @architectural-directive: library-generic-constraint - Type cast required because
 * schema.extend() cannot prove the intersection type matches Shape & system fields.
 */
export function zodDoc<TableName extends string, Shape extends z.ZodRawShape>(
  tableName: TableName,
  schema: z.ZodObject<Shape>
): z.ZodObject<
  Shape & {
    _id: ReturnType<typeof zid<TableName>>;
    _creationTime: z.ZodNumber;
  }
> {
  return schema.extend({
    _id: zid(tableName),
    _creationTime: z.number(),
  }) as z.ZodObject<
    Shape & {
      _id: ReturnType<typeof zid<TableName>>;
      _creationTime: z.ZodNumber;
    }
  >;
}

/**
 * Helper to create nullable doc schema (document or null).
 *
 * Useful for query return types where a document may not exist.
 *
 * @param tableName - The Convex table name
 * @param schema - The base Zod object schema
 * @returns Union of document schema with z.null()
 *
 * @example
 * ```typescript
 * const UserDocOrNullSchema = zodDocOrNull('users', UserSchema);
 *
 * // Use as query return type
 * export const getUser = query({
 *   args: { id: v.id('users') },
 *   handler: async (ctx, { id }) => ctx.db.get(id),
 *   returns: UserDocOrNullSchema,
 * });
 * ```
 */
/**
 * @architectural-directive: library-generic-constraint
 * Return type uses z.ZodUnion to properly type the union of document schema or null.
 */
export function zodDocOrNull<
  TableName extends string,
  Shape extends z.ZodRawShape,
>(
  tableName: TableName,
  schema: z.ZodObject<Shape>
): z.ZodUnion<
  [
    z.ZodObject<
      Shape & {
        _id: ReturnType<typeof zid<TableName>>;
        _creationTime: z.ZodNumber;
      }
    >,
    z.ZodNull,
  ]
> {
  return z.union([zodDoc(tableName, schema), z.null()]);
}

/**
 * Type for the return value of zodTable.
 *
 * Combines the convex-helpers Table properties with:
 * - `shape`: The raw Zod shape for utility usage
 * - `zDoc`: A Zod schema including _id and _creationTime
 */
type ZodTableReturn<
  TableName extends string,
  Shape extends Record<string, z.ZodTypeAny>,
> = ReturnType<
  typeof Table<ConvexValidatorFromZodFieldsAuto<Shape>, TableName>
> & {
  shape: Shape;
  zDoc: ReturnType<typeof zodDoc<TableName, Shape>>;
};

/**
 * Creates a Convex table definition from a Zod schema shape.
 *
 * This is the recommended way to define tables. It:
 * - Converts your Zod shape to Convex validators
 * - Creates a `Table` object from convex-helpers
 * - Provides a `.zDoc` schema with _id and _creationTime for type inference
 * - Preserves the raw `.shape` for use with pick/omit utilities
 *
 * @param name - The table name (used in schema.ts and for _id typing)
 * @param shape - Raw Zod shape object (not wrapped in z.object())
 * @returns Table object with Convex validators and Zod document schema
 *
 * @example Basic Usage
 * ```typescript
 * export const Users = zodTable('users', {
 *   name: z.string(),
 *   email: z.string().email(),
 *   role: z.enum(['admin', 'user']),
 * });
 *
 * // Use in schema.ts:
 * export default defineSchema({
 *   users: Users.table,
 * });
 *
 * // Type-safe document:
 * type User = z.infer<typeof Users.zDoc>;
 * // { name: string; email: string; role: 'admin' | 'user'; _id: Id<'users'>; _creationTime: number }
 * ```
 *
 * @example With Pick Utilities
 * ```typescript
 * import { safePick } from '@libar-dev/zod-convex-tables';
 *
 * // Pick fields for a specific use case
 * const PublicUserSchema = safePick(z.object(Users.shape), ['name', 'email']);
 * ```
 *
 * @example Query Return Types
 * ```typescript
 * export const getUser = query({
 *   args: { id: v.id('users') },
 *   handler: async (ctx, { id }) => ctx.db.get(id),
 *   returns: Users.zDoc.nullable(),
 * });
 *
 * export const listUsers = query({
 *   handler: async (ctx) => ctx.db.query('users').collect(),
 *   returns: z.array(Users.zDoc),
 * });
 * ```
 *
 * @see {@link zodDoc} for adding document fields to existing schemas
 * @see {@link safePick} for extracting subsets of schemas
 * @see {@link safeOmit} for removing fields from schemas
 */
export function zodTable<
  TableName extends string,
  Shape extends Record<string, z.ZodTypeAny>,
>(name: TableName, shape: Shape): ZodTableReturn<TableName, Shape> {
  // Convert Zod shape to Convex validators
  const convexFields = zodToConvexFields(shape);

  // Create the Table from convex-helpers
  const table = Table(name, convexFields);

  // Return with shape and zDoc for utility usage
  return Object.assign(table, {
    shape,
    zDoc: zodDoc(name, z.object(shape)),
  }) as ZodTableReturn<TableName, Shape>;
}
