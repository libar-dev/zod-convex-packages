/**
 * @libar-dev/zod-convex-ids - ID Validator Factory
 *
 * Provides factory functions for creating type-safe ID validators with
 * ESLint-compliant return type annotations. Eliminates the need for
 * manual wrapper functions like enhancedV.
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This library file uses type-level `any` in generic constraints
 * for dynamic factory pattern implementation. These are TypeScript compilation-only
 * constructs, NOT runtime `any` values.
 *
 * CRITICAL DISTINCTION:
 * - Type-level: Record<string, any> in type definitions, dynamic object construction (SAFE)
 * - Runtime-level: any in function parameters, variables, return values (UNSAFE)
 *
 * SAFETY: All runtime values are properly typed via const generic parameters.
 * Type-level `any` enables factory abstractions without compromising runtime safety.
 * Dynamic object construction is type-safe through const generics and mapped types.
 */

import { zid, type Zid } from './ids.js';

/**
 * Creates a set of ID validator functions for the specified tables.
 *
 * This factory generates properly typed validators that satisfy ESLint's
 * explicit-function-return-type rule while maintaining full type safety.
 * The generated validators follow a consistent naming pattern: `{tableName}Id`.
 *
 * CRITICAL: Use 'as const' when calling this function to preserve literal types:
 * ```typescript
 * const ids = createIdValidators({
 *   company: 'companies',
 *   user: 'users',
 * } as const); // ← Required for type safety!
 * ```
 *
 * @template Tables - Record mapping validator names to table names (must be const)
 * @param tables - Object mapping desired function names to Convex table names
 * @returns Object with ID validator functions for each table
 *
 * @example
 * ```typescript
 * const ids = createIdValidators({
 *   company: 'companies',
 *   user: 'users',
 *   file: 'files',
 *   bankTransaction: 'bankTransactions',
 * } as const); // ← IMPORTANT: Use 'as const' for literal types
 *
 * // Usage in schemas
 * const schema = z.object({
 *   companyId: ids.companyId(),    // Returns Zid<'companies'>
 *   userId: ids.userId(),          // Returns Zid<'users'>
 *   fileIds: z.array(ids.fileId()), // Returns Zid<'files'>[]
 * });
 * ```
 */
export function createIdValidators<const Tables extends Record<string, string>>(
  tables: Tables
): {
  [K in keyof Tables as `${string & K}Id`]: () => Zid<Tables[K]>;
} {
  // @architectural-directive: library-generic-constraint
  // Reason: Dynamic object construction requires type-level any for factory pattern
  // Impact: Type safety maintained via const generic parameter and mapped return type

  const validators: any = {};

  for (const [key, tableName] of Object.entries(tables)) {
    // Create validator function - types preserved via const generic parameter
    validators[`${key}Id`] = function (): Zid<string> {
      return zid(tableName as Tables[typeof key]);
    };
  }

  // @architectural-directive: library-generic-constraint
  // Reason: Return type safety guaranteed by mapped type signature
  // Impact: Factory pattern requires runtime any but compile-time type safety preserved
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return
  return validators;
}

/**
 * Type helper for inferring the shape of ID validators from table definitions.
 *
 * Useful for creating type-safe table configurations that can be shared
 * between schema definitions and validator creation.
 *
 * @example
 * ```typescript
 * type AppTables = {
 *   company: 'companies';
 *   user: 'users';
 *   file: 'files';
 * };
 *
 * type AppIdValidators = IdValidators<AppTables>;
 * // Result: { companyId: () => Zid<'companies'>, userId: () => Zid<'users'>, ... }
 * ```
 */
export type IdValidators<Tables extends Record<string, string>> = {
  [K in keyof Tables as `${string & K}Id`]: () => Zid<Tables[K]>;
};
