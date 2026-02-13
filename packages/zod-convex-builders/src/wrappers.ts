/**
 * @libar-dev/zod-convex-builders - PropertyValidators Function Wrappers
 *
 * Direct function wrappers for zQuery, zMutation, zAction with PropertyValidators.
 * These provide a simpler API than custom builders for basic use cases,
 * handling automatic validation, type inference, and Convex-safe value conversion.
 *
 * **CRITICAL**: This package follows the Generated Validators Pattern:
 * - ZERO runtime Zod (90% bundle reduction: 60-65MB → 10-15MB)
 * - PropertyValidators ONLY (from @libar-dev/zod-convex-gen)
 * - Type-only Zod imports for type inference
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This file bridges PropertyValidators and Convex type systems.
 * Type-level `any` is required for generic constraint compatibility with Convex runtime.
 *
 * CRITICAL DISTINCTION:
 * - Type-level: `args as any`, `Promise<any>` in handler signatures (SAFE - generic bridges)
 * - Runtime-level: All values validated via Convex PropertyValidators at function boundaries
 *
 * SAFETY GUARANTEES:
 * - All runtime validation via Convex's built-in PropertyValidators system
 * - Explicit type parameters maintain API contract (ZodToConvexArgs<A>, InferReturns<R>)
 * - Type assertions bridge generic constraints while preserving end-to-end type safety
 *
 * This file is classified as TIER 1 (PUBLIC API) in ESLint configuration.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import type {
  InferHandlerReturns,
  ZodToConvexArgs,
  InferReturns,
} from '@libar-dev/zod-convex-core';
import type {
  RegisteredAction,
  RegisteredMutation,
  RegisteredQuery,
  FunctionVisibility,
  QueryBuilder,
  MutationBuilder,
  ActionBuilder,
  GenericDataModel,
  GenericQueryCtx,
  GenericMutationCtx,
  GenericActionCtx,
} from 'convex/server';
import type { PropertyValidators, Validator } from 'convex/values';
import { toConvexJSSafe } from './shared/conversion.js';

/**
 * Create a type-safe Convex query with generated validators
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 * Returns validator is optional and should also be a PropertyValidator if specified.
 *
 * @example
 * ```typescript
 * // Using generated validators (REQUIRED)
 * import type { GetUserArgs } from './schemas/getUser';
 * import { getUserArgsFields } from './generatedValidators/getUser';
 *
 * export const getUser = zQuery(
 *   query,
 *   getUserArgsFields,
 *   async (ctx, args: GetUserArgs) => {
 *     return await ctx.db.get(args.userId);
 *   }
 * );
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic validator constraint - accepts any Convex Validator type
// Impact: Type-level only, runtime validation via Convex PropertyValidators
export function zQuery<
  DataModel extends GenericDataModel,
  Visibility extends FunctionVisibility,
  A extends PropertyValidators,
  R extends Validator<any, any, any> | undefined = undefined,
>(
  query: QueryBuilder<DataModel, Visibility>,
  input: A,
  handler: (
    ctx: GenericQueryCtx<DataModel>,
    args: ZodToConvexArgs<A>
  ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>,
  options?: { returns?: R }
): RegisteredQuery<Visibility, ZodToConvexArgs<A>, Promise<InferReturns<R>>> {
  // @architectural-directive: library-generic-constraint
  // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
  // Impact: Type-level constraint for generic function builders, ensures Convex compatibility

  // Generated validators path (ONLY path - runtime Zod removed)
  // Validators from @libar-dev/zod-convex-gen provide zero-Zod runtime validation
  const args = input as PropertyValidators;

  // Returns validator (if specified) - also a PropertyValidator
  const returns = options?.returns;

  // @architectural-directive: library-generic-constraint
  // Reason: Type assertion required for generic function builder compatibility with Convex runtime
  // Impact: Runtime type safety maintained through Convex validation, type assertion bridges generic constraints
  return query({
    args: args as any,
    returns,
    // @architectural-directive: library-generic-constraint
    // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
    // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
    handler: async (ctx: GenericQueryCtx<DataModel>, argsObject: unknown): Promise<any> => {
      // PropertyValidators path - args already validated by Convex
      // No decoding/parsing needed - pass directly to handler
      const raw = await handler(ctx, argsObject as ZodToConvexArgs<A>);

      // Ensure Convex-safe return values (e.g., Date → timestamp)
      // Convex handles return validation via the 'returns' validator above
      // @architectural-directive: library-generic-constraint
      // Reason: Handler return type is Promise<InferReturns<R>>, toConvexJSSafe maintains type safety
      // Impact: Internal type flow, explicit return type ensures API boundary safety
      return toConvexJSSafe<InferReturns<R>>(raw as any) as any;
    },
    // @architectural-directive: library-generic-constraint
    // Reason: Explicit return type assertion for RegisteredQuery generic compatibility
    // Impact: Type safety maintained through Convex validation and explicit generic parameters
  }) as any as RegisteredQuery<
    Visibility,
    ZodToConvexArgs<A>,
    Promise<InferReturns<R>>
  >;
}

/**
 * Create a type-safe internal Convex query with generated validators
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @example
 * ```typescript
 * import type { GetUserArgs } from './schemas/getUser';
 * import { getUserArgsFields } from './generatedValidators/getUser';
 *
 * export const internalGetUser = zInternalQuery(
 *   internalQuery,
 *   getUserArgsFields,
 *   async (ctx, args: GetUserArgs) => await ctx.db.get(args.userId)
 * );
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic validator constraint - accepts any Convex Validator type
// Impact: Type-level only, runtime validation via Convex PropertyValidators
export function zInternalQuery<
  DataModel extends GenericDataModel,
  Visibility extends FunctionVisibility,
  A extends PropertyValidators,
  R extends Validator<any, any, any> | undefined = undefined,
>(
  internalQuery: QueryBuilder<DataModel, Visibility>,
  input: A,
  handler: (
    ctx: GenericQueryCtx<DataModel>,
    args: ZodToConvexArgs<A>
  ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>,
  options?: { returns?: R }
): RegisteredQuery<Visibility, ZodToConvexArgs<A>, Promise<InferReturns<R>>> {
  return zQuery(internalQuery, input, handler, options);
}

/**
 * Create a type-safe Convex mutation with generated validators
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @example
 * ```typescript
 * import type { UpdateUserArgs } from './schemas/updateUser';
 * import { updateUserArgsFields } from './generatedValidators/updateUser';
 *
 * export const updateUser = zMutation(
 *   mutation,
 *   updateUserArgsFields,
 *   async (ctx, args: UpdateUserArgs) => {
 *     await ctx.db.patch(args.userId, { name: args.name });
 *   }
 * );
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic validator constraint - accepts any Convex Validator type
// Impact: Type-level only, runtime validation via Convex PropertyValidators
export function zMutation<
  DataModel extends GenericDataModel,
  Visibility extends FunctionVisibility,
  A extends PropertyValidators,
  R extends Validator<any, any, any> | undefined = undefined,
>(
  mutation: MutationBuilder<DataModel, Visibility>,
  input: A,
  handler: (
    ctx: GenericMutationCtx<DataModel>,
    args: ZodToConvexArgs<A>
  ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>,
  options?: { returns?: R }
): RegisteredMutation<
  Visibility,
  ZodToConvexArgs<A>,
  Promise<InferReturns<R>>
> {
  // @architectural-directive: library-generic-constraint
  // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
  // Impact: Type-level constraint for generic function builders, ensures Convex compatibility

  // Generated validators path (ONLY path - runtime Zod removed)
  const args = input as PropertyValidators;

  // Returns validator (if specified) - also a PropertyValidator
  const returns = options?.returns;

  // @architectural-directive: library-generic-constraint
  // Reason: Type assertion required for generic function builder compatibility with Convex runtime
  // Impact: Runtime type safety maintained through Convex validation, type assertion bridges generic constraints
  return mutation({
    args: args as any,
    returns,
    // @architectural-directive: library-generic-constraint
    // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
    // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
    handler: async (ctx: GenericMutationCtx<DataModel>, argsObject: unknown): Promise<any> => {
      // PropertyValidators path - args already validated by Convex
      // No decoding/parsing needed - pass directly to handler
      const raw = await handler(ctx, argsObject as ZodToConvexArgs<A>);

      // Ensure Convex-safe return values (e.g., Date → timestamp)
      // Convex handles return validation via the 'returns' validator above
      // @architectural-directive: library-generic-constraint
      // Reason: Handler return type is Promise<InferReturns<R>>, toConvexJSSafe maintains type safety
      // Impact: Internal type flow, explicit return type ensures API boundary safety
      return toConvexJSSafe<InferReturns<R>>(raw as any) as any;
    },
    // @architectural-directive: library-generic-constraint
    // Reason: Explicit return type assertion for RegisteredMutation generic compatibility
    // Impact: Type safety maintained through Convex validation and explicit generic parameters
  }) as any as RegisteredMutation<
    Visibility,
    ZodToConvexArgs<A>,
    Promise<InferReturns<R>>
  >;
}

/**
 * Create a type-safe internal Convex mutation with generated validators
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @example
 * ```typescript
 * import type { UpdateUserArgs } from './schemas/updateUser';
 * import { updateUserArgsFields } from './generatedValidators/updateUser';
 *
 * export const internalUpdateUser = zInternalMutation(
 *   internalMutation,
 *   updateUserArgsFields,
 *   async (ctx, args: UpdateUserArgs) => {
 *     await ctx.db.patch(args.userId, { name: args.name });
 *   }
 * );
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic validator constraint - accepts any Convex Validator type
// Impact: Type-level only, runtime validation via Convex PropertyValidators
export function zInternalMutation<
  DataModel extends GenericDataModel,
  Visibility extends FunctionVisibility,
  A extends PropertyValidators,
  R extends Validator<any, any, any> | undefined = undefined,
>(
  internalMutation: MutationBuilder<DataModel, Visibility>,
  input: A,
  handler: (
    ctx: GenericMutationCtx<DataModel>,
    args: ZodToConvexArgs<A>
  ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>,
  options?: { returns?: R }
): RegisteredMutation<
  Visibility,
  ZodToConvexArgs<A>,
  Promise<InferReturns<R>>
> {
  return zMutation(internalMutation, input, handler, options);
}

/**
 * Create a type-safe Convex action with generated validators
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @example
 * ```typescript
 * import type { SendEmailArgs } from './schemas/sendEmail';
 * import { sendEmailArgsFields } from './generatedValidators/sendEmail';
 *
 * export const sendEmail = zAction(
 *   action,
 *   sendEmailArgsFields,
 *   async (ctx, args: SendEmailArgs) => {
 *     await sendEmailAPI(args.to, args.subject);
 *   }
 * );
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic validator constraint - accepts any Convex Validator type
// Impact: Type-level only, runtime validation via Convex PropertyValidators
export function zAction<
  DataModel extends GenericDataModel,
  Visibility extends FunctionVisibility,
  A extends PropertyValidators,
  R extends Validator<any, any, any> | undefined = undefined,
>(
  action: ActionBuilder<DataModel, Visibility>,
  input: A,
  handler: (
    ctx: GenericActionCtx<DataModel>,
    args: ZodToConvexArgs<A>
  ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>,
  options?: { returns?: R }
): RegisteredAction<Visibility, ZodToConvexArgs<A>, Promise<InferReturns<R>>> {
  // @architectural-directive: library-generic-constraint
  // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
  // Impact: Type-level constraint for generic function builders, ensures Convex compatibility

  // Generated validators path (ONLY path - runtime Zod removed)
  const args = input as PropertyValidators;

  // Returns validator (if specified) - also a PropertyValidator
  const returns = options?.returns;

  // @architectural-directive: library-generic-constraint
  // Reason: Type assertion required for generic function builder compatibility with Convex runtime
  // Impact: Runtime type safety maintained through Convex validation, type assertion bridges generic constraints
  return action({
    args: args as any,
    returns,
    // @architectural-directive: library-generic-constraint
    // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
    // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
    handler: async (ctx: GenericActionCtx<DataModel>, argsObject: unknown): Promise<any> => {
      // PropertyValidators path - args already validated by Convex
      // No decoding/parsing needed - pass directly to handler
      const raw = await handler(ctx, argsObject as ZodToConvexArgs<A>);

      // Ensure Convex-safe return values (e.g., Date → timestamp)
      // Convex handles return validation via the 'returns' validator above
      // @architectural-directive: library-generic-constraint
      // Reason: Handler return type is Promise<InferReturns<R>>, toConvexJSSafe maintains type safety
      // Impact: Internal type flow, explicit return type ensures API boundary safety
      return toConvexJSSafe<InferReturns<R>>(raw as any) as any;
    },
    // @architectural-directive: library-generic-constraint
    // Reason: Explicit return type assertion for RegisteredAction generic compatibility
    // Impact: Type safety maintained through Convex validation and explicit generic parameters
  }) as any as RegisteredAction<
    Visibility,
    ZodToConvexArgs<A>,
    Promise<InferReturns<R>>
  >;
}

/**
 * Create a type-safe internal Convex action with generated validators
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @example
 * ```typescript
 * import type { SendEmailArgs } from './schemas/sendEmail';
 * import { sendEmailArgsFields } from './generatedValidators/sendEmail';
 *
 * export const internalSendEmail = zInternalAction(
 *   internalAction,
 *   sendEmailArgsFields,
 *   async (ctx, args: SendEmailArgs) => {
 *     await sendEmailAPI(args.to, args.subject);
 *   }
 * );
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic validator constraint - accepts any Convex Validator type
// Impact: Type-level only, runtime validation via Convex PropertyValidators
export function zInternalAction<
  DataModel extends GenericDataModel,
  Visibility extends FunctionVisibility,
  A extends PropertyValidators,
  R extends Validator<any, any, any> | undefined = undefined,
>(
  internalAction: ActionBuilder<DataModel, Visibility>,
  input: A,
  handler: (
    ctx: GenericActionCtx<DataModel>,
    args: ZodToConvexArgs<A>
  ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>,
  options?: { returns?: R }
): RegisteredAction<Visibility, ZodToConvexArgs<A>, Promise<InferReturns<R>>> {
  return zAction(internalAction, input, handler, options);
}
