/**
 * @libar-dev/zod-convex-core - Utility Functions
 *
 * Utility functions for Zod to Convex validator conversion.
 * Includes strict mode helpers for security best practices.
 */

import { z } from 'zod';

/**
 * Type-safe object key picker utility.
 *
 * Creates a new object containing only the specified keys from the source object.
 * Keys that don't exist in the source are ignored. This is a runtime helper that
 * maintains type safety through TypeScript generics.
 *
 * @template T - The source object type
 * @template K - The keys to pick (must be keys of T)
 * @param obj - Source object to pick from
 * @param keys - Array of keys to pick
 * @returns New object with only the specified keys
 *
 * @example Basic Usage
 * ```typescript
 * import { pick } from '@libar-dev/zod-convex-core';
 *
 * const user = {
 *   id: '123',
 *   name: 'Alice',
 *   email: 'alice@example.com',
 *   password: 'secret',
 * };
 *
 * const publicUser = pick(user, ['id', 'name']);
 * // { id: '123', name: 'Alice' }
 * ```
 *
 * @example With Missing Keys
 * ```typescript
 * const data = { a: 1, b: 2 };
 * const result = pick(data, ['a', 'c']); // 'c' doesn't exist
 * // { a: 1 } (missing keys are ignored)
 * ```
 *
 * @example Type Safety
 * ```typescript
 * type User = { id: string; name: string; email: string };
 * const user: User = { id: '1', name: 'Bob', email: 'bob@test.com' };
 *
 * // TypeScript enforces valid keys
 * const result = pick(user, ['id', 'name']); // OK
 * const invalid = pick(user, ['id', 'invalid']); // Type error
 * ```
 *
 * @remarks
 * - Keys that don't exist in source are silently ignored
 * - Returns a new object (doesn't mutate source)
 * - Type-safe through TypeScript generics
 * - Used internally by convexCodec.pick() method
 *
 * @public
 */
export function pick<T extends Record<string, any>, K extends keyof T>(
  obj: T,
  keys: ReadonlyArray<K>
): Pick<T, K> {
  const result = {} as Pick<T, K>;
  for (const key of keys) {
    if (key in obj) result[key] = obj[key];
  }
  return result;
}

/**
 * Type-safe object key omission utility.
 *
 * Creates a new object excluding the specified keys from the source object.
 * Keys that don't exist in the source are ignored. This is a runtime helper that
 * maintains type safety through TypeScript generics.
 *
 * This is the counterpart to pick() - while pick() includes only specified keys,
 * omit() excludes them. Both are common data transformation patterns found in
 * libraries like Lodash and Ramda.
 *
 * @template T - The source object type
 * @template K - The keys to omit (must be keys of T)
 * @param obj - Source object to omit from
 * @param keys - Array of keys to exclude
 * @returns New object without the specified keys
 *
 * @example Basic Usage - Single Key
 * ```typescript
 * import { omit } from '@libar-dev/zod-convex-core';
 *
 * const user = {
 *   id: '123',
 *   name: 'Alice',
 *   email: 'alice@example.com',
 *   password: 'secret',
 * };
 *
 * const publicUser = omit(user, ['password']);
 * // { id: '123', name: 'Alice', email: 'alice@example.com' }
 * ```
 *
 * @example Multiple Keys Omission
 * ```typescript
 * const user = {
 *   id: '123',
 *   name: 'Alice',
 *   email: 'alice@example.com',
 *   password: 'secret',
 *   internalNotes: 'VIP customer',
 * };
 *
 * const publicUser = omit(user, ['password', 'internalNotes']);
 * // { id: '123', name: 'Alice', email: 'alice@example.com' }
 * ```
 *
 * @example With Non-Existent Keys
 * ```typescript
 * const data = { a: 1, b: 2, c: 3 };
 * const result = omit(data, ['b', 'd']); // 'd' doesn't exist
 * // { a: 1, c: 3 } (non-existent keys are silently ignored)
 * ```
 *
 * @example Type Safety
 * ```typescript
 * type User = { id: string; name: string; email: string; password: string };
 * const user: User = {
 *   id: '1',
 *   name: 'Bob',
 *   email: 'bob@test.com',
 *   password: 'secret123'
 * };
 *
 * // TypeScript enforces valid keys
 * const result = omit(user, ['password']); // OK - result type is Omit<User, 'password'>
 * const invalid = omit(user, ['nonexistent']); // Type error
 * ```
 *
 * @remarks
 * - Keys that don't exist in source are silently ignored
 * - Returns a new object (doesn't mutate source)
 * - Type-safe through TypeScript generics
 * - Counterpart to pick() - use omit() for exclusion, pick() for inclusion
 * - More efficient than pick() when excluding fewer keys than you'd include
 *
 * @public
 */
export function omit<T extends Record<string, any>, K extends keyof T>(
  obj: T,
  keys: ReadonlyArray<K>
): Omit<T, K> {
  const result = { ...obj };
  for (const key of keys) {
    delete result[key];
  }
  return result as Omit<T, K>;
}

/**
 * Create a typed identity function for return value validation.
 *
 * Returns a function that accepts a value and returns it unchanged, but with
 * TypeScript type inference based on the provided Zod schema's input type.
 * Useful for ensuring handler return values match expected schema shapes.
 *
 * This is a type-level helper that doesn't perform runtime validation - it only
 * helps TypeScript infer the correct return type for handlers.
 *
 * @template R - The Zod schema type for return values
 * @returns Identity function typed to the schema's input type
 *
 * @example Basic Usage
 * ```typescript
 * import { returnsAs } from '@libar-dev/zod-convex-core';
 * import { z } from 'zod';
 *
 * const UserSchema = z.object({
 *   id: z.string(),
 *   name: z.string(),
 *   email: z.string(),
 * });
 *
 * const returns = returnsAs<typeof UserSchema>();
 *
 * // In mutation/query handler
 * return returns({
 *   id: '123',
 *   name: 'Alice',
 *   email: 'alice@test.com',
 * }); // TypeScript validates shape matches schema
 * ```
 *
 * @example Type Error Detection
 * ```typescript
 * const EventSchema = z.object({
 *   title: z.string(),
 *   date: z.date(),
 * });
 *
 * const returns = returnsAs<typeof EventSchema>();
 *
 * // Type error: missing 'date' field
 * return returns({
 *   title: 'Meeting',
 * });
 *
 * // Type error: wrong type for 'date'
 * return returns({
 *   title: 'Meeting',
 *   date: '2024-12-01', // Should be Date object
 * });
 * ```
 *
 * @remarks
 * - No runtime validation (only TypeScript type checking)
 * - Uses z.input<R> to infer expected input type
 * - Useful for ensuring handler returns match schema expectations
 * - Identity function (returns value unchanged)
 * - Helps catch type mismatches at compile time
 *
 * @public
 */
export function returnsAs<R extends z.ZodTypeAny>() {
  return <T extends z.input<R>>(v: T) => v;
}

/**
 * Format Zod validation errors into a consistent, serializable structure.
 *
 * Converts ZodError objects into a clean, JSON-serializable format suitable for
 * logging, error responses, and debugging. Optionally flattens the error structure
 * and removes circular references that can cause serialization issues.
 *
 * Each issue includes the field path (dot-notation), error code, and message.
 * The flattened structure provides a simpler view of field-level and form-level errors.
 *
 * @param error - ZodError instance to format
 * @param context - Optional context label (e.g., 'args', 'returns', 'input')
 * @param options - Optional configuration
 * @param options.flatten - Whether to include flattened error structure (default: true)
 * @returns Formatted error object with issues array and optional flattened view
 *
 * @example Basic Error Formatting (with flatten)
 * ```typescript
 * import { formatZodIssues } from '@libar-dev/zod-convex-core';
 * import { z } from 'zod';
 *
 * const UserSchema = z.object({
 *   name: z.string(),
 *   age: z.number().min(0),
 * });
 *
 * const result = UserSchema.safeParse({ name: 'Alice', age: -5 });
 * if (!result.success) {
 *   const formatted = formatZodIssues(result.error, 'args');
 *   console.log(formatted);
 *   // {
 *   //   error: 'ZodValidationError',
 *   //   context: 'args',
 *   //   issues: [{ path: 'age', code: 'too_small', message: '...' }],
 *   //   flatten: { fieldErrors: { age: ['...'] }, formErrors: [] }
 *   // }
 * }
 * ```
 *
 * @example Without Flattening (Performance Optimization)
 * ```typescript
 * // When you only need the issues array, disable flattening for better performance
 * const result = UserSchema.safeParse({ name: 'Alice', age: -5 });
 * if (!result.success) {
 *   const formatted = formatZodIssues(result.error, 'args', { flatten: false });
 *   console.log(formatted);
 *   // {
 *   //   error: 'ZodValidationError',
 *   //   context: 'args',
 *   //   issues: [{ path: 'age', code: 'too_small', message: '...' }]
 *   //   // No 'flatten' property - saves processing time
 *   // }
 * }
 * ```
 *
 * @example Nested Path Formatting
 * ```typescript
 * const ProfileSchema = z.object({
 *   user: z.object({
 *     details: z.object({
 *       email: z.string().email(),
 *     }),
 *   }),
 * });
 *
 * const result = ProfileSchema.safeParse({
 *   user: { details: { email: 'invalid' } }
 * });
 *
 * if (!result.success) {
 *   const formatted = formatZodIssues(result.error);
 *   // issues[0].path === 'user.details.email'
 * }
 * ```
 *
 * @example Error Response Usage
 * ```typescript
 * export const createUser = mutation({
 *   args: zodToConvex(UserSchema),
 *   handler: async (ctx, args) => {
 *     const validation = DetailedUserSchema.safeParse(args);
 *     if (!validation.success) {
 *       return {
 *         success: false,
 *         error: formatZodIssues(validation.error, 'input'),
 *       };
 *     }
 *     // Process valid data...
 *   },
 * });
 * ```
 *
 * @remarks
 * - Converts issue paths to dot-notation strings (e.g., 'user.email')
 * - Flatten provides a simplified error structure for easier debugging
 * - Context parameter helps identify validation stage
 * - Flatten structure separates field-level and form-level errors
 * - Flatten defaults to true for backward compatibility
 * - Disable flatten for performance when only issues array is needed
 *
 * @public
 */
export function formatZodIssues(
  error: z.ZodError,
  context?: 'args' | 'returns' | 'input' | 'output' | 'codec',
  options?: { flatten?: boolean }
): {
  error: string;
  context: 'args' | 'returns' | 'input' | 'output' | 'codec' | undefined;
  issues: Array<{ path: string; code: string; message: string }>;
  flatten?: ReturnType<z.ZodError['flatten']>;
} {
  const shouldFlatten = options?.flatten !== false; // Default to true

  const result: {
    error: string;
    context: 'args' | 'returns' | 'input' | 'output' | 'codec' | undefined;
    issues: Array<{ path: string; code: string; message: string }>;
    flatten?: ReturnType<z.ZodError['flatten']>;
  } = {
    error: 'ZodValidationError',
    context,
    issues: error.issues.map(issue => ({
      path: Array.isArray(issue.path)
        ? issue.path.join('.')
        : String(issue.path ?? ''),
      code: issue.code,
      message: issue.message,
    })),
  };

  // Only include flatten when requested
  if (shouldFlatten) {
    // Flattened errors are already JSON-serializable; no round-trip needed
    result.flatten = error.flatten();
  }

  return result;
}

/**
 * Ensure a ZodObject schema uses strict mode.
 *
 * Security best practice: Always use `.strict()` on object schemas to prevent
 * data pollution from external sources (e.g., AI providers, user input).
 *
 * Returns the schema with `.strict()` applied. If the schema is already strict,
 * returns it unchanged.
 *
 * @template T - The Zod object shape type
 * @param schema - ZodObject schema to make strict
 * @returns Schema with strict mode enforced
 *
 * @example Basic Usage
 * ```typescript
 * import { ensureStrict } from '@libar-dev/zod-convex-core';
 * import { z } from 'zod';
 *
 * const UserSchema = z.object({
 *   name: z.string(),
 *   email: z.string().email(),
 * });
 *
 * // Ensure strict mode (safe to call multiple times)
 * const StrictUserSchema = ensureStrict(UserSchema);
 *
 * // Now rejects unknown fields
 * StrictUserSchema.parse({ name: 'Alice', email: 'alice@test.com', extra: 'bad' });
 * // throws: Unrecognized key(s) in object: 'extra'
 * ```
 *
 * @example With Already-Strict Schema
 * ```typescript
 * const StrictSchema = z.object({ id: z.string() }).strict();
 * const result = ensureStrict(StrictSchema); // Returns unchanged
 * ```
 *
 * @remarks
 * - Safe to call multiple times on the same schema
 * - Prevents data pollution from AI providers and external APIs
 * - Aligns with main repo's security patterns (416+ strict schemas)
 * - Use for all schemas handling external data
 *
 * @public
 */
export function ensureStrict<T extends z.ZodRawShape>(
  schema: z.ZodObject<T>
): ReturnType<typeof schema.strict> {
  return schema.strict();
}

/**
 * Create a strict Zod object schema.
 *
 * Convenience function that combines `z.object()` and `.strict()` in one call.
 * Use this as the default way to create object schemas for maximum security.
 *
 * Security benefit: Prevents data pollution by rejecting unknown fields upfront.
 *
 * @template T - The Zod object shape type
 * @param shape - Object shape definition
 * @returns Strict ZodObject schema
 *
 * @example Basic Schema Creation
 * ```typescript
 * import { createStrictSchema } from '@libar-dev/zod-convex-core';
 * import { z } from 'zod';
 *
 * const UserSchema = createStrictSchema({
 *   name: z.string(),
 *   email: z.string().email(),
 *   age: z.number().optional(),
 * });
 *
 * // Equivalent to:
 * const UserSchema = z.object({
 *   name: z.string(),
 *   email: z.string().email(),
 *   age: z.number().optional(),
 * }).strict();
 * ```
 *
 * @example With ID Validators
 * ```typescript
 * import { createIdValidators } from '@libar-dev/zod-convex-ids';
 *
 * const ids = createIdValidators({ user: 'users' });
 *
 * const CreateUserSchema = createStrictSchema({
 *   name: z.string(),
 *   email: z.string().email(),
 *   companyId: ids.companyId(),
 * });
 * ```
 *
 * @example Rejects Unknown Fields
 * ```typescript
 * const Schema = createStrictSchema({
 *   id: z.string(),
 *   value: z.number(),
 * });
 *
 * // This will throw
 * Schema.parse({
 *   id: '123',
 *   value: 42,
 *   unknown: 'field' // ❌ Unrecognized key
 * });
 * ```
 *
 * @remarks
 * - Recommended default for all object schema creation
 * - Prevents accidental acceptance of extra fields
 * - Aligns with main repo's 416+ strict schemas pattern
 * - Use for table schemas, function args, and API responses
 *
 * @public
 */
export function createStrictSchema<T extends z.ZodRawShape>(
  shape: T
): ReturnType<ReturnType<typeof z.object<T>>['strict']> {
  return z.object(shape).strict();
}

/**
 * Re-export zodInternals for root-level imports.
 *
 * Provides access to Zod's internal metadata extraction utilities.
 * Used by converter implementations to unwrap schema definitions.
 *
 * @remarks
 * - Required for converter implementations
 * - Enables root-level imports via '@libar-dev/zod-convex-core'
 * - Prevents parent directory imports in converter files
 *
 * @public
 */
export { zodInternals } from './utils/zodInternals.js';
export type { ZodInternals, ZodInternalAccess } from './utils/zodInternals.js';
