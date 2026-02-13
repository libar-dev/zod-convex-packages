/**
 * @libar-dev/zod-convex-builders - Custom Function Integration
 *
 * Provides PropertyValidators-only custom function builders that integrate with convex-helpers
 * for automatic argument and return value validation.
 * Enables type-safe function definitions with Convex validation and
 * seamless integration with Convex's custom function patterns.
 *
 * **CRITICAL**: This package follows the Generated Validators Pattern:
 * - ZERO runtime Zod (90% bundle reduction: 60-65MB → 10-15MB)
 * - PropertyValidators ONLY (from @libar-dev/zod-convex-gen)
 * - Type-only Zod imports for type inference
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This file contains extensive use of type-level `any` in:
 * - Generic constraints (PropertyValidators, Record<string, any>)
 * - Conditional types for type inference (ReturnValueInput, ArgsInput)
 * - Type utilities for TypeScript structural typing (Expand, ArgsForHandlerType)
 *
 * CRITICAL DISTINCTION: These are type-level `any` uses (TypeScript compilation only),
 * NOT runtime `any` values. They enable:
 * 1. Generic constraint compatibility with Convex runtime
 * 2. Generic function builders (Record<string, any> for flexible context types)
 * 3. Conditional type inference (type-level pattern matching)
 *
 * SAFETY: All runtime values are fully validated via Convex PropertyValidators at function boundaries.
 * The type-level `any` exists solely for TypeScript's type system flexibility.
 *
 * This file is classified as TIER 3 (PERMISSIVE) in ESLint configuration.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import { pick } from '@libar-dev/zod-convex-core';
import type {
  ActionBuilder,
  FunctionVisibility,
  GenericActionCtx,
  GenericDataModel,
  GenericMutationCtx,
  GenericQueryCtx,
  MutationBuilder,
  QueryBuilder,
  ArgsArrayToObject,
} from 'convex/server';
import type { PropertyValidators, ObjectType, Validator } from 'convex/values';
import { type Customization, NoOp } from './customFunctions';
import { toConvexJSSafe } from './shared/conversion.js';
import type {
  ReturnValueInput,
  ReturnValueOutput,
  ArgsInput,
  ArgsOutput,
  Overwrite,
  Added,
  Expand,
  ArgsForHandlerType,
  Registration,
} from './types/customBuilderTypes.js';

/**
 * A builder that customizes a Convex function with PropertyValidators support.
 * If the customization requires arguments, the resulting builder will
 * require argument validation too.
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * This CustomBuilder type extends convex-helpers patterns to properly handle
 * PropertyValidators for both arguments and return values, providing type-safe
 * validation at function boundaries.
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic builder type requires Record<string, any> for flexible context/args types
// Impact: Type-level pattern matching only, erased at compile time
export type CustomBuilder<
  FuncType extends 'query' | 'mutation' | 'action',
  CustomArgsValidator extends PropertyValidators,
  // @architectural-directive: library-generic-constraint
  // Reason: Custom context type parameter requires flexible Record shape for builder pattern
  // Impact: Type-level only, erased at compile time, validated at runtime via Convex
  CustomCtx extends Record<string, any>,
  // @architectural-directive: library-generic-constraint
  // Reason: Custom args type parameter enables flexible argument transformation
  // Impact: Type-level only, erased at compile time, validated at runtime via Convex
  CustomMadeArgs extends Record<string, any>,
  InputCtx,
  Visibility extends FunctionVisibility,
  // @architectural-directive: library-generic-constraint
  // Reason: Extra args type parameter for extensible builder configuration
  // Impact: Type-level only, erased at compile time
  ExtraArgs extends Record<string, any>,
> = {
  <
    ArgsValidator extends PropertyValidators | void,
    ReturnsValidator extends Validator<any, any, any> | undefined = undefined,
    // @architectural-directive: library-generic-constraint
    // Reason: Return value default parameter for flexible handler return types
    // Impact: Type-level only, actual type inferred from ReturnsValidator
    ReturnValue extends ReturnValueInput<ReturnsValidator> = any,
  >(
    func:
      | ({
          /**
           * Specify the arguments to the function as PropertyValidators (from @libar-dev/zod-convex-gen).
           */
          args?: ArgsValidator;
          handler: (
            ctx: Overwrite<InputCtx, CustomCtx>,
            ...args: ArgsForHandlerType<
              ArgsOutput<ArgsValidator>,
              CustomMadeArgs
            >
          ) => ReturnValue;
          /**
           * Validates the value returned by the function using a PropertyValidator.
           */
          returns?: ReturnsValidator;
        } & {
          [key in keyof ExtraArgs as key extends 'args' | 'handler' | 'returns'
            ? never
            : key]: ExtraArgs[key];
        })
      | {
          (
            ctx: Overwrite<InputCtx, CustomCtx>,
            ...args: ArgsForHandlerType<
              ArgsOutput<ArgsValidator>,
              CustomMadeArgs
            >
          ): ReturnValue;
        }
  ): Registration<
    FuncType,
    Visibility,
    ArgsArrayToObject<
      CustomArgsValidator extends Record<string, never>
        ? ArgsInput<ArgsValidator>
        : ArgsInput<ArgsValidator> extends [infer A]
          ? [Expand<A & ObjectType<CustomArgsValidator>>]
          : [ObjectType<CustomArgsValidator>]
    >,
    ReturnsValidator extends undefined
      ? ReturnValue
      : ReturnValueOutput<ReturnsValidator>
  >;
};

// @architectural-directive: library-generic-constraint
// Reason: Runtime handlers with validated boundaries - strategic `any` for generic programming
// Impact: All values validated via Convex PropertyValidators before use, type safety at API boundaries
function customFnBuilder<
  // @architectural-directive: library-generic-constraint
  // Reason: Context type parameter requires flexible Record shape for builder pattern
  // Impact: Type-level only, actual context type provided by Convex runtime
  Ctx extends Record<string, any>,
  // @architectural-directive: library-generic-constraint
  // Reason: Builder function type requires any for generic function signature
  // Impact: Type-level only, actual builder type from QueryBuilder/MutationBuilder/ActionBuilder
  Builder extends (fn: any) => any,
  CustomArgsValidator extends PropertyValidators,
  // @architectural-directive: library-generic-constraint
  // Reason: Custom context type parameter for flexible customization pattern
  // Impact: Type-level only, validated via customization.input function
  CustomCtx extends Record<string, any>,
  // @architectural-directive: library-generic-constraint
  // Reason: Custom args type parameter for flexible argument transformation
  // Impact: Type-level only, validated via customization.args function
  CustomMadeArgs extends Record<string, any>,
  // @architectural-directive: library-generic-constraint
  // Reason: Extra args default parameter for extensible configuration
  // Impact: Type-level only, defaults to empty Record<string, any>
  ExtraArgs extends Record<string, any> = Record<string, any>,
  FuncType extends 'query' | 'mutation' | 'action' =
    | 'query'
    | 'mutation'
    | 'action',
  Visibility extends FunctionVisibility = FunctionVisibility,
>(
  builder: Builder,
  customization: Customization<
    Ctx,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs
  >
) {
  const customInput = customization.input ?? NoOp.input;
  const inputArgs = customization.args ?? NoOp.args;

  // @architectural-directive: library-generic-constraint
  // Reason: Inner builder function requires `any` for flexible args/return type inference
  // Impact: Type safety preserved through Registration<> return type, runtime validation via Convex
  // CRITICAL: Return type must preserve RegisteredQuery<Visibility, ...>
  // to ensure Convex's FilterApi correctly includes public functions in api.queries
  return function customBuilder<
    ArgsValidator extends PropertyValidators | void,
    // @architectural-directive: library-generic-constraint
    // Reason: Generic validator constraint - accepts any Convex Validator type
    // Impact: Type-level only, runtime validation via Convex PropertyValidators
    ReturnsValidator extends Validator<any, any, any> | undefined = undefined,
    // @architectural-directive: library-generic-constraint
    // Reason: Return value default parameter for flexible handler return types
    // Impact: Type-level only, actual type inferred from ReturnsValidator
    ReturnValue = any,
  >(
    // @architectural-directive: library-generic-constraint
    // Reason: Function definition parameter accepts multiple shapes (object with args/handler or bare function)
    // Impact: Type safety enforced via CustomBuilder<> return type, runtime validation via Convex
    fn: any
  ): Registration<
    FuncType,
    Visibility,
    ArgsArrayToObject<
      CustomArgsValidator extends Record<string, never>
        ? ArgsInput<ArgsValidator>
        : ArgsInput<ArgsValidator> extends [infer A]
          ? [Expand<A & ObjectType<CustomArgsValidator>>]
          : [ObjectType<CustomArgsValidator>]
    >,
    ReturnsValidator extends undefined
      ? ReturnValue
      : ReturnValueOutput<ReturnsValidator>
  > {
    const { args, handler = fn, returns, ...extra } = fn;

    // Returns validator (if specified) - PropertyValidator from @libar-dev/zod-convex-gen
    const returnValidator = returns ? { returns } : undefined;

    if (args) {
      // PropertyValidators path (ONLY path - runtime Zod removed)
      // Validators from @libar-dev/zod-convex-gen provide zero-Zod runtime validation
      // @architectural-directive: library-generic-constraint
      // Reason: Builder return preserves Registration<FuncType, Visibility, ...> type safety
      // Impact: Return type explicitly typed via CustomBuilder signature, runtime validation via Convex
      return builder({
        args: { ...(args as PropertyValidators), ...inputArgs },
        ...returnValidator,
        // @architectural-directive: library-generic-constraint
        // Reason: Runtime handler with explicit Registration<FuncType, Visibility, ...> return type
        // Impact: Strategic `any` for dynamic validation, type safety maintained at API boundary
        handler: async (ctx: Ctx, allArgs: unknown) => {
          // @architectural-directive: library-generic-constraint
          // Reason: customInput return type varies based on customization configuration
          // Impact: Validated at runtime via customization.input function, pick() filters keys
          const added: Added<CustomCtx, CustomMadeArgs> = await customInput(
            ctx,
            // @architectural-directive: library-generic-constraint
            // Reason: pick() returns filtered object, cast to any for customInput compatibility
            // Impact: Validated via customization.input, keys filtered to only inputArgs
            pick(allArgs as Record<string, any>, Object.keys(inputArgs)) as any,
            extra
          );
          const finalCtx = { ...ctx, ...(added?.ctx ?? {}) };
          // Filter to only declared function args (security: prevent internal arg leakage)
          const functionArgKeys = Object.keys(args as PropertyValidators);
          // @architectural-directive: library-generic-constraint
          // Reason: allArgs unknown type requires cast for pick() function compatibility
          // Impact: Type safety maintained via pick() key filtering to functionArgKeys only
          const functionArgs = pick(
            allArgs as Record<string, any>,
            functionArgKeys
          );
          const finalArgs = {
            ...functionArgs,
            ...(added?.args ?? {}),
          };

          // PropertyValidators path - args already validated by Convex
          // No decoding/parsing needed - pass directly to handler
          const ret = await handler(finalCtx, finalArgs);

          // Ensure Convex-safe return values (e.g., Date → timestamp)
          // Convex handles return validation via the 'returns' validator above
          if (added?.onSuccess) {
            await added.onSuccess({
              ctx,
              args: finalArgs,
              result: ret,
            });
          }
          // @architectural-directive: library-generic-constraint
          // Reason: Handler return type is Promise<InferReturns<R>>, toConvexJSSafe maintains type safety
          // Impact: Internal type flow, explicit return type ensures API boundary safety
          return toConvexJSSafe(ret);
        },
      });
    }
    // @architectural-directive: library-generic-constraint
    // Reason: Builder return for no-args path preserves Registration<FuncType, Visibility, ...> type safety
    // Impact: Return type explicitly typed via CustomBuilder signature, no args validation needed
    return builder({
      args: inputArgs,
      ...returnValidator,
      // @architectural-directive: library-generic-constraint
      // Reason: Runtime handler with explicit Registration<FuncType, Visibility, ...> return type
      // Impact: Strategic `any` for dynamic validation, type safety maintained at API boundary
      handler: async (ctx: Ctx, allArgs: unknown) => {
        // @architectural-directive: library-generic-constraint
        // Reason: customInput return type varies based on customization configuration
        // Impact: Validated at runtime via customization.input function, pick() filters keys
        const added: Added<CustomCtx, CustomMadeArgs> = await customInput(
          ctx,
          // @architectural-directive: library-generic-constraint
          // Reason: pick() returns filtered object, cast to any for customInput compatibility
          // Impact: Validated via customization.input, keys filtered to only inputArgs
          pick(allArgs as Record<string, any>, Object.keys(inputArgs)) as any,
          extra
        );
        const finalCtx = { ...ctx, ...(added?.ctx ?? {}) };
        const finalArgs = {
          ...(allArgs as Record<string, unknown>),
          ...(added?.args ?? {}),
        };

        // PropertyValidators path - args already validated by Convex
        // No decoding/parsing needed - pass directly to handler
        const ret = await handler(finalCtx, finalArgs);

        // Ensure Convex-safe return values (e.g., Date → timestamp)
        // Convex handles return validation via the 'returns' validator above
        if (added?.onSuccess) {
          await added.onSuccess({
            ctx,
            args: allArgs as Record<string, unknown>,
            result: ret,
          });
        }
        // @architectural-directive: library-generic-constraint
        // Reason: Handler return type is Promise<InferReturns<R>>, toConvexJSSafe maintains type safety
        // Impact: Internal type flow, explicit return type ensures API boundary safety
        return toConvexJSSafe(ret);
      },
    });
  };
}

/**
 * Create a PropertyValidators-aware custom query builder with visibility preservation
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @template Visibility - Function visibility ('public' | 'internal')
 * @template DataModel - Convex data model
 * @template CustomArgsValidator - Custom arguments validator type
 * @template CustomCtx - Custom context extensions
 * @template CustomMadeArgs - Arguments created by customization
 * @template ExtraArgs - Extra configuration arguments
 *
 * @param query - Convex query builder (preserves visibility type)
 * @param customization - Custom context and argument transformations
 *
 * @returns Custom builder that:
 * - Preserves visibility through entire type chain
 * - Supports PropertyValidators ONLY (from @libar-dev/zod-convex-gen)
 * - Zero runtime Zod (90% bundle reduction)
 * - Maintains FilterApi compatibility for api.queries
 *
 * @example
 * ```typescript
 * // Using generated validators (REQUIRED)
 * import type { GetUserArgs } from './schemas/getUser';
 * import { getUserArgsFields } from './generatedValidators/getUser';
 *
 * const myQuery = zCustomQuery(query, customization)({
 *   args: getUserArgsFields,  // PropertyValidators from generator
 *   handler: async (ctx, args: GetUserArgs) => {
 *     return await ctx.db.get(args.userId);
 *   }
 * });
 * ```
 *
 * @see https://docs.convex.dev for Convex documentation
 * @see README.md for Generated Validators Pattern details
 */
// @architectural-directive: library-generic-constraint
// Reason: Public API generic types for builder pattern flexibility
// Impact: Preserves visibility and type inference through builder chain
export function zCustomQuery<
  CustomArgsValidator extends PropertyValidators,
  CustomCtx extends Record<string, any>,
  CustomMadeArgs extends Record<string, any>,
  Visibility extends FunctionVisibility,
  DataModel extends GenericDataModel,
  ExtraArgs extends Record<string, any> = Record<string, any>,
>(
  query: QueryBuilder<DataModel, Visibility>,
  customization: Customization<
    GenericQueryCtx<DataModel>,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs
  >
): CustomBuilder<
  'query',
  CustomArgsValidator,
  CustomCtx,
  CustomMadeArgs,
  GenericQueryCtx<DataModel>,
  Visibility,
  ExtraArgs
> {
  return customFnBuilder<
    GenericQueryCtx<DataModel>,
    typeof query,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs,
    'query',
    Visibility
  >(query, customization) as CustomBuilder<
    'query',
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    GenericQueryCtx<DataModel>,
    Visibility,
    ExtraArgs
  >;
}

/**
 * Create a PropertyValidators-aware custom mutation builder with visibility preservation
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @template Visibility - Function visibility ('public' | 'internal')
 * @template DataModel - Convex data model
 * @template CustomArgsValidator - Custom arguments validator type
 * @template CustomCtx - Custom context extensions
 * @template CustomMadeArgs - Arguments created by customization
 * @template ExtraArgs - Extra configuration arguments
 *
 * @param mutation - Convex mutation builder (preserves visibility type)
 * @param customization - Custom context and argument transformations
 *
 * @returns Custom builder that:
 * - Preserves visibility through entire type chain
 * - Supports PropertyValidators ONLY (from @libar-dev/zod-convex-gen)
 * - Zero runtime Zod (90% bundle reduction)
 * - Maintains FilterApi compatibility for api.mutations
 *
 * @example
 * ```typescript
 * // Using generated validators (REQUIRED)
 * import type { UpdateUserArgs } from './schemas/updateUser';
 * import { updateUserArgsFields } from './generatedValidators/updateUser';
 *
 * const myMutation = zCustomMutation(mutation, customization)({
 *   args: updateUserArgsFields,  // PropertyValidators from generator
 *   handler: async (ctx, args: UpdateUserArgs) => {
 *     await ctx.db.patch(args.userId, { name: args.name });
 *   }
 * });
 * ```
 *
 * @see zCustomQuery for more examples
 */
// @architectural-directive: library-generic-constraint
// Reason: Public API generic types for builder pattern flexibility
// Impact: Preserves visibility and type inference through builder chain
export function zCustomMutation<
  CustomArgsValidator extends PropertyValidators,
  CustomCtx extends Record<string, any>,
  CustomMadeArgs extends Record<string, any>,
  Visibility extends FunctionVisibility,
  DataModel extends GenericDataModel,
  ExtraArgs extends Record<string, any> = Record<string, any>,
>(
  mutation: MutationBuilder<DataModel, Visibility>,
  customization: Customization<
    GenericMutationCtx<DataModel>,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs
  >
): CustomBuilder<
  'mutation',
  CustomArgsValidator,
  CustomCtx,
  CustomMadeArgs,
  GenericMutationCtx<DataModel>,
  Visibility,
  ExtraArgs
> {
  return customFnBuilder<
    GenericMutationCtx<DataModel>,
    typeof mutation,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs,
    'mutation',
    Visibility
  >(mutation, customization) as CustomBuilder<
    'mutation',
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    GenericMutationCtx<DataModel>,
    Visibility,
    ExtraArgs
  >;
}

/**
 * Create a PropertyValidators-aware custom action builder with visibility preservation
 *
 * **Generated Validators Pattern**: Args MUST be PropertyValidators from @libar-dev/zod-convex-gen.
 *
 * @template Visibility - Function visibility ('public' | 'internal')
 * @template DataModel - Convex data model
 * @template CustomArgsValidator - Custom arguments validator type
 * @template CustomCtx - Custom context extensions
 * @template CustomMadeArgs - Arguments created by customization
 * @template ExtraArgs - Extra configuration arguments
 *
 * @param action - Convex action builder (preserves visibility type)
 * @param customization - Custom context and argument transformations
 *
 * @returns Custom builder that:
 * - Preserves visibility through entire type chain
 * - Supports PropertyValidators ONLY (from @libar-dev/zod-convex-gen)
 * - Zero runtime Zod (90% bundle reduction)
 * - Maintains FilterApi compatibility for api.actions
 *
 * @example
 * ```typescript
 * // Using generated validators (REQUIRED)
 * import type { SendEmailArgs } from './schemas/sendEmail';
 * import { sendEmailArgsFields } from './generatedValidators/sendEmail';
 *
 * const myAction = zCustomAction(action, customization)({
 *   args: sendEmailArgsFields,  // PropertyValidators from generator
 *   handler: async (ctx, args: SendEmailArgs) => {
 *     await sendEmailAPI(args.to, args.subject);
 *   }
 * });
 * ```
 *
 * @see zCustomQuery for more examples
 */
// @architectural-directive: library-generic-constraint
// Reason: Public API generic types for builder pattern flexibility
// Impact: Preserves visibility and type inference through builder chain
export function zCustomAction<
  CustomArgsValidator extends PropertyValidators,
  CustomCtx extends Record<string, any>,
  CustomMadeArgs extends Record<string, any>,
  Visibility extends FunctionVisibility,
  DataModel extends GenericDataModel,
  ExtraArgs extends Record<string, any> = Record<string, any>,
>(
  action: ActionBuilder<DataModel, Visibility>,
  customization: Customization<
    GenericActionCtx<DataModel>,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs
  >
): CustomBuilder<
  'action',
  CustomArgsValidator,
  CustomCtx,
  CustomMadeArgs,
  GenericActionCtx<DataModel>,
  Visibility,
  ExtraArgs
> {
  return customFnBuilder<
    GenericActionCtx<DataModel>,
    typeof action,
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    ExtraArgs,
    'action',
    Visibility
  >(action, customization) as CustomBuilder<
    'action',
    CustomArgsValidator,
    CustomCtx,
    CustomMadeArgs,
    GenericActionCtx<DataModel>,
    Visibility,
    ExtraArgs
  >;
}
