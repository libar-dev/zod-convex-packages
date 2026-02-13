/**
 * Branded Types for Type Safety
 *
 * Following @libar-dev/core pattern, these branded types provide compile-time
 * guarantees for domain identifiers without runtime overhead.
 *
 * Branded types prevent mixing incompatible string values:
 * - TableName vs SchemaName vs DomainName (all strings, different semantics)
 * - AbsolutePath vs RelativePath (prevents path manipulation bugs)
 * - ValidatorKind (type-safe validator identification)
 */

/**
 * Table name after transformation (e.g., "users", "bankTransactions")
 * Derived from schema name by removing "TableSchema" suffix and applying transform
 */
export type TableName = string & { readonly __brand: 'TableName' };

/**
 * Schema export name (e.g., "UsersTableSchema", "BankTransactionsTableSchema")
 * The original exported constant name from the source file
 */
export type SchemaName = string & { readonly __brand: 'SchemaName' };

/**
 * Domain name derived from filename (e.g., "users", "bankTransactions")
 * Used for organizing generated output files
 */
export type DomainName = string & { readonly __brand: 'DomainName' };

/**
 * Absolute file path (e.g., "/Users/project/src/schemas/users.ts")
 * Guaranteed to be an absolute path starting from filesystem root
 */
export type AbsolutePath = string & { readonly __brand: 'AbsolutePath' };

/**
 * Relative file path (e.g., "src/schemas/users.ts")
 * Path relative to a base directory (usually process.cwd())
 */
export type RelativePath = string & { readonly __brand: 'RelativePath' };

/**
 * File path (either absolute or relative)
 * Use when the path type doesn't matter for the operation
 */
export type FilePath = string & { readonly __brand: 'FilePath' };

/**
 * Validator kind discriminator for type-safe validator introspection
 * Replaces runtime string checks with compile-time guarantees
 */
export type ValidatorKind =
  | 'string'
  | 'number'
  | 'float64'
  | 'int64'
  | 'bigint'
  | 'boolean'
  | 'null'
  | 'bytes'
  | 'id'
  | 'literal'
  | 'array'
  | 'object'
  | 'union'
  | 'record'
  | 'any';

/**
 * Helper functions for creating branded types
 * These perform runtime identity conversion (no actual transformation)
 * but provide compile-time type safety
 */

export const asTableName = (name: string): TableName => name as TableName;

export const asSchemaName = (name: string): SchemaName => name as SchemaName;

export const asDomainName = (name: string): DomainName => name as DomainName;

export const asAbsolutePath = (path: string): AbsolutePath =>
  path as AbsolutePath;

export const asRelativePath = (path: string): RelativePath =>
  path as RelativePath;

export const asFilePath = (path: string): FilePath => path as FilePath;

/**
 * Type guard to check if a ValidatorKind is a primitive type
 * Useful for serialization logic that treats primitives differently
 */
export const isPrimitiveKind = (kind: ValidatorKind): boolean =>
  kind === 'string' ||
  kind === 'number' ||
  kind === 'float64' ||
  kind === 'int64' ||
  kind === 'bigint' ||
  kind === 'boolean' ||
  kind === 'null' ||
  kind === 'bytes';

/**
 * Type guard to check if a ValidatorKind is a composite type
 * Composite types have nested structure (object, array, union, record)
 */
export const isCompositeKind = (kind: ValidatorKind): boolean =>
  kind === 'object' ||
  kind === 'array' ||
  kind === 'union' ||
  kind === 'record';
