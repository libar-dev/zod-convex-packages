/**
 * @libar-dev/zod-convex-builders - Generic Internal Authentication Module
 *
 * Provides flexible internal authentication builders that support
 * custom context extensions, allowing projects to define their own
 * authentication fields and detection logic with full type safety.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

import type {
  QueryBuilder,
  MutationBuilder,
  ActionBuilder,
  FunctionVisibility,
  GenericDataModel,
  GenericQueryCtx,
  GenericMutationCtx,
  GenericActionCtx,
} from 'convex/server';
import {
  zInternalCustomQuery,
  zInternalCustomMutation,
  zInternalCustomAction,
} from './internalCustom';

/**
 * Configuration for generic context extension.
 * Allows projects to define custom authentication fields and detection logic.
 *
 * @template TExtension - The custom fields to add to contexts
 * @template DataModel - The Convex data model
 */
export interface GenericContextConfig<
  TExtension extends Record<string, unknown>,
  DataModel extends GenericDataModel = GenericDataModel,
> {
  /**
   * Function to extend the base context with custom fields.
   * Called for each function invocation to compute authentication state.
   *
   * @param ctx - The base Convex context
   * @returns Object with custom fields to merge into context
   */
  extendContext: (
    ctx:
      | GenericQueryCtx<DataModel>
      | GenericMutationCtx<DataModel>
      | GenericActionCtx<DataModel>
  ) => TExtension;
}

/**
 * Builder configuration with the actual Convex builders from _generated/server.
 */
export interface GenericBuilderConfig<
  DataModel extends GenericDataModel = GenericDataModel,
  Visibility extends FunctionVisibility = 'internal',
> {
  query: QueryBuilder<DataModel, Visibility>;
  mutation: MutationBuilder<DataModel, Visibility>;
  action: ActionBuilder<DataModel, Visibility>;
}

/**
 * Type for the extended query context with custom fields.
 */
export type ExtendedQueryContext<
  TExtension extends Record<string, unknown>,
  DataModel extends GenericDataModel = GenericDataModel,
> = GenericQueryCtx<DataModel> & TExtension;

/**
 * Type for the extended mutation context with custom fields.
 */
export type ExtendedMutationContext<
  TExtension extends Record<string, unknown>,
  DataModel extends GenericDataModel = GenericDataModel,
> = GenericMutationCtx<DataModel> & TExtension;

/**
 * Type for the extended action context with custom fields.
 */
export type ExtendedActionContext<
  TExtension extends Record<string, unknown>,
  DataModel extends GenericDataModel = GenericDataModel,
> = GenericActionCtx<DataModel> & TExtension;

/**
 * Creates generic internal builders with custom context extension.
 *
 * This factory allows projects to define their own authentication patterns
 * without being locked into specific field names or detection logic.
 *
 * @template TExtension - The custom fields to add to contexts
 * @template DataModel - The Convex data model
 * @template Visibility - The function visibility
 *
 * @param config - Configuration for context extension
 * @param builders - The actual Convex builders from _generated/server
 * @returns Object with configured internal builders
 *
 * @example
 * ```typescript
 * // Define custom authentication fields
 * type MyAuthFields = {
 *   userId: UserId | null;
 *   orgId: OrgId | null;
 *   permissions: string[];
 * };
 *
 * // Create builders with custom context
 * const builders = createGenericInternalBuilders<MyAuthFields>(
 *   {
 *     extendContext: (ctx) => ({
 *       userId: detectUser(ctx),
 *       orgId: detectOrg(ctx),
 *       permissions: getPermissions(ctx),
 *     }),
 *   },
 *   {
 *     query: internalQuery,
 *     mutation: internalMutation,
 *     action: internalAction,
 *   }
 * );
 *
 * // Use in functions with extended context
 * export const myQuery = builders.query({
 *   args: z.object({ id: zid('users') }),
 *   handler: async (ctx, args) => {
 *     // ctx.userId, ctx.orgId, ctx.permissions are all available
 *   }
 * });
 * ```
 */
export function createGenericInternalBuilders<
  TExtension extends Record<string, unknown>,
  DataModel extends GenericDataModel = GenericDataModel,
  Visibility extends FunctionVisibility = 'internal',
>(
  config: GenericContextConfig<TExtension, DataModel>,
  builders: GenericBuilderConfig<DataModel, Visibility>
): {
  query: ReturnType<
    typeof zInternalCustomQuery<
      Record<string, never>,
      TExtension,
      Record<string, never>,
      Visibility,
      DataModel
    >
  >;
  mutation: ReturnType<
    typeof zInternalCustomMutation<
      Record<string, never>,
      TExtension,
      Record<string, never>,
      Visibility,
      DataModel
    >
  >;
  action: ReturnType<
    typeof zInternalCustomAction<
      Record<string, never>,
      TExtension,
      Record<string, never>,
      Visibility,
      DataModel
    >
  >;
} {
  /**
   * Generic internal query builder.
   * Extends context with custom fields via the provided extension function.
   */
  const query = zInternalCustomQuery(builders.query, {
    args: {},
    input: async (ctx: GenericQueryCtx<DataModel>) => {
      const extension = config.extendContext(ctx);
      return {
        ctx: {
          ...ctx,
          ...extension,
        } as ExtendedQueryContext<TExtension, DataModel>,
        args: {},
      };
    },
  });

  /**
   * Generic internal mutation builder.
   * Extends context with custom fields via the provided extension function.
   */
  const mutation = zInternalCustomMutation(builders.mutation, {
    args: {},
    input: async (ctx: GenericMutationCtx<DataModel>) => {
      const extension = config.extendContext(ctx);
      return {
        ctx: {
          ...ctx,
          ...extension,
        } as ExtendedMutationContext<TExtension, DataModel>,
        args: {},
      };
    },
  });

  /**
   * Generic internal action builder.
   * Extends context with custom fields via the provided extension function.
   */
  const action = zInternalCustomAction(builders.action, {
    args: {},
    input: async (ctx: GenericActionCtx<DataModel>) => {
      const extension = config.extendContext(ctx);
      return {
        ctx: {
          ...ctx,
          ...extension,
        } as ExtendedActionContext<TExtension, DataModel>,
        args: {},
      };
    },
  });

  return {
    query,
    mutation,
    action,
  };
}
