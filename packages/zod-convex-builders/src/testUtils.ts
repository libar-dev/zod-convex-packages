/**
 * @libar-dev/zod-convex-builders - Test Utilities
 *
 * Helper utilities for testing functions with return validators.
 *
 * **IMPORTANT**: These utilities are for TEST CODE ONLY.
 * DO NOT use in production code - they bypass Convex's type system.
 *
 * ## Why These Utilities?
 *
 * When using `returns` validators, Convex returns `VObject<...>` types which are
 * rich validator structures. At runtime, these work perfectly - Convex validates
 * at boundaries. However, TypeScript doesn't automatically infer properties from
 * VObject types in test assertions.
 *
 * ## Usage
 *
 * ```typescript
 * import { unwrapForTest } from '@libar-dev/zod-convex-builders/testUtils';
 * import type { MessageCreationResult } from '../src/validation-schemas/returns/...';
 *
 * // Option 1: Type annotation (recommended)
 * const result = (await mutation(...)) as MessageCreationResult;
 * expect(result.userMessageId).toBeDefined();
 *
 * // Option 2: Unwrap helper (when type is complex)
 * const result = unwrapForTest<MessageCreationResult>(await mutation(...));
 * expect(result.userMessageId).toBeDefined();
 * ```
 *
 * @packageDocumentation
 * @copyright 2025 Libar AI
 * @license MIT
 */

import type { Validator } from 'convex/values';

/**
 * Unwrap a Convex validator type for test assertions.
 *
 * **TEST ONLY**: This function performs a type assertion to unwrap Convex's
 * VObject types for easier test assertions. It does NOT modify runtime behavior -
 * Convex still validates at function boundaries.
 *
 * @template T - The expected unwrapped type
 * @param value - The value returned from a Convex function with returns validator
 * @returns The same value, typed as T for test assertions
 *
 * @example Basic Usage
 * ```typescript
 * const result = unwrapForTest<{ userMessageId: Id<'aiChatMessages'> }>(
 *   await mutation(...)
 * );
 * expect(result.userMessageId).toBeDefined();
 * ```
 *
 * @example With Type Import
 * ```typescript
 * import type { MessageCreationResult } from '../src/validation-schemas/returns/...';
 *
 * const result = unwrapForTest<MessageCreationResult>(await mutation(...));
 * expect(result.userMessageId).toBe('123;aiChatMessages');
 * ```
 */
export function unwrapForTest<T>(value: unknown): T {
  return value as T;
}

/**
 * Type utility to unwrap Convex validator types at the type level.
 *
 * **TEST ONLY**: Use this type utility when you need to unwrap validator types
 * in type annotations without runtime conversion.
 *
 * @template T - The type to unwrap (usually a Convex validator type)
 *
 * @example Type Annotation
 * ```typescript
 * type UnwrappedResult = UnwrapValidatorType<typeof myFunction.returnType>;
 *
 * const result: UnwrappedResult = await myFunction(...);
 * ```
 */
export type UnwrapValidatorType<T> =
  T extends Validator<infer V, any, any> ? V : T;

/**
 * Async version of unwrapForTest for Promise-returning functions.
 *
 * **TEST ONLY**: Convenience wrapper that awaits the promise and unwraps the result.
 *
 * @template T - The expected unwrapped type
 * @param promise - A promise that resolves to a Convex function result
 * @returns Promise resolving to the unwrapped value
 *
 * @example
 * ```typescript
 * const result = await unwrapAsyncForTest<MessageCreationResult>(
 *   mutation(...)
 * );
 * expect(result.userMessageId).toBeDefined();
 * ```
 */
export async function unwrapAsyncForTest<T>(
  promise: Promise<unknown>
): Promise<T> {
  const value = await promise;
  return value as T;
}

/**
 * Type guard helper for narrowing union return types in tests.
 *
 * **TEST ONLY**: Use when your function returns a union type (e.g., `T | null`)
 * and you need to narrow the type for test assertions.
 *
 * @template T - The non-null type
 * @param value - The value to check
 * @returns Type predicate indicating if value is non-null
 *
 * @example
 * ```typescript
 * const result = await query(...);
 *
 * if (isNonNull(result)) {
 *   // TypeScript knows result is not null here
 *   expect(result.name).toBe('John');
 * } else {
 *   fail('Expected non-null result');
 * }
 * ```
 */
export function isNonNull<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

/**
 * Helper to extract page data from PaginationResult in tests.
 *
 * **TEST ONLY**: Convenience helper for testing paginated queries.
 *
 * @template T - The item type in the page
 * @param result - The pagination result from a Convex query
 * @returns The page array for assertions
 *
 * @example
 * ```typescript
 * const result = await paginatedQuery(...);
 * const items = extractPage(result);
 *
 * expect(items).toHaveLength(10);
 * expect(items[0].name).toBe('First Item');
 * ```
 */
export function extractPage<T>(result: {
  page: T[];
  isDone: boolean;
  continueCursor: string | null;
}): T[] {
  return result.page;
}

/**
 * Create a type-safe assertion helper for discriminated unions.
 *
 * **TEST ONLY**: For testing functions that return discriminated unions
 * (e.g., success/error results).
 *
 * @template T - The discriminated union type
 * @template K - The discriminator key
 * @template V - The discriminator value
 * @param value - The union value to narrow
 * @param key - The discriminator key name
 * @param discriminator - The expected discriminator value
 * @returns Type predicate for the narrowed type
 *
 * @example
 * ```typescript
 * type Result =
 *   | { success: true; data: string }
 *   | { success: false; error: string };
 *
 * const result = await action(...);
 *
 * if (isDiscriminatedAs(result, 'success', true)) {
 *   // TypeScript knows this is the success case
 *   expect(result.data).toBe('Hello');
 * } else {
 *   fail('Expected success result');
 * }
 * ```
 */
export function isDiscriminatedAs<
  T extends Record<string, unknown>,
  K extends keyof T,
  V extends T[K],
>(value: T, key: K, discriminator: V): value is Extract<T, Record<K, V>> {
  return value[key] === discriminator;
}
