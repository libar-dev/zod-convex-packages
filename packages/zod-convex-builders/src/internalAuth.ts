/**
 * @libar-dev/zod-convex-builders - Internal Authentication Module
 *
 * Provides workflow-aware internal authentication builders that automatically
 * detect workflow contexts and inject appropriate authentication markers.
 *
 * This module enables clean separation of concerns:
 * - Package provides the builder pattern and context types
 * - App provides workflow detection logic and user markers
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

// Generic ID type that apps will specialize
type GenericId<TableName extends string = string> = string & {
  __tableName: TableName;
};

/**
 * Internal query context with authentication information.
 * Extends the base query context with user identification and workflow detection.
 */
export interface InternalQueryContext<
  DataModel extends GenericDataModel = GenericDataModel,
> extends GenericQueryCtx<DataModel> {
  userId: GenericId<'users'> | null;
  isWorkflowContext: boolean;
}

/**
 * Internal mutation context with authentication information.
 * Extends the base mutation context with user identification and workflow detection.
 */
export interface InternalMutationContext<
  DataModel extends GenericDataModel = GenericDataModel,
> extends GenericMutationCtx<DataModel> {
  userId: GenericId<'users'> | null;
  isWorkflowContext: boolean;
}

/**
 * Internal action context with authentication information.
 * Extends the base action context with user identification and workflow detection.
 */
export interface InternalActionContext<
  DataModel extends GenericDataModel = GenericDataModel,
> extends GenericActionCtx<DataModel> {
  userId: GenericId<'users'> | null;
  isWorkflowContext: boolean;
}

/**
 * Configuration for workflow detection and authentication.
 * Apps provide this configuration to customize behavior.
 */
export interface WorkflowDetectionConfig<
  DataModel extends GenericDataModel = GenericDataModel,
> {
  /**
   * The special user ID marker used for workflow operations.
   * This should be a constant that cannot collide with real user IDs.
   */
  workflowUserMarker: GenericId<'users'>;

  /**
   * Function to detect if the current context is a workflow.
   * This allows apps to provide their own workflow detection logic.
   */
  detectWorkflow: (
    ctx:
      | GenericQueryCtx<DataModel>
      | GenericMutationCtx<DataModel>
      | GenericActionCtx<DataModel>
  ) => boolean;
}

/**
 * Builder configuration with the actual Convex builders from _generated/server.
 */
export interface BuilderConfig<
  DataModel extends GenericDataModel = GenericDataModel,
  Visibility extends FunctionVisibility = 'internal',
> {
  query: QueryBuilder<DataModel, Visibility>;
  mutation: MutationBuilder<DataModel, Visibility>;
  action: ActionBuilder<DataModel, Visibility>;
}

/**
 * Creates internal authenticated builders with workflow detection.
 *
 * @param config - Workflow detection configuration from the app
 * @param builders - The actual Convex builders from _generated/server
 * @returns Object with configured internal authenticated builders
 *
 * @example
 * ```typescript
 * const builders = createInternalAuthBuilders(
 *   {
 *     workflowUserMarker: WORKFLOW_CONTEXT_MARKERS.NO_USER_NEEDED,
 *     detectWorkflow: isWorkflowContext,
 *   },
 *   {
 *     query: internalQuery,
 *     mutation: internalMutation,
 *     action: internalAction,
 *   }
 * );
 *
 * export const myQuery = builders.internalAuthenticatedQuery({
 *   args: z.object({ id: zid('users') }),
 *   handler: async (ctx, args) => {
 *     // ctx.userId and ctx.isWorkflowContext are available
 *   }
 * });
 * ```
 */
export function createInternalAuthBuilders<
  DataModel extends GenericDataModel = GenericDataModel,
  Visibility extends FunctionVisibility = 'internal',
>(
  config: WorkflowDetectionConfig<DataModel>,
  builders: BuilderConfig<DataModel, Visibility>
): {
  internalAuthenticatedQuery: ReturnType<
    typeof zInternalCustomQuery<
      Record<string, never>,
      { userId: GenericId<'users'> | null; isWorkflowContext: boolean },
      Record<string, never>,
      Visibility,
      DataModel
    >
  >;
  internalAuthenticatedMutation: ReturnType<
    typeof zInternalCustomMutation<
      Record<string, never>,
      { userId: GenericId<'users'> | null; isWorkflowContext: boolean },
      Record<string, never>,
      Visibility,
      DataModel
    >
  >;
  internalAuthenticatedAction: ReturnType<
    typeof zInternalCustomAction<
      Record<string, never>,
      { userId: GenericId<'users'> | null; isWorkflowContext: boolean },
      Record<string, never>,
      Visibility,
      DataModel
    >
  >;
} {
  /**
   * Internal authenticated query builder.
   * Automatically detects workflow context and injects authentication.
   */
  const internalAuthenticatedQuery = zInternalCustomQuery(builders.query, {
    args: {},
    input: async (ctx: GenericQueryCtx<DataModel>) => {
      const isWorkflowCtx = config.detectWorkflow(ctx);
      const userId = isWorkflowCtx ? config.workflowUserMarker : null;

      return {
        ctx: {
          ...ctx,
          userId,
          isWorkflowContext: isWorkflowCtx,
        } as InternalQueryContext<DataModel>,
        args: {},
      };
    },
  });

  /**
   * Internal authenticated mutation builder.
   * Automatically detects workflow context and injects authentication.
   */
  const internalAuthenticatedMutation = zInternalCustomMutation(
    builders.mutation,
    {
      args: {},
      input: async (ctx: GenericMutationCtx<DataModel>) => {
        const isWorkflowCtx = config.detectWorkflow(ctx);
        const userId = isWorkflowCtx ? config.workflowUserMarker : null;

        return {
          ctx: {
            ...ctx,
            userId,
            isWorkflowContext: isWorkflowCtx,
          } as InternalMutationContext<DataModel>,
          args: {},
        };
      },
    }
  );

  /**
   * Internal authenticated action builder.
   * Automatically detects workflow context and injects authentication.
   */
  const internalAuthenticatedAction = zInternalCustomAction(builders.action, {
    args: {},
    input: async (ctx: GenericActionCtx<DataModel>) => {
      const isWorkflowCtx = config.detectWorkflow(ctx);
      const userId = isWorkflowCtx ? config.workflowUserMarker : null;

      return {
        ctx: {
          ...ctx,
          userId,
          isWorkflowContext: isWorkflowCtx,
        } as InternalActionContext<DataModel>,
        args: {},
      };
    },
  });

  return {
    internalAuthenticatedQuery,
    internalAuthenticatedMutation,
    internalAuthenticatedAction,
  };
}
