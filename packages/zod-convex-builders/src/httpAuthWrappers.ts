/**
 * @libar-dev/zod-convex-builders - HTTP Authentication Wrappers
 *
 * Factory pattern for creating authentication-aware HTTP actions following the
 * Convex-Native Package Design Pattern. Provides zero-cast type-safe HTTP handlers
 * with centralized authentication, authorization, and CORS configuration.
 *
 * **Architecture**: Direct HTTP action wrapping with automatic auth/CORS handling
 * - No manual authentication code in handlers
 * - Centralized CORS configuration (configure once, use everywhere)
 * - Framework-native FunctionReference for data access (HTTP actions use ctx.runQuery)
 * - Zero casts when types specified at factory creation
 * - Response-based error handling (401/403 responses, not exceptions)
 *
 * **Key Difference from Query/Mutation Wrappers:**
 * HTTP actions cannot access ctx.db directly. Authentication and authorization must use
 * ctx.runQuery() with FunctionReferences to internal queries/mutations. This maintains
 * type safety while respecting Convex's action runtime boundaries.
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This file bridges HTTP action runtime with authentication context
 * injection. Type-level `any` is required for generic constraint compatibility with
 * Convex HTTP action system.
 *
 * CRITICAL DISTINCTION:
 * - Type-level: `args as any`, `ctx: GenericActionCtx` in inner handlers (SAFE - generic bridges)
 * - Runtime-level: Authentication/authorization via FunctionReferences (type-safe)
 *
 * SAFETY GUARANTEES:
 * - Authentication via ctx.auth.getUserIdentity() (Convex built-in)
 * - Authorization via ctx.runQuery() with FunctionReferences (type-safe)
 * - Response-based errors prevent handler execution on auth failure
 * - CORS headers applied automatically to all responses
 *
 * @packageDocumentation
 * @copyright 2025 Libar AI
 * @license MIT
 */

import type {
  HttpActionBuilder,
  GenericDataModel,
  GenericActionCtx,
} from 'convex/server';
import type { WorkflowUserId } from './types/branded.js';

// ===== Error Classes =====

/**
 * Generic authorization error thrown when user lacks entity access
 *
 * **Type-Safe Error Detection**: Replaces brittle string-based error matching
 * (`error.message.includes('Not authorized')`) with instanceof checks for
 * compile-time safety and maintainability.
 *
 * **Domain-Agnostic Design**: Uses generic TEntityId parameter to work with
 * any entity type (companies, organizations, workspaces, projects, etc.).
 *
 * **Usage Pattern**:
 * ```typescript
 * // Throw with structured data
 * throw new EntityAccessDeniedError(
 *   'Not authorized for this entity: user lacks membership',
 *   entityId,
 *   userId
 * );
 *
 * // Catch with type-safe detection
 * const status = error instanceof EntityAccessDeniedError ? 403 : 500;
 * ```
 *
 * @template TEntityId - Entity ID type (default: string for flexibility)
 * @property code - Branded error code 'AUTHZ_DENIED' for programmatic detection
 * @property entityId - Optional entity ID for logging/debugging
 * @property userId - Optional user ID for logging/debugging
 */
export class EntityAccessDeniedError<
  TEntityId extends string = string,
> extends Error {
  readonly code = 'AUTHZ_DENIED' as const;

  constructor(
    message: string,
    public readonly entityId?: TEntityId,
    public readonly userId?: string
  ) {
    super(message);
    this.name = 'EntityAccessDeniedError';
    // Maintains proper stack trace for where error was thrown (V8 engines only)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, EntityAccessDeniedError);
    }
  }
}


// ===== Context Types (HTTP-Specific with Request) =====

/**
 * Authenticated HTTP action context with user information
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * **HTTP-Specific Features:**
 * - Includes Request object for body parsing
 * - Optional verifyEntityAccess helper for authorization
 * - No direct database access (actions use ctx.runQuery)
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 */
export type HttpAuthenticatedContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
  TEntityId extends string = string,
> = GenericActionCtx<DataModel> & {
  userId: TUserId;
  memberships: TMembership[];
  request: Request;
  /**
   * Optional helper for entity access verification
   * Only available if verifyEntityAccess provided in config
   */
  verifyEntityAccess?:
    | ((entityId: TEntityId) => Promise<void>)
    | undefined;
};

/**
 * Optional authentication HTTP action context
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
export type HttpOptionalAuthContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
> = GenericActionCtx<DataModel> & {
  userId: TUserId | null;
  memberships: TMembership[] | null;
  request: Request;
};

/**
 * Admin HTTP action context with admin flag
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Enables zero-cast integration when types specified,
 * maintains backward compatibility via defaults.
 *
 * @template DataModel - Convex GenericDataModel (required)
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 */
export type HttpAdminContext<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
  TEntityId extends string = string,
> = GenericActionCtx<DataModel> & {
  userId: TUserId;
  memberships: TMembership[];
  isAdmin: true;
  request: Request;
  verifyEntityAccess?:
    | ((entityId: TEntityId) => Promise<void>)
    | undefined;
};

// ===== Configuration Interface =====

/**
 * Configuration for HTTP authentication wrappers
 *
 * **Convex-Native Pattern**: Uses optional generic parameters with defaults for variable
 * consumer types (TUserId, TMembership). Framework types (GenericId, GenericActionCtx)
 * remain concrete (NOT generic) following Convex-Native design principles.
 *
 * **Key Principle**: "Use framework types when they're concrete. Use generic parameters
 * only for variable consumer types." This avoids generic explosion while maintaining
 * type safety. Limited to 3 type parameters maximum (DataModel, TUserId, TMembership).
 *
 * **Design Decision - Function Pattern (NOT FunctionReference)**:
 * HTTP wrappers use function pattern instead of FunctionReference for data access functions
 * (getUserMemberships, verifyCompanyAccess). This is a pragmatic deviation from strict
 * framework-native typing that serves the broader Convex-Native goal of zero-cast integration.
 *
 * **Why Functions Over FunctionReference?**
 * - Auth wrappers must **call** functions with generic-typed arguments (TUserId)
 * - FunctionReference requires type casts that break zero-cast integration goal
 * - Function pattern: Consumer writes one-time wrapper (~3 lines) → zero casts everywhere
 * - Trade-off: Minimal wrapper code for lifetime of zero casts and perfect type flow
 *
 * **Pattern Comparison**:
 * - FunctionReference: Simple config but 3 casts in wrapper (defeats zero-cast goal)
 * - Function Pattern: One-time wrapper but ZERO casts and full type inference
 *
 * This design prioritizes the **core Convex-Native principle** (zero casts, perfect type flow)
 * over strict framework type usage, aligning with broader pattern goals.
 *
 * @template DataModel - Convex GenericDataModel from _generated/server
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * @example Zero-Cast Integration (Recommended)
 * ```typescript
 * import { createHttpAuthWrappers } from '@libar-dev/zod-convex-builders';
 * import type { UserId, Membership, CompanyId } from './types';
 * import { internal } from './_generated/api';
 *
 * const httpAuthWrappers = createHttpAuthWrappers<DataModel, UserId, Membership, CompanyId>(
 *   {
 *     getUserIdFromIdentity: (subject) => asUserId(subject),
 *
 *     // Function pattern - consumer writes wrapper (one-time, ~3 lines)
 *     getUserMemberships: async (ctx, userId) => {
 *       return await ctx.runQuery(internal.auth.getMemberships, { userId });
 *     },
 *
 *     verifyEntityAccess: async (ctx, userId, entityId) => {
 *       return await ctx.runQuery(internal.auth.checkEntityAccess, { userId, entityId });
 *     },
 *
 *     cors: {
 *       clientOrigin: process.env.CLIENT_ORIGIN,
 *       fallbackOrigin: 'http://localhost:3000',
 *     },
 *     log: { info: console.log, error: console.error },
 *   },
 *   httpAction
 * );
 * // ✅ Zero casts - types flow automatically: TUserId → TMembership[]
 * // ✅ Perfect type inference through entire chain
 * export const httpAuthenticatedAction = httpAuthWrappers.httpAuthenticatedAction;
 * ```
 *
 * @example Backward Compatible (Existing Code)
 * ```typescript
 * const httpAuthWrappers = createHttpAuthWrappers(
 *   {
 *     getUserIdFromIdentity: (subject) => subject,  // Returns string
 *     getUserMemberships: async (ctx, userId) => {
 *       return await ctx.runQuery(internal.auth.getMemberships, { userId });
 *     },
 *     cors: { fallbackOrigin: 'http://localhost:3000' },
 *     log: { info: console.log, error: console.error },
 *   },
 *   httpAction
 * );
 * // ✅ Works unchanged - defaults to string and unknown[]
 * ```
 */
export interface HttpAuthConfig<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
  TEntityId extends string = string,
> {
  /**
   * Extract branded UserId from Convex auth identity subject
   *
   * **Convex-Native Pattern**: Returns TUserId (generic type parameter).
   * When factory created with type parameters, this returns the specified branded type.
   * With defaults, returns string for backward compatibility.
   *
   * @param subject - The subject string from ctx.auth.getUserIdentity()
   * @returns Branded or plain user ID
   *
   * @example
   * ```typescript
   * getUserIdFromIdentity: (subject) => asUserId(subject)
   * // Returns: UserId (branded type when TUserId = UserId specified)
   * ```
   */
  getUserIdFromIdentity: (subject: string) => TUserId;

  /**
   * Get user memberships via async function
   *
   * **Convex-Native Pattern**: Function pattern (NOT FunctionReference) enables zero-cast
   * integration. HTTP actions cannot access ctx.db, so consumer provides wrapper function
   * that calls ctx.runQuery() with their internal query reference.
   *
   * **Zero-Cast Integration**: Types flow automatically from TUserId to TMembership[].
   * Consumer writes simple one-line wrapper, package uses it without casts.
   *
   * @example
   * ```typescript
   * getUserMemberships: async (ctx, userId) => {
   *   return await ctx.runQuery(internal.auth.getMemberships, { userId });
   * }
   * // Returns: Membership[] (typed, zero casts)
   * ```
   */
  getUserMemberships: (
    ctx: GenericActionCtx<DataModel>,
    userId: TUserId
  ) => Promise<TMembership[]>;

  /**
   * Optional: Verify user has access to an entity
   *
   * **Domain-Agnostic Design**: Works with any entity type (companies, organizations,
   * workspaces, projects, etc.) via the TEntityId generic parameter.
   *
   * **Convex-Native Pattern**: Function pattern (NOT FunctionReference) enables zero-cast
   * integration. Consumer provides wrapper function that calls ctx.runQuery() with their
   * internal query reference.
   *
   * **Usage**: Handler calls `ctx.verifyEntityAccess(entityId)` when needed.
   * Not all endpoints require entity verification, so this is optional per-handler.
   * Function should throw ConvexError on access denial, wrapper converts to 403 Response.
   *
   * @example
   * ```typescript
   * verifyEntityAccess: async (ctx, userId, entityId) => {
   *   return await ctx.runQuery(internal.auth.checkEntityAccess, { userId, entityId });
   * }
   * // Throws: ConvexError('Not authorized for this entity')
   * // Wrapper catches and returns: Response 403
   * ```
   */
  verifyEntityAccess?: (
    ctx: GenericActionCtx<DataModel>,
    userId: TUserId,
    entityId: TEntityId
  ) => Promise<void>;

  /**
   * Centralized CORS configuration
   *
   * **Convex-Native Pattern**: Configure once at factory creation, not per-call.
   * Wrapper automatically adds CORS headers to all responses.
   *
   * **Precedence**: clientOrigin → siteUrl → fallbackOrigin
   *
   * @example
   * ```typescript
   * cors: {
   *   clientOrigin: process.env.CLIENT_ORIGIN,
   *   siteUrl: process.env.SITE_URL,
   *   fallbackOrigin: 'http://localhost:3000',
   * }
   * ```
   */
  cors: {
    /**
     * Primary origin for CORS (e.g., 'https://app.example.com')
     * Typically from process.env.CLIENT_ORIGIN
     */
    clientOrigin?: string | null;

    /**
     * Fallback site URL (e.g., 'https://www.example.com')
     * Typically from process.env.SITE_URL
     */
    siteUrl?: string | null;

    /**
     * Final fallback origin (e.g., 'http://localhost:3000')
     * Used in development or when env vars not set
     */
    fallbackOrigin: string;
  };

  /**
   * Logging functions
   *
   * **Convex-Native Pattern**: Fixed to Record<string, unknown> to avoid generic explosion.
   * Package logs structured data that consumers can transform if needed for their logging system.
   * Keeping log type generic was unnecessary complexity (4th type parameter).
   */
  log: {
    info: (
      ctx: GenericActionCtx<DataModel>,
      data: Record<string, unknown>
    ) => void;
    error: (
      ctx: GenericActionCtx<DataModel>,
      data: Record<string, unknown>
    ) => void;
  };

  /**
   * Optional error constructor for authentication/authorization errors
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

  /**
   * Optional workflow context detection
   * If provided, workflow contexts will use workflowUserMarker instead of real auth
   */
  isWorkflowContext?: (ctx: GenericActionCtx<DataModel>) => boolean;

  /**
   * Special marker for workflow contexts that don't need a user
   *
   * **CRITICAL**: Use branded WorkflowUserId type to distinguish from regular user IDs.
   * This prevents accidental conflation of workflow markers with actual user identifiers.
   */
  workflowUserMarker?: WorkflowUserId;
}

// ===== Factory Function =====

/**
 * Create HTTP authentication-aware wrappers with dependency injection
 *
 * **Convex-Native Pattern**: This function uses optional generic parameters with defaults
 * for variable consumer types (TUserId, TMembership), enabling zero-cast integration when
 * types are specified while maintaining backward compatibility via defaults.
 *
 * Direct HTTP action wrapper pattern that injects authentication context into handlers
 * without custom function indirection, with types flowing automatically from factory
 * configuration.
 *
 * **Key Innovation**: Centralized CORS + Authentication + Authorization infrastructure.
 * Configure once, use everywhere. Handlers focus on business logic only.
 *
 * @template DataModel - Convex GenericDataModel type from generated server
 * @template TUserId - User ID type (default: string for backward compatibility)
 * @template TMembership - Membership type (default: unknown for flexibility)
 *
 * @param config - HTTP authentication configuration with type-safe dependencies
 * @param httpAction - The actual Convex httpAction builder
 * @returns Pre-configured HTTP authentication wrappers with typed contexts
 *
 * @example Zero-Cast Integration (Recommended)
 * ```typescript
 * import type { UserId, Membership, CompanyId } from './types';
 *
 * const httpAuthWrappers = createHttpAuthWrappers<DataModel, UserId, Membership, CompanyId>(
 *   {
 *     getUserIdFromIdentity: (subject) => asUserId(subject),
 *     getUserMemberships: async (ctx, userId) => {
 *       return await ctx.runQuery(internal.auth.getMemberships, { userId });
 *     },
 *     verifyEntityAccess: async (ctx, userId, entityId) => {
 *       return await ctx.runQuery(internal.auth.checkEntityAccess, { userId, entityId });
 *     },
 *     cors: {
 *       clientOrigin: process.env.CLIENT_ORIGIN,
 *       fallbackOrigin: 'http://localhost:3000',
 *     },
 *     log: { info: console.log, error: console.error },
 *   },
 *   httpAction
 * );
 *
 * export const streamAiMessage = httpAuthWrappers.httpAuthenticatedAction({
 *   handler: async (ctx, request) => {
 *     // ✅ ctx.userId is UserId (zero casts!)
 *     // ✅ ctx.memberships is Membership[] (zero casts!)
 *     const body = await request.json();
 *     // ... business logic only
 *     return new Response(JSON.stringify({ success: true }));
 *   }
 * });
 * ```
 *
 * @example Backward Compatible
 * ```typescript
 * const httpAuthWrappers = createHttpAuthWrappers(config, httpAction);
 * // ✅ Works unchanged - defaults to string and unknown[]
 * ```
 */
export function createHttpAuthWrappers<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
  TEntityId extends string = string,
>(
  config: HttpAuthConfig<DataModel, TUserId, TMembership, TEntityId>,
  httpAction: HttpActionBuilder
): {
  httpAuthenticatedAction: (options: {
    handler: (
      ctx: HttpAuthenticatedContext<DataModel, TUserId, TMembership, TEntityId>,
      request: Request
    ) => Response | Promise<Response>;
  }) => ReturnType<typeof httpAction>;
  httpOptionalAuthAction: (options: {
    handler: (
      ctx: HttpOptionalAuthContext<DataModel, TUserId, TMembership>,
      request: Request
    ) => Response | Promise<Response>;
  }) => ReturnType<typeof httpAction>;
  httpAdminAction?: (options: {
    handler: (
      ctx: HttpAdminContext<DataModel, TUserId, TMembership, TEntityId>,
      request: Request
    ) => Response | Promise<Response>;
  }) => ReturnType<typeof httpAction>;
} {
  /**
   * Helper function to add CORS headers to responses
   * Uses centralized CORS configuration from factory
   */
  const addCorsHeaders = (response: Response): Response => {
    const origin =
      config.cors.clientOrigin ||
      config.cors.siteUrl ||
      config.cors.fallbackOrigin;

    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Vary', 'Origin');

    return response;
  };

  /**
   * Create entity access verifier helper if configured
   * Converts exceptions to 403 Response objects
   */
  const createVerifyEntityAccess = (
    ctx: GenericActionCtx<DataModel>,
    userId: TUserId
  ): ((entityId: TEntityId) => Promise<void>) | undefined => {
    if (!config.verifyEntityAccess) {
      return undefined;
    }

    // Store in local variable to avoid non-null assertion in closure
    const verifyAccess = config.verifyEntityAccess;

    return async (entityId: TEntityId): Promise<void> => {
      try {
        await verifyAccess(ctx, userId, entityId);
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : 'Unknown authorization error';
        throw new EntityAccessDeniedError<TEntityId>(
          `Not authorized for this entity: ${errorMessage}`,
          entityId,
          userId as string
        );
      }
    };
  };

  // ===== AUTHENTICATED HTTP ACTION =====

  /**
   * Create authenticated HTTP action wrapper
   *
   * **Authentication Flow:**
   * 1. Check ctx.auth.getUserIdentity() - return 401 if null
   * 2. Extract userId via config.getUserIdFromIdentity()
   * 3. Get memberships via ctx.runQuery(config.getUserMemberships)
   * 4. Create authenticated context with optional verifyCompanyAccess helper
   * 5. Call handler with authenticated context
   * 6. Add CORS headers to response
   *
   * **Workflow Support:**
   * If isWorkflowContext configured and returns true, uses workflowUserMarker
   * instead of real authentication. Allows workflows to call HTTP endpoints.
   *
   * @example
   * ```typescript
   * export const streamAiMessage = httpAuthenticatedAction({
   *   handler: async (ctx, request) => {
   *     // ctx.userId is UserId (authenticated, typed)
   *     // ctx.memberships is Membership[]
   *     // ctx.verifyEntityAccess(entityId) - optional auth check
   *
   *     const body = await request.json();
   *     // ... business logic
   *     return new Response(JSON.stringify({ success: true }));
   *   }
   * });
   * ```
   */
  const httpAuthenticatedAction = (options: {
    handler: (
      ctx: HttpAuthenticatedContext<DataModel, TUserId, TMembership, TEntityId>,
      request: Request
    ) => Response | Promise<Response>;
  }): ReturnType<typeof httpAction> => {
    return httpAction(
      async (ctx: GenericActionCtx<DataModel>, request: Request) => {
        const componentName = 'httpAuthenticatedAction';

        try {
          // Handle workflow contexts if configured
          if (config.isWorkflowContext && config.isWorkflowContext(ctx)) {
            if (!config.workflowUserMarker) {
              config.log.error(ctx, {
                component: componentName,
                event: 'WorkflowContext_Missing_Marker',
                message:
                  'Workflow context detected but workflowUserMarker not configured',
              });
              return addCorsHeaders(
                new Response('Server configuration error', { status: 500 })
              );
            }

            config.log.info(ctx, {
              component: componentName,
              event: 'WorkflowContext_Detected',
              message: 'Workflow context detected, using workflow user marker',
            });

            // @architectural-directive: workflow-user-marker-conversion
            // WorkflowUserId (branded workflow marker) → TUserId (consumer's user type)
            // Intentional type conversion for workflow contexts where a marker (not a real user)
            // represents the workflow system in authentication contexts.
            const authCtx: HttpAuthenticatedContext<
              DataModel,
              TUserId,
              TMembership,
              TEntityId
            > = {
              ...ctx,
              userId: config.workflowUserMarker as unknown as TUserId,
              memberships: [],
              request,
              verifyEntityAccess: undefined, // Workflows bypass authorization
            };

            const response = await options.handler(authCtx, request);
            return addCorsHeaders(response);
          }

          // Standard authentication flow
          const identity = await ctx.auth.getUserIdentity();
          if (!identity) {
            config.log.error(ctx, {
              component: componentName,
              event: 'Authentication_Required',
              message: 'User is not authenticated',
            });

            return addCorsHeaders(
              new Response('Authentication required', { status: 401 })
            );
          }

          // Extract userId using consumer-provided function
          const userId = config.getUserIdFromIdentity(identity.subject);

          // Get memberships via consumer function (zero cast!)
          const memberships = await config.getUserMemberships(ctx, userId);

          config.log.info(ctx, {
            component: componentName,
            event: 'Authentication_Successful',
            userId,
            membershipCount: memberships.length,
          });

          // Create authenticated context with optional verifyEntityAccess
          const authCtx: HttpAuthenticatedContext<
            DataModel,
            TUserId,
            TMembership,
            TEntityId
          > = {
            ...ctx,
            userId,
            memberships,
            request,
            verifyEntityAccess: createVerifyEntityAccess(ctx, userId),
          };

          // Call handler with authenticated context
          const response = await options.handler(authCtx, request);

          // Add CORS headers to response
          return addCorsHeaders(response);
        } catch (error) {
          // Catch errors from handler or authorization checks
          config.log.error(ctx, {
            component: componentName,
            event: 'Handler_Error',
            error: error instanceof Error ? error.message : 'Unknown error',
          });

          // Return 403 for authorization failures, 500 for unexpected errors
          const status = error instanceof EntityAccessDeniedError ? 403 : 500;

          return addCorsHeaders(
            new Response(
              JSON.stringify({
                error:
                  error instanceof Error
                    ? error.message
                    : 'Internal server error',
              }),
              {
                status,
                headers: { 'Content-Type': 'application/json' },
              }
            )
          );
        }
      }
    );
  };

  // ===== OPTIONAL AUTH HTTP ACTION =====

  /**
   * Create optional authentication HTTP action wrapper
   *
   * **Authentication Flow:**
   * 1. Check ctx.auth.getUserIdentity() - DON'T fail if null
   * 2. If authenticated: Extract userId and get memberships
   * 3. If not authenticated: Set userId/memberships to null
   * 4. Create context with nullable auth fields
   * 5. Call handler with context
   * 6. Add CORS headers to response
   *
   * **Use Case:** Public endpoints that provide enhanced features for authenticated users
   *
   * @example
   * ```typescript
   * export const getPublicData = httpOptionalAuthAction({
   *   handler: async (ctx, request) => {
   *     if (ctx.userId) {
   *       // User is authenticated - provide personalized data
   *       const data = await getPersonalizedData(ctx.userId);
   *       return new Response(JSON.stringify(data));
   *     } else {
   *       // User is not authenticated - provide public data
   *       const data = await getPublicData();
   *       return new Response(JSON.stringify(data));
   *     }
   *   }
   * });
   * ```
   */
  const httpOptionalAuthAction = (options: {
    handler: (
      ctx: HttpOptionalAuthContext<DataModel, TUserId, TMembership>,
      request: Request
    ) => Response | Promise<Response>;
  }): ReturnType<typeof httpAction> => {
    return httpAction(
      async (ctx: GenericActionCtx<DataModel>, request: Request) => {
        const componentName = 'httpOptionalAuthAction';

        try {
          // Handle workflow contexts if configured
          if (config.isWorkflowContext && config.isWorkflowContext(ctx)) {
            if (!config.workflowUserMarker) {
              config.log.error(ctx, {
                component: componentName,
                event: 'WorkflowContext_Missing_Marker',
                message:
                  'Workflow context detected but workflowUserMarker not configured',
              });
              return addCorsHeaders(
                new Response('Server configuration error', { status: 500 })
              );
            }

            config.log.info(ctx, {
              component: componentName,
              event: 'WorkflowContext_Detected',
              message: 'Workflow context detected, using workflow user marker',
            });

            // @architectural-directive: workflow-user-marker-conversion
            // WorkflowUserId (branded workflow marker) → TUserId (consumer's user type)
            // Intentional type conversion for workflow contexts where a marker (not a real user)
            // represents the workflow system in authentication contexts.
            const authCtx: HttpOptionalAuthContext<
              DataModel,
              TUserId,
              TMembership
            > = {
              ...ctx,
              userId: config.workflowUserMarker as unknown as TUserId,
              memberships: [],
              request,
            };

            const response = await options.handler(authCtx, request);
            return addCorsHeaders(response);
          }

          // Optional authentication flow
          const identity = await ctx.auth.getUserIdentity();

          let userId: TUserId | null = null;
          let memberships: TMembership[] | null = null;

          if (identity) {
            // User is authenticated
            userId = config.getUserIdFromIdentity(identity.subject);
            // Get memberships via consumer function (zero cast!)
            memberships = await config.getUserMemberships(ctx, userId);

            config.log.info(ctx, {
              component: componentName,
              event: 'OptionalAuth_Authenticated',
              userId,
              membershipCount: memberships.length,
            });
          } else {
            // User is not authenticated (this is OK)
            config.log.info(ctx, {
              component: componentName,
              event: 'OptionalAuth_Unauthenticated',
              message: 'User is not authenticated, proceeding without auth',
            });
          }

          // Create optional auth context
          const authCtx: HttpOptionalAuthContext<
            DataModel,
            TUserId,
            TMembership
          > = {
            ...ctx,
            userId,
            memberships,
            request,
          };

          // Call handler with optional auth context
          const response = await options.handler(authCtx, request);

          // Add CORS headers to response
          return addCorsHeaders(response);
        } catch (error) {
          // Catch errors from handler
          config.log.error(ctx, {
            component: componentName,
            event: 'Handler_Error',
            error: error instanceof Error ? error.message : 'Unknown error',
          });

          return addCorsHeaders(
            new Response(
              JSON.stringify({
                error:
                  error instanceof Error
                    ? error.message
                    : 'Internal server error',
              }),
              {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
              }
            )
          );
        }
      }
    );
  };

  // Build the result object with all wrappers
  const result: {
    httpAuthenticatedAction: typeof httpAuthenticatedAction;
    httpOptionalAuthAction: typeof httpOptionalAuthAction;
    httpAdminAction?: (options: {
      handler: (
        ctx: HttpAdminContext<DataModel, TUserId, TMembership, TEntityId>,
        request: Request
      ) => Response | Promise<Response>;
    }) => ReturnType<typeof httpAction>;
  } = {
    httpAuthenticatedAction,
    httpOptionalAuthAction,
  };

  // ===== ADMIN HTTP ACTION (optional) =====

  if (config.isAdminRole) {
    const isAdminRole = config.isAdminRole;

    /**
     * Create admin HTTP action wrapper
     *
     * **Authentication + Authorization Flow:**
     * 1. Check ctx.auth.getUserIdentity() - return 401 if null
     * 2. Extract userId via config.getUserIdFromIdentity()
     * 3. Get memberships via ctx.runQuery(config.getUserMemberships)
     * 4. Check admin role via config.isAdminRole() - return 403 if not admin
     * 5. Create admin context with isAdmin: true
     * 6. Call handler with admin context
     * 7. Add CORS headers to response
     *
     * **Use Case:** Administrative endpoints requiring elevated privileges
     *
     * @example
     * ```typescript
     * export const deleteUser = httpAdminAction({
     *   handler: async (ctx, request) => {
     *     // ctx.isAdmin is true (guaranteed)
     *     // ctx.userId is UserId (authenticated admin)
     *     // ctx.memberships is Membership[]
     *
     *     const { userId } = await request.json();
     *     await deleteUserData(userId);
     *     return new Response(JSON.stringify({ success: true }));
     *   }
     * });
     * ```
     */
    const httpAdminAction = (options: {
      handler: (
        ctx: HttpAdminContext<DataModel, TUserId, TMembership, TEntityId>,
        request: Request
      ) => Response | Promise<Response>;
    }): ReturnType<typeof httpAction> => {
      return httpAction(
        async (ctx: GenericActionCtx<DataModel>, request: Request) => {
          const componentName = 'httpAdminAction';

          try {
            // Handle workflow contexts if configured - workflows granted admin access
            if (config.isWorkflowContext && config.isWorkflowContext(ctx)) {
              if (!config.workflowUserMarker) {
                config.log.error(ctx, {
                  component: componentName,
                  event: 'WorkflowContext_Missing_Marker',
                  message:
                    'Workflow context detected but workflowUserMarker not configured',
                });
                return addCorsHeaders(
                  new Response('Server configuration error', { status: 500 })
                );
              }

              config.log.info(ctx, {
                component: componentName,
                event: 'WorkflowContext_Admin_Access',
                message: 'Workflow context detected, granting admin access',
              });

              // @architectural-directive: workflow-user-marker-conversion
              // WorkflowUserId (branded workflow marker) → TUserId (consumer's user type)
              // Intentional type conversion for workflow contexts where a marker (not a real user)
              // represents the workflow system in authentication contexts.
              const authCtx: HttpAdminContext<
                DataModel,
                TUserId,
                TMembership,
                TEntityId
              > = {
                ...ctx,
                userId: config.workflowUserMarker as unknown as TUserId,
                memberships: [],
                isAdmin: true,
                request,
                verifyEntityAccess: undefined, // Workflows bypass authorization
              };

              const response = await options.handler(authCtx, request);
              return addCorsHeaders(response);
            }

            // Standard authentication flow
            const identity = await ctx.auth.getUserIdentity();
            if (!identity) {
              config.log.error(ctx, {
                component: componentName,
                event: 'Authentication_Required',
                message: 'User is not authenticated',
              });

              return addCorsHeaders(
                new Response('Authentication required', { status: 401 })
              );
            }

            // Extract userId
            const userId = config.getUserIdFromIdentity(identity.subject);

            // Get memberships via consumer function (zero cast!)
            const memberships = await config.getUserMemberships(ctx, userId);

            // Check admin role
            const hasAdminRole = memberships.some(isAdminRole);

            if (!hasAdminRole) {
              config.log.error(ctx, {
                component: componentName,
                event: 'AdminAccess_Denied',
                userId,
                membershipCount: memberships.length,
              });

              return addCorsHeaders(
                new Response('Admin access required', { status: 403 })
              );
            }

            config.log.info(ctx, {
              component: componentName,
              event: 'AdminAuth_Successful',
              userId,
              membershipCount: memberships.length,
            });

            // Create admin context
            const authCtx: HttpAdminContext<
              DataModel,
              TUserId,
              TMembership,
              TEntityId
            > = {
              ...ctx,
              userId,
              memberships,
              isAdmin: true,
              request,
              verifyEntityAccess: createVerifyEntityAccess(ctx, userId),
            };

            // Call handler with admin context
            const response = await options.handler(authCtx, request);

            // Add CORS headers to response
            return addCorsHeaders(response);
          } catch (error) {
            // Catch errors from handler or authorization checks
            config.log.error(ctx, {
              component: componentName,
              event: 'Handler_Error',
              error: error instanceof Error ? error.message : 'Unknown error',
            });

            // Return 403 for authorization failures, 500 for unexpected errors
            const status =
              error instanceof EntityAccessDeniedError ? 403 : 500;

            return addCorsHeaders(
              new Response(
                JSON.stringify({
                  error:
                    error instanceof Error
                      ? error.message
                      : 'Internal server error',
                }),
                {
                  status,
                  headers: { 'Content-Type': 'application/json' },
                }
              )
            );
          }
        }
      );
    };

    result.httpAdminAction = httpAdminAction;
  }

  return result;
}
