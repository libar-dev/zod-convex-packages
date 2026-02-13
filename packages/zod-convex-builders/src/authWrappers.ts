/**
 * @libar-dev/zod-convex-builders - Direct Authentication Wrappers
 *
 * Direct wrapper pattern for authentication-aware functions using PropertyValidators.
 * Eliminates custom function indirection and type compatibility issues while providing
 * type-safe authentication context injection.
 *
 * **Architecture**: Direct builder wrapping with handler-level context injection
 * - No `Overwrite` types - preserves Convex native type system
 * - PropertyValidators-only (requires @libar-dev/zod-convex-gen)
 * - Zero custom function overhead
 * - Type-compatible with base Convex helpers
 * - Validator-based return types for compile-time AND runtime type safety
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This file bridges PropertyValidators and Convex type systems with
 * authentication context injection. Type-level `any` is required for generic constraint
 * compatibility with Convex runtime.
 *
 * CRITICAL DISTINCTION:
 * - Type-level: `args as any`, `ctx: GenericQueryCtx`, `Promise<any>` in inner handlers (SAFE - generic bridges)
 * - Runtime-level: All values validated via Convex PropertyValidators at function boundaries
 *
 * SAFETY GUARANTEES:
 * - All runtime validation via Convex's built-in PropertyValidators system
 * - Explicit type parameters maintain API contract (InferHandlerReturns<R>, InferReturns<R>)
 * - Type assertions bridge generic constraints while preserving end-to-end type safety
 * - Optional returns validators enable runtime return type validation
 *
 * @packageDocumentation
 * @copyright 2025 Libar AI
 * @license MIT
 */

import type {
  QueryBuilder,
  MutationBuilder,
  ActionBuilder,
  GenericDataModel,
  GenericQueryCtx,
  GenericMutationCtx,
  GenericActionCtx,
  FunctionVisibility,
  RegisteredQuery,
  RegisteredMutation,
  RegisteredAction,
} from 'convex/server';
import type { PropertyValidators, ObjectType, Validator } from 'convex/values';
import type {
  ZodToConvexArgs,
  InferHandlerReturns,
  InferReturns,
} from '@libar-dev/zod-convex-core';
import type { WorkflowUserId } from './types/branded.js';

// ===== Context Types (Type-Erased for Generic Stability) =====

/**
 * Authenticated query context with user information
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * Uses type intersection to extend base context (NOT Overwrite)
 */
export type AuthenticatedQueryContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericQueryCtx<DataModel> & {
  userId: TUserId;
  memberships: TMembership[];
};

/**
 * Authenticated mutation context with user information
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * Uses type intersection to extend base context (NOT Overwrite)
 */
export type AuthenticatedMutationContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericMutationCtx<DataModel> & {
  userId: TUserId;
  memberships: TMembership[];
};

/**
 * Authenticated action context with user information
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * Uses type intersection to extend base context (NOT Overwrite)
 */
export type AuthenticatedActionContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericActionCtx<DataModel> & {
  userId: TUserId | null;
  memberships: TMembership[];
};

/**
 * Optional authentication query context
 * User may or may not be authenticated
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 */
export type OptionalAuthQueryContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericQueryCtx<DataModel> & {
  userId: TUserId | null;
  memberships: TMembership[] | null;
};

/**
 * Optional authentication mutation context
 * User may or may not be authenticated
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 */
export type OptionalAuthMutationContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericMutationCtx<DataModel> & {
  userId: TUserId | null;
  memberships: TMembership[] | null;
};

/**
 * Admin query context with admin flag
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * Uses type intersection to extend authenticated context
 */
export type AdminQueryContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericQueryCtx<DataModel> & {
  userId: TUserId;
  memberships: TMembership[];
  isAdmin: true;
};

/**
 * Admin mutation context with admin flag
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * Uses type intersection to extend authenticated context
 */
export type AdminMutationContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericMutationCtx<DataModel> & {
  userId: TUserId;
  memberships: TMembership[];
  isAdmin: true;
};

// ===== Configuration Interface =====

/**
 * Configuration for auth wrappers with dependency injection
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). This enables zero-cast integration when types
 * are specified at factory creation, while maintaining backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel from _generated/server
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * @example Zero-Cast Integration (Recommended)
 * ```typescript
 * import { createAuthWrappers } from '@libar-dev/zod-convex-builders';
 * import type { UserId, Membership } from './types';
 *
 * const authWrappers = createAuthWrappers<DataModel, UserId, Membership>(
 *   {
 *     isWorkflowContext: (ctx) => ctx.auth?.workflowId !== undefined,
 *     getAuthenticatedUserId: async (ctx) => {
 *       const identity = await ctx.auth.getUserIdentity();
 *       if (!identity) throw new Error('Not authenticated');
 *       return asUserId(identity.subject);  // Returns UserId (typed)
 *     },
 *     getUserMemberships: async (ctx, userId) => {
 *       return await getMemberships(ctx, userId);  // Returns Membership[] (typed)
 *     },
 *     workflowUserMarker: asWorkflowUserId('WORKFLOW_USER'),
 *   },
 *   { query, mutation, action }
 * );
 * // ✅ Zero casts - types flow automatically through all wrappers
 * export const zAuthenticatedQuery = authWrappers.zAuthenticatedQuery;
 * ```
 *
 * @example Backward Compatible (Existing Code)
 * ```typescript
 * const authWrappers = createAuthWrappers(
 *   {
 *     getAuthenticatedUserId: async (ctx) => identity.subject,  // Returns string
 *     getUserMemberships: async (ctx, userId) => memberships,   // Returns unknown[]
 *     // ... config
 *   },
 *   { query, mutation, action }
 * );
 * // ✅ Works unchanged - defaults to string and unknown[]
 * ```
 */
export interface AuthConfig<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> {
  /**
   * Check if the context is a workflow context
   *
   * Workflow contexts are function calls initiated by Convex workflows
   * rather than user-initiated requests. They require special handling
   * for authentication and authorization.
   */
  isWorkflowContext: (
    ctx:
      | GenericQueryCtx<DataModel>
      | GenericMutationCtx<DataModel>
      | GenericActionCtx<DataModel>
  ) => boolean;

  /**
   * Get authenticated user ID, throws if not authenticated
   *
   * **Convex-Native Pattern**: Returns TUserId (generic type parameter).
   * When factory created with type parameters, this returns the specified branded type.
   * With defaults, returns string for backward compatibility.
   *
   * **Note**: Actions not supported - auth functions require database access (ctx.db).
   * Action wrappers handle authentication separately without calling this function.
   *
   * @throws Error when user is not authenticated
   */
  getAuthenticatedUserId: (
    ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>
  ) => Promise<TUserId>;

  /**
   * Get authenticated user ID or null if not authenticated
   *
   * **Convex-Native Pattern**: Returns TUserId | null (generic type parameter).
   * When factory created with type parameters, this returns the specified branded type or null.
   * With defaults, returns string | null for backward compatibility.
   * Similar to getAuthenticatedUserId but returns null instead of throwing.
   * Useful for optional authentication scenarios.
   *
   * **Note**: Actions not supported - auth functions require database access (ctx.db).
   * Action wrappers handle authentication separately without calling this function.
   */
  getAuthenticatedUserIdOrNull: (
    ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>
  ) => Promise<TUserId | null>;

  /**
   * Get user memberships
   *
   * **Convex-Native Pattern**: Accepts TUserId and returns TMembership[] (generic type parameters).
   * When factory created with type parameters, this accepts and returns specified branded types.
   * With defaults, accepts string and returns unknown[] for backward compatibility.
   * Retrieves organization/company memberships for multi-tenant systems.
   * Used for role-based access control and tenant isolation.
   *
   * **Note**: Actions not supported - membership functions require database access (ctx.db).
   * Action wrappers handle authentication separately without calling this function.
   */
  getUserMemberships: (
    ctx: GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>,
    userId: TUserId
  ) => Promise<TMembership[]>;

  /**
   * Special marker for workflow contexts that don't need a user
   *
   * **CRITICAL**: Use branded WorkflowUserId type to distinguish from regular user IDs.
   * This prevents accidental conflation of workflow markers with actual user identifiers.
   */
  workflowUserMarker: WorkflowUserId;

  /**
   * Logging functions
   *
   * **Convex-Native Pattern**: Fixed to Record<string, unknown> to avoid generic explosion.
   * Package logs structured data that consumers can transform if needed for their logging system.
   * Keeping log type generic was unnecessary complexity (4th type parameter).
   */
  log: {
    info: (
      ctx:
        | GenericQueryCtx<DataModel>
        | GenericMutationCtx<DataModel>
        | GenericActionCtx<DataModel>,
      data: Record<string, unknown>
    ) => void;
    error: (
      ctx:
        | GenericQueryCtx<DataModel>
        | GenericMutationCtx<DataModel>
        | GenericActionCtx<DataModel>,
      data: Record<string, unknown>
    ) => void;
  };

  /**
   * Optional error constructor for authentication errors
   * Default: Error
   */
  errorConstructor?: new (message: string) => Error;

  /**
   * Optional function to check admin role
   * If not provided, admin wrappers won't be created
   *
   * **Convex-Native Pattern**: Accepts TMembership (generic type parameter).
   * When factory created with type parameters, this receives the specified membership type.
   * With defaults, accepts unknown for backward compatibility.
   */
  isAdminRole?: (membership: TMembership) => boolean;
}

// ===== Factory Function =====

/**
 * Create authentication-aware wrappers with dependency injection
 *
 * **Convex-Native Pattern**: This function uses optional generic parameters with defaults
 * for variable consumer types (TUserId, TMembership), enabling zero-cast integration when
 * types are specified while maintaining backward compatibility via defaults.
 *
 * Direct wrapper pattern that injects authentication context into handlers without custom
 * function indirection, with types flowing automatically from factory configuration.
 *
 * @template DataModel - Convex GenericDataModel type from generated server
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 * @template QueryVisibility - Function visibility for queries ('public' | 'internal')
 * @template MutationVisibility - Function visibility for mutations ('public' | 'internal')
 * @template ActionVisibility - Function visibility for actions ('public' | 'internal')
 *
 * @param config - Authentication configuration with type-safe dependencies
 * @param builders - The actual Convex builders (query, mutation, action)
 * @returns Pre-configured authentication wrappers with typed contexts
 *
 * @example Zero-Cast Integration (Recommended)
 * ```typescript
 * import type { UserId, Membership } from './types';
 *
 * const authWrappers = createAuthWrappers<DataModel, UserId, Membership>(
 *   {
 *     getAuthenticatedUserId: async (ctx) => asUserId(identity.subject),
 *     getUserMemberships: async (ctx, userId) => getMemberships(ctx, userId),
 *     // ... config
 *   },
 *   { query, mutation, action }
 * );
 *
 * export const getProfile = authWrappers.zAuthenticatedQuery({
 *   args: myArgsFields,
 *   handler: async (ctx, args) => {
 *     // ✅ ctx.userId is UserId (zero casts!)
 *     // ✅ ctx.memberships is Membership[] (zero casts!)
 *     return await ctx.db.get(args.userId);
 *   }
 * });
 * ```
 *
 * @example Backward Compatible
 * ```typescript
 * const authWrappers = createAuthWrappers(config, { query, mutation, action });
 * // ✅ Works unchanged - defaults to string and unknown[]
 * ```
 */
export function createAuthWrappers<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
  QueryVisibility extends FunctionVisibility = 'public',
  MutationVisibility extends FunctionVisibility = 'public',
  ActionVisibility extends FunctionVisibility = 'public',
>(
  config: AuthConfig<DataModel, TUserId, TMembership>,
  builders: {
    query: QueryBuilder<DataModel, QueryVisibility>;
    mutation: MutationBuilder<DataModel, MutationVisibility>;
    action: ActionBuilder<DataModel, ActionVisibility>;
  }
): {
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zAuthenticatedQuery: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AuthenticatedQueryContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredQuery<
    QueryVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zAuthenticatedMutation: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AuthenticatedMutationContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredMutation<
    MutationVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zAuthenticatedAction: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AuthenticatedActionContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredAction<
    ActionVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zOptionalAuthQuery: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: OptionalAuthQueryContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredQuery<
    QueryVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zOptionalAuthMutation: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: OptionalAuthMutationContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredMutation<
    MutationVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type (admin return type)
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zAdminQuery?: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AdminQueryContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredQuery<
    QueryVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type (admin return type)
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  zAdminMutation?: <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AdminMutationContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }) => RegisteredMutation<
    MutationVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  >;
} {
  const ErrorClass = config.errorConstructor || Error;

  // ===== AUTHENTICATED QUERY =====
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  const zAuthenticatedQuery = <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AuthenticatedQueryContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }): RegisteredQuery<
    QueryVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  > => {
    const { args, handler, returns } = options;

    // @architectural-directive: library-generic-constraint
    // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
    // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
    return builders.query({
      args: args as any,
      ...(returns !== undefined && { returns }),
      // @architectural-directive: library-generic-constraint
      // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
      // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
      handler: async (
        ctx: GenericQueryCtx<DataModel>,
        argsObject: unknown
      ): Promise<any> => {
        const componentName = 'zAuthenticatedQuery';

        // Handle workflow contexts
        if (config.isWorkflowContext(ctx)) {
          config.log.info(ctx, {
            component: componentName,
            event: 'WorkflowContext_Detected',
            message: 'Workflow context detected, using workflow user marker',
          });

          const authCtx: AuthenticatedQueryContext<
            DataModel,
            TUserId,
            TMembership
          > = {
            ...ctx,
            userId: config.workflowUserMarker as unknown as TUserId,
            memberships: [],
          };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        }

        // Standard authentication flow
        const userId = await config.getAuthenticatedUserId(ctx);
        const memberships = await config.getUserMemberships(ctx, userId);

        config.log.info(ctx, {
          component: componentName,
          event: 'Authentication_Successful',
          userId,
          membershipCount: memberships.length,
        });

        const authCtx: AuthenticatedQueryContext<
          DataModel,
          TUserId,
          TMembership
        > = {
          ...ctx,
          userId,
          memberships,
        };

        return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
      },
      // @architectural-directive: library-generic-constraint
      // Reason: Explicit return type assertion for RegisteredQuery generic compatibility
      // Impact: Type safety maintained through Convex validation and explicit generic parameters
    }) as RegisteredQuery<
      QueryVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
  };

  // ===== AUTHENTICATED MUTATION =====
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  const zAuthenticatedMutation = <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AuthenticatedMutationContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }): RegisteredMutation<
    MutationVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  > => {
    const { args, handler, returns } = options;

    // @architectural-directive: library-generic-constraint
    // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
    // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
    return builders.mutation({
      args: args as any,
      ...(returns !== undefined && { returns }),
      // @architectural-directive: library-generic-constraint
      // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
      // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
      handler: async (
        ctx: GenericMutationCtx<DataModel>,
        argsObject: unknown
      ): Promise<any> => {
        const componentName = 'zAuthenticatedMutation';

        // Handle workflow contexts
        if (config.isWorkflowContext(ctx)) {
          config.log.info(ctx, {
            component: componentName,
            event: 'WorkflowContext_Detected',
            message: 'Workflow context detected, using workflow user marker',
          });

          const authCtx: AuthenticatedMutationContext<
            DataModel,
            TUserId,
            TMembership
          > = {
            ...ctx,
            userId: config.workflowUserMarker as unknown as TUserId,
            memberships: [],
          };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        }

        // Standard authentication flow
        const userId = await config.getAuthenticatedUserId(ctx);
        const memberships = await config.getUserMemberships(ctx, userId);

        config.log.info(ctx, {
          component: componentName,
          event: 'Authentication_Successful',
          userId,
          membershipCount: memberships.length,
        });

        const authCtx: AuthenticatedMutationContext<
          DataModel,
          TUserId,
          TMembership
        > = {
          ...ctx,
          userId,
          memberships,
        };

        return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
      },
      // @architectural-directive: library-generic-constraint
      // Reason: Explicit return type assertion for RegisteredMutation generic compatibility
      // Impact: Type safety maintained through Convex validation and explicit generic parameters
    }) as RegisteredMutation<
      MutationVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
  };

  // ===== AUTHENTICATED ACTION =====
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  const zAuthenticatedAction = <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: AuthenticatedActionContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }): RegisteredAction<
    ActionVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  > => {
    const { args, handler, returns } = options;

    // @architectural-directive: library-generic-constraint
    // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
    // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
    return builders.action({
      args: args as any,
      ...(returns !== undefined && { returns }),
      // @architectural-directive: library-generic-constraint
      // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
      // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
      handler: async (
        ctx: GenericActionCtx<DataModel>,
        argsObject: unknown
      ): Promise<any> => {
        const componentName = 'zAuthenticatedAction';

        // Handle workflow contexts
        if (config.isWorkflowContext(ctx)) {
          config.log.info(ctx, {
            component: componentName,
            event: 'WorkflowContext_Detected',
            message: 'Workflow context detected, using workflow user marker',
          });

          const authCtx: AuthenticatedActionContext<
            DataModel,
            TUserId,
            TMembership
          > = {
            ...ctx,
            userId: config.workflowUserMarker as unknown as TUserId,
            memberships: [],
          };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        }

        // For actions, authentication is typically handled by calling authenticated queries/mutations
        // or passing userId as action arguments
        config.log.info(ctx, {
          component: componentName,
          event: 'Action_Context_Prepared',
          message:
            'Action context prepared - authentication should be handled within action',
        });

        const authCtx: AuthenticatedActionContext<
          DataModel,
          TUserId,
          TMembership
        > = {
          ...ctx,
          userId: null,
          memberships: [],
        };

        return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
      },
      // @architectural-directive: library-generic-constraint
      // Reason: Explicit return type assertion for RegisteredAction generic compatibility
      // Impact: Type safety maintained through Convex validation and explicit generic parameters
    }) as RegisteredAction<
      ActionVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
  };

  // ===== OPTIONAL AUTH QUERY =====
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  const zOptionalAuthQuery = <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: OptionalAuthQueryContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }): RegisteredQuery<
    QueryVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  > => {
    const { args, handler, returns } = options;

    // @architectural-directive: library-generic-constraint
    // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
    // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
    return builders.query({
      args: args as any,
      ...(returns !== undefined && { returns }),
      // @architectural-directive: library-generic-constraint
      // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
      // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
      handler: async (
        ctx: GenericQueryCtx<DataModel>,
        argsObject: unknown
      ): Promise<any> => {
        const componentName = 'zOptionalAuthQuery';

        // Handle workflow contexts
        if (config.isWorkflowContext(ctx)) {
          config.log.info(ctx, {
            component: componentName,
            event: 'WorkflowContext_Detected',
            message: 'Workflow context detected, using workflow user marker',
          });

          const authCtx: OptionalAuthQueryContext<
            DataModel,
            TUserId,
            TMembership
          > = {
            ...ctx,
            userId: config.workflowUserMarker as unknown as TUserId,
            memberships: [],
          };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        }

        // Optional authentication flow
        const userId = await config.getAuthenticatedUserIdOrNull(ctx);
        const memberships = userId
          ? await config.getUserMemberships(ctx, userId)
          : null;

        config.log.info(ctx, {
          component: componentName,
          event: 'OptionalAuth_Processed',
          authenticated: !!userId,
          membershipCount: memberships?.length || 0,
        });

        const authCtx: OptionalAuthQueryContext<
          DataModel,
          TUserId,
          TMembership
        > = {
          ...ctx,
          userId,
          memberships,
        };

        return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
      },
      // @architectural-directive: library-generic-constraint
      // Reason: Explicit return type assertion for RegisteredQuery generic compatibility
      // Impact: Type safety maintained through Convex validation and explicit generic parameters
    }) as RegisteredQuery<
      QueryVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
  };

  // ===== OPTIONAL AUTH MUTATION =====
  // @architectural-directive: library-generic-constraint
  // Reason: Generic validator constraint - accepts any Convex Validator type
  // Impact: Type-level only, runtime validation via Convex PropertyValidators
  const zOptionalAuthMutation = <
    Args extends PropertyValidators,
    R extends Validator<any, any, any> | undefined = undefined,
  >(options: {
    args: Args;
    handler: (
      ctx: OptionalAuthMutationContext<DataModel, TUserId, TMembership>,
      args: ZodToConvexArgs<Args>
    ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
    returns?: R;
  }): RegisteredMutation<
    MutationVisibility,
    ObjectType<Args>,
    Promise<InferReturns<R>>
  > => {
    const { args, handler, returns } = options;

    // @architectural-directive: library-generic-constraint
    // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
    // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
    return builders.mutation({
      args: args as any,
      ...(returns !== undefined && { returns }),
      // @architectural-directive: library-generic-constraint
      // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
      // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
      handler: async (
        ctx: GenericMutationCtx<DataModel>,
        argsObject: unknown
      ): Promise<any> => {
        const componentName = 'zOptionalAuthMutation';

        // Handle workflow contexts
        if (config.isWorkflowContext(ctx)) {
          config.log.info(ctx, {
            component: componentName,
            event: 'WorkflowContext_Detected',
            message: 'Workflow context detected, using workflow user marker',
          });

          const authCtx: OptionalAuthMutationContext<
            DataModel,
            TUserId,
            TMembership
          > = {
            ...ctx,
            userId: config.workflowUserMarker as unknown as TUserId,
            memberships: [],
          };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        }

        // Optional authentication flow
        const userId = await config.getAuthenticatedUserIdOrNull(ctx);
        const memberships = userId
          ? await config.getUserMemberships(ctx, userId)
          : null;

        config.log.info(ctx, {
          component: componentName,
          event: 'OptionalAuth_Processed',
          authenticated: !!userId,
          membershipCount: memberships?.length || 0,
        });

        const authCtx: OptionalAuthMutationContext<
          DataModel,
          TUserId,
          TMembership
        > = {
          ...ctx,
          userId,
          memberships,
        };

        return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
      },
      // @architectural-directive: library-generic-constraint
      // Reason: Explicit return type assertion for RegisteredMutation generic compatibility
      // Impact: Type safety maintained through Convex validation and explicit generic parameters
    }) as RegisteredMutation<
      MutationVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
  };

  // Build the result object with all wrappers
  const result: {
    zAuthenticatedQuery: typeof zAuthenticatedQuery;
    zAuthenticatedMutation: typeof zAuthenticatedMutation;
    zAuthenticatedAction: typeof zAuthenticatedAction;
    zOptionalAuthQuery: typeof zOptionalAuthQuery;
    zOptionalAuthMutation: typeof zOptionalAuthMutation;
    // @architectural-directive: library-generic-constraint
    // Reason: Generic validator constraint - accepts any Convex Validator type (admin wrappers)
    // Impact: Type-level only, runtime validation via Convex PropertyValidators
    zAdminQuery?: <
      Args extends PropertyValidators,
      R extends Validator<any, any, any> | undefined = undefined,
    >(options: {
      args: Args;
      handler: (
        ctx: AdminQueryContext<DataModel, TUserId, TMembership>,
        args: ZodToConvexArgs<Args>
      ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
      returns?: R;
    }) => RegisteredQuery<
      QueryVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
    // @architectural-directive: library-generic-constraint
    // Reason: Generic validator constraint - accepts any Convex Validator type (admin)
    // Impact: Type-level only, runtime validation via Convex PropertyValidators
    zAdminMutation?: <
      Args extends PropertyValidators,
      R extends Validator<any, any, any> | undefined = undefined,
    >(options: {
      args: Args;
      handler: (
        ctx: AdminMutationContext<DataModel, TUserId, TMembership>,
        args: ZodToConvexArgs<Args>
      ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
      returns?: R;
    }) => RegisteredMutation<
      MutationVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    >;
  } = {
    zAuthenticatedQuery,
    zAuthenticatedMutation,
    zAuthenticatedAction,
    zOptionalAuthQuery,
    zOptionalAuthMutation,
  };

  // ===== ADMIN WRAPPERS (optional) =====
  if (config.isAdminRole) {
    const isAdminRole = config.isAdminRole;

    // @architectural-directive: library-generic-constraint
    // Reason: Generic validator constraint - accepts any Convex Validator type
    // Impact: Type-level only, runtime validation via Convex PropertyValidators
    const zAdminQuery = <
      Args extends PropertyValidators,
      R extends Validator<any, any, any> | undefined = undefined,
    >(options: {
      args: Args;
      handler: (
        ctx: AdminQueryContext<DataModel, TUserId, TMembership>,
        args: ZodToConvexArgs<Args>
      ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
      returns?: R;
    }): RegisteredQuery<
      QueryVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    > => {
      const { args, handler, returns } = options;

      // @architectural-directive: library-generic-constraint
      // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
      // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
      return builders.query({
        args: args as any,
        ...(returns !== undefined && { returns }),
        // @architectural-directive: library-generic-constraint
        // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
        // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
        handler: async (
          ctx: GenericQueryCtx<DataModel>,
          argsObject: unknown
        ): Promise<any> => {
          const componentName = 'zAdminQuery';

          // Handle workflow contexts - allow workflow access for admin functions
          if (config.isWorkflowContext(ctx)) {
            config.log.info(ctx, {
              component: componentName,
              event: 'WorkflowContext_Admin_Access',
              message: 'Workflow context detected, granting admin access',
            });

            const authCtx: AdminQueryContext<DataModel, TUserId, TMembership> =
              {
                ...ctx,
                userId: config.workflowUserMarker as unknown as TUserId,
                memberships: [],
                isAdmin: true,
              };

            return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
          }

          // Standard authentication and admin verification
          const userId = await config.getAuthenticatedUserId(ctx);
          const memberships = await config.getUserMemberships(ctx, userId);

          // Check if user has admin role
          const hasAdminRole = memberships.some(isAdminRole);

          if (!hasAdminRole) {
            config.log.error(ctx, {
              component: componentName,
              event: 'AdminAccess_Denied',
              userId,
              membershipCount: memberships.length,
            });
            throw new ErrorClass('Admin access required');
          }

          config.log.info(ctx, {
            component: componentName,
            event: 'AdminAuth_Successful',
            userId,
            membershipCount: memberships.length,
          });

          const authCtx: AdminQueryContext<DataModel, TUserId, TMembership> = {
            ...ctx,
            userId,
            memberships,
            isAdmin: true,
          };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        },
        // @architectural-directive: library-generic-constraint
        // Reason: Explicit return type assertion for RegisteredQuery generic compatibility
        // Impact: Type safety maintained through Convex validation and explicit generic parameters
      }) as RegisteredQuery<
        QueryVisibility,
        ObjectType<Args>,
        Promise<InferReturns<R>>
      >;
    };

    // @architectural-directive: library-generic-constraint
    // Reason: Generic validator constraint - accepts any Convex Validator type
    // Impact: Type-level only, runtime validation via Convex PropertyValidators
    const zAdminMutation = <
      Args extends PropertyValidators,
      R extends Validator<any, any, any> | undefined = undefined,
    >(options: {
      args: Args;
      handler: (
        ctx: AdminMutationContext<DataModel, TUserId, TMembership>,
        args: ZodToConvexArgs<Args>
      ) => InferHandlerReturns<R> | Promise<InferHandlerReturns<R>>;
      returns?: R;
    }): RegisteredMutation<
      MutationVisibility,
      ObjectType<Args>,
      Promise<InferReturns<R>>
    > => {
      const { args, handler, returns } = options;

      // @architectural-directive: library-generic-constraint
      // Reason: PropertyValidators type for Convex function args, runtime values fully validated by Convex
      // Impact: Type-level constraint for generic function builders, ensures Convex compatibility
      return builders.mutation({
        args: args as any,
        ...(returns !== undefined && { returns }),
        // @architectural-directive: library-generic-constraint
        // Reason: Runtime handler with Convex validation, args passed directly without Zod parsing
        // Impact: Type safety enforced at Convex validation boundary, zero Zod overhead
        handler: async (
          ctx: GenericMutationCtx<DataModel>,
          argsObject: unknown
        ): Promise<any> => {
          const componentName = 'zAdminMutation';

          // Handle workflow contexts - allow workflow access for admin functions
          if (config.isWorkflowContext(ctx)) {
            config.log.info(ctx, {
              component: componentName,
              event: 'WorkflowContext_Admin_Access',
              message: 'Workflow context detected, granting admin access',
            });

            const authCtx: AdminMutationContext<
              DataModel,
              TUserId,
              TMembership
            > = {
              ...ctx,
              userId: config.workflowUserMarker as unknown as TUserId,
              memberships: [],
              isAdmin: true,
            };

            return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
          }

          // Standard authentication and admin verification
          const userId = await config.getAuthenticatedUserId(ctx);
          const memberships = await config.getUserMemberships(ctx, userId);

          // Check if user has admin role
          const hasAdminRole = memberships.some(isAdminRole);

          if (!hasAdminRole) {
            config.log.error(ctx, {
              component: componentName,
              event: 'AdminAccess_Denied',
              userId,
              membershipCount: memberships.length,
            });
            throw new ErrorClass('Admin access required');
          }

          config.log.info(ctx, {
            component: componentName,
            event: 'AdminAuth_Successful',
            userId,
            membershipCount: memberships.length,
          });

          const authCtx: AdminMutationContext<DataModel, TUserId, TMembership> =
            {
              ...ctx,
              userId,
              memberships,
              isAdmin: true,
            };

          return await handler(authCtx, argsObject as ZodToConvexArgs<Args>);
        },
        // @architectural-directive: library-generic-constraint
        // Reason: Explicit return type assertion for RegisteredMutation generic compatibility
        // Impact: Type safety maintained through Convex validation and explicit generic parameters
      }) as RegisteredMutation<
        MutationVisibility,
        ObjectType<Args>,
        Promise<InferReturns<R>>
      >;
    };

    result.zAdminQuery = zAdminQuery;
    result.zAdminMutation = zAdminMutation;
  }

  return result;
}
