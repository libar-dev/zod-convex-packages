/**
 * @libar-dev/zod-convex-ids - Core ID Validation
 *
 * Convex ID validation using Zod v4 with proper type narrowing and branded types.
 * Provides compile-time and runtime type safety for Convex table references.
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This library file uses type-level `any` for metadata storage
 * and type branding utilities. These are TypeScript compilation-only constructs,
 * NOT runtime `any` values.
 *
 * CRITICAL DISTINCTION:
 * - Type-level: WeakMap<any>, type casting after brand() for type utilities (SAFE)
 * - Runtime-level: any in function parameters, business logic (UNSAFE)
 *
 * SAFETY: All runtime validator logic uses proper Zod types.
 * Type-level `any` in WeakMap enables flexible metadata storage without runtime cost.
 * Type casting after .brand() is required for TypeScript's type system limitations.
 */

import type { GenericId } from 'convex/values';
import { z } from 'zod';

/**
 * Metadata stored for Convex ID validators created with zid().
 * Used by zodToConvex to detect and convert zid() validators to v.id(tableName).
 */
export interface ZidMetadata {
  /** Discriminator for detecting Convex ID validators */
  isConvexId: true;
  /** The Convex table name for this ID validator */
  tableName: string;
}

/**
 * General metadata that can be stored for Zod validators.
 * Includes ZidMetadata for ID validators, plus additional fields
 * that may be used by other parts of the zod-convex ecosystem.
 */
interface ValidatorMetadata extends Partial<ZidMetadata> {
  /** Brand name for branded types */
  brand?: string;
  /** Original schema before transformation */
  originalSchema?: z.ZodTypeAny;
}

/**
 * Internal registry for storing validator metadata.
 * Uses WeakMap to prevent memory leaks when schemas are garbage collected.
 */
const metadata = new WeakMap<z.ZodTypeAny, ValidatorMetadata>();

/**
 * Registry helpers for accessing and storing validator metadata.
 *
 * Used internally by zodToConvex to detect ID validators and convert them
 * to proper Convex v.id() validators. Also useful for introspection tools
 * that need to detect relationship fields.
 *
 * @public
 */
export const registryHelpers = {
  /**
   * Get metadata for a Zod validator.
   *
   * @param type - Zod validator to look up
   * @returns Metadata object or undefined if not found
   *
   * @example
   * ```typescript
   * const userIdSchema = zid('users');
   * const meta = registryHelpers.getMetadata(userIdSchema);
   * // meta?.tableName === 'users'
   * // meta?.isConvexId === true
   * ```
   */
  getMetadata: (type: z.ZodTypeAny): ValidatorMetadata | undefined =>
    metadata.get(type),

  /**
   * Set metadata for a Zod validator.
   * Used internally by zid() to mark validators as Convex ID validators.
   *
   * @param type - Zod validator to store metadata for
   * @param meta - Metadata object to store
   */
  setMetadata: (type: z.ZodTypeAny, meta: ValidatorMetadata): void => {
    metadata.set(type, meta);
  },

  /**
   * Check if a Zod type is a Convex ID validator created with zid().
   *
   * @param type - Zod validator to check
   * @returns true if the validator is a Convex ID validator, false otherwise
   *
   * @example
   * ```typescript
   * const userIdSchema = zid('users');
   * const stringSchema = z.string();
   *
   * registryHelpers.isConvexId(userIdSchema); // true
   * registryHelpers.isConvexId(stringSchema); // false
   * ```
   */
  isConvexId: (type: z.ZodTypeAny): boolean => {
    const meta = metadata.get(type);
    return meta?.isConvexId === true;
  },
};

/**
 * Create a type-safe Zod validator for a Convex table ID.
 *
 * Uses Zod v4's native `.brand()` method combined with `.transform()` to create
 * a validator that provides both compile-time type safety (via `Id<TableName>`)
 * and runtime validation. The returned validator includes a `_tableName` property
 * for type-level introspection.
 *
 * The validator uses a string → refine → transform → brand → describe chain:
 * 1. Base string validation
 * 2. Refine to ensure non-empty string
 * 3. Transform to cast to GenericId<TableName>
 * 4. Brand with table-specific marker
 * 5. Describe with human-readable annotation for tooling
 *
 * This pattern aligns with Zod v4 best practices and ensures proper type narrowing
 * for Convex operations like ctx.db.get().
 *
 * @template TableName - The name of the Convex table (e.g., 'users', 'posts', 'comments')
 * @param tableName - The table name string
 * @returns A Zod validator that validates and types IDs for the specified table
 *
 * @example Basic Usage
 * ```typescript
 * import { zid } from '@libar-dev/zod-convex-ids';
 * import { z } from 'zod';
 *
 * const userIdSchema = zid('users');
 * type UserId = z.infer<typeof userIdSchema>; // Id<'users'>
 *
 * // Use in object schemas
 * const CommentSchema = z.object({
 *   text: z.string(),
 *   authorId: zid('users'),
 *   postId: zid('posts'),
 * });
 * ```
 *
 * @example Type-Safe Database Operations
 * ```typescript
 * import { mutation } from './_generated/server';
 * import { zodToConvex, zid } from '@libar-dev/zod-convex-ids';
 * import { z } from 'zod';
 *
 * export const getUser = mutation({
 *   args: zodToConvex(z.object({ userId: zid('users') })),
 *   handler: async (ctx, args) => {
 *     // args.userId is properly typed as Id<'users'>
 *     const user = await ctx.db.get(args.userId); // Type-safe!
 *     return user;
 *   },
 * });
 * ```
 *
 * @example Runtime Validation
 * ```typescript
 * const userIdSchema = zid('users');
 *
 * // Valid ID passes
 * const result1 = userIdSchema.safeParse('user_123abc');
 * // result1.success === true, result1.data is Id<'users'>
 *
 * // Invalid ID fails
 * const result2 = userIdSchema.safeParse('');
 * // result2.success === false with error message
 * ```
 *
 * @example Type-Level Table Name Access
 * ```typescript
 * const userIdSchema = zid('users');
 * type TableName = typeof userIdSchema._tableName; // 'users'
 * ```
 *
 * @remarks
 * - The validator only performs validation within Convex runtime context
 * - In tests, it accepts any non-empty string without Convex-specific validation
 * - Metadata is stored in a WeakMap for memory-efficient introspection
 * - The `.describe()` annotation is used by client-side tools for relationship detection
 *
 * @public
 */
export function zid<TableName extends string>(
  tableName: TableName
): z.ZodType<GenericId<TableName>> & { _tableName: TableName } {
  // Use the string → overwrite → brand pattern (Zod v4 best practice for type-only transforms)
  // .overwrite() instead of .transform() eliminates ZodPipe wrapper overhead (no memory cost)
  const baseSchema = z
    .string()
    .refine(val => val.length > 0, {
      message: `Invalid ID for table "${tableName}"`,
    })
    .overwrite(val => val) // Zero-cost type cast (no wrapper, same as transform but lighter)
    .brand(`ConvexId_${tableName}`) // Use native Zod v4 .brand() method
    // Add a human-readable marker for client-side introspection utilities
    // used in apps/native (e.g., to detect relationship fields in dynamic forms).
    .describe(`convexId:${tableName}`);

  // Store metadata for registry lookup so mapping can convert to v.id(tableName)
  registryHelpers.setMetadata(baseSchema, {
    isConvexId: true,
    tableName,
  });

  // Add the tableName property for type-level detection
  // @architectural-directive: library-generic-constraint
  // Reason: Type casting required after .brand() to add _tableName property
  // Impact: Type-level any for intermediate cast, final type is properly constrained

  const branded = baseSchema as any;
  branded._tableName = tableName;

  return branded as z.ZodType<GenericId<TableName>> & { _tableName: TableName };
}

/**
 * Type representing a Zod validator for a Convex table ID.
 *
 * This is the return type of the `zid()` function. It extends `z.ZodType<GenericId<TableName>>`
 * with a `_tableName` property for compile-time introspection.
 *
 * @template TableName - The name of the Convex table
 *
 * @example Type annotation
 * ```typescript
 * function processUserId(validator: Zid<'users'>) {
 *   const tableName = validator._tableName; // 'users'
 *   // ...
 * }
 * ```
 *
 * @example Inferring the ID type
 * ```typescript
 * const userIdSchema = zid('users');
 * type UserId = z.infer<typeof userIdSchema>; // Id<'users'>
 * ```
 */
export type Zid<TableName extends string> = ReturnType<typeof zid<TableName>>;
