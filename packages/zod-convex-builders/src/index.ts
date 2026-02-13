/**
 * @libar-dev/zod-convex-builders - Authentication-Aware Function Builders
 *
 * Factory patterns for creating authentication-aware custom function builders
 * with workflow detection and context extension. Provides type-safe Zod validation
 * for Convex functions with built-in authentication patterns.
 *
 * @packageDocumentation
 *
 * @example Creating Authentication Wrappers
 * ```typescript
 * import { createAuthWrappers } from '@libar-dev/zod-convex-builders';
 * import { query, mutation, action } from './_generated/server';
 *
 * const authWrappers = createAuthWrappers<DataModel, UserId, Membership>(
 *   {
 *     isWorkflowContext: (ctx) => false,
 *     getAuthenticatedUserId: async (ctx) => asUserId(identity.subject),
 *     getAuthenticatedUserIdOrNull: async (ctx) => null,
 *     getUserMemberships: async (ctx, userId) => getMemberships(ctx, userId),
 *     workflowUserMarker: asWorkflowUserId('WORKFLOW_USER'),
 *     log: { info: console.log, error: console.error },
 *   },
 *   { query, mutation, action }
 * );
 *
 * export const zAuthenticatedQuery = authWrappers.zAuthenticatedQuery;
 * export const zAuthenticatedMutation = authWrappers.zAuthenticatedMutation;
 * ```
 *
 * @example Direct Function Wrappers
 * ```typescript
 * import { zQuery } from '@libar-dev/zod-convex-builders';
 * import { getUserFields } from './generatedValidators/getUser';
 *
 * export const getUser = zQuery({
 *   args: getUserFields,
 *   handler: async (ctx, args) => {
 *     return await ctx.db.get(args.userId);
 *   },
 * });
 * ```
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

// Custom function integration (Zod-enhanced with vendored types)
export { zCustomQuery, zCustomMutation, zCustomAction } from './custom';
export type { CustomBuilder } from './custom';

// Vendored custom function utilities (no-op customization for passthrough)
export { NoOp } from './customFunctions';
export type { Customization } from './customFunctions';

// Internal custom function integration (Zod-enhanced for internal functions)
export {
  zInternalCustomQuery,
  zInternalCustomMutation,
  zInternalCustomAction,
} from './internalCustom';
export type { InternalCustomBuilder } from './internalCustom';

// Direct function wrappers (simpler API for basic use cases)
export {
  zQuery,
  zInternalQuery,
  zMutation,
  zInternalMutation,
  zAction,
  zInternalAction,
} from './wrappers';

// Utility functions for validator detection (advanced use cases)
export { isConvexValidator } from './utils';

// Branded types for domain modeling (type safety)
export {
  type UserId,
  type WorkflowUserId,
  type MembershipId,
  type AnyUserId,
  type Unbrand,
  asUserId,
  asWorkflowUserId,
  asMembershipId,
  isWorkflowUserId,
  DEFAULT_WORKFLOW_MARKERS,
} from './types/branded';

// Authentication wrappers factory
export { createAuthWrappers, type AuthConfig } from './authWrappers';

// Re-export context types from authWrappers
export type {
  AuthenticatedQueryContext,
  AuthenticatedMutationContext,
  AuthenticatedActionContext,
  OptionalAuthQueryContext,
  OptionalAuthMutationContext,
  AdminQueryContext,
  AdminMutationContext,
} from './authWrappers';

// HTTP authentication wrappers factory (RECOMMENDED - HTTP action pattern)
export {
  createHttpAuthWrappers,
  EntityAccessDeniedError,
  type HttpAuthConfig,
} from './httpAuthWrappers';

// Re-export HTTP context types explicitly
export type {
  HttpAuthenticatedContext,
  HttpOptionalAuthContext,
  HttpAdminContext,
} from './httpAuthWrappers';

// Internal authentication module for workflow-aware builders (legacy)
export {
  createInternalAuthBuilders,
  type InternalQueryContext,
  type InternalMutationContext,
  type InternalActionContext,
  type WorkflowDetectionConfig,
  type BuilderConfig,
} from './internalAuth';

// Generic internal authentication module (flexible context extension)
export {
  createGenericInternalBuilders,
  type GenericContextConfig,
  type GenericBuilderConfig,
  type ExtendedQueryContext,
  type ExtendedMutationContext,
  type ExtendedActionContext,
} from './internalAuthGeneric';

// Note: Test utilities are available from '@libar-dev/zod-convex-builders/testUtils'
// Import: unwrapForTest, unwrapAsyncForTest, isNonNull, extractPage, isDiscriminatedAs
