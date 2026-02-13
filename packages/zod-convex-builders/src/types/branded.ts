/**
 * @libar-dev/zod-convex-builders - Branded Types
 *
 * Branded type definitions for domain concepts in the builder system.
 * Aligns with @libar-dev/core branding patterns to provide compile-time
 * type safety and domain modeling for authentication and workflow contexts.
 *
 * @architectural-directive: type-generic-constraint
 * FILE-LEVEL CONTEXT: This file defines branded types for domain modeling.
 * Branded types use TypeScript's structural typing with intersection types
 * to create nominal type semantics.
 *
 * WHY BRANDED TYPES:
 * 1. Prevents accidental mixing of workflow markers and user IDs
 * 2. Enables compile-time distinction between semantically different strings
 * 3. Aligns with @libar-dev/core patterns for consistency across packages
 * 4. Provides type-safe conversion functions for runtime values
 *
 * CRITICAL: These are compile-time constructs - zero runtime overhead.
 * The `__brand` property exists only in TypeScript's type system.
 *
 * @copyright 2025 Libar AI
 * @license MIT
 */

/**
 * Branded type for user identifiers
 *
 * Distinguishes user IDs from other string-like identifiers in the type system.
 * Generic parameter allows for different underlying types (string, number, etc.)
 *
 * @template T - The underlying type (typically string)
 *
 * @example
 * ```typescript
 * const userId = asUserId('user_123');  // UserId<string>
 * const numericId = asUserId(12345);    // UserId<number>
 * ```
 */
export type UserId<T = string> = T & { readonly __brand: 'UserId' };

/**
 * Branded type for workflow user markers
 *
 * Special marker used to identify workflow-initiated function calls.
 * Distinct from regular user IDs to prevent accidental conflation.
 *
 * Common workflow markers:
 * - 'WORKFLOW_USER'
 * - 'SYSTEM'
 * - 'BACKGROUND_JOB'
 *
 * @example
 * ```typescript
 * const marker = asWorkflowUserId('WORKFLOW_USER');
 * // Type: WorkflowUserId (distinct from UserId)
 * ```
 */
export type WorkflowUserId = string & { readonly __brand: 'WorkflowUserId' };

/**
 * Branded type for membership identifiers
 *
 * Represents organization/company memberships in multi-tenant systems.
 * Useful for distinguishing membership IDs from user IDs or other identifiers.
 *
 * @example
 * ```typescript
 * const membershipId = asMembershipId('org_admin_456');
 * ```
 */
export type MembershipId = string & { readonly __brand: 'MembershipId' };

/**
 * Convert a value to branded UserId type
 *
 * Type-safe helper for creating UserId values from runtime data.
 * Use when loading user IDs from authentication, database, or API responses.
 *
 * @template T - The underlying type
 * @param id - The raw ID value
 * @returns The same value with UserId branding
 *
 * @example
 * ```typescript
 * // From authentication
 * const userId = asUserId(identity.subject);
 *
 * // From database
 * const userId = asUserId(userDoc._id);
 * ```
 */
export function asUserId<T>(id: T): UserId<T> {
  return id as UserId<T>;
}

/**
 * Convert a string to branded WorkflowUserId type
 *
 * Type-safe helper for creating workflow user markers.
 * Should only be used with predefined workflow marker constants.
 *
 * @param marker - The workflow marker string (e.g., 'WORKFLOW_USER')
 * @returns The same string with WorkflowUserId branding
 *
 * @example
 * ```typescript
 * // In auth config
 * const config = {
 *   workflowUserMarker: asWorkflowUserId('WORKFLOW_USER'),
 *   // ...
 * } as const satisfies AuthConfig<...>;
 * ```
 */
export function asWorkflowUserId(marker: string): WorkflowUserId {
  return marker as WorkflowUserId;
}

/**
 * Convert a string to branded MembershipId type
 *
 * Type-safe helper for creating membership IDs from runtime data.
 *
 * @param id - The membership ID string
 * @returns The same string with MembershipId branding
 *
 * @example
 * ```typescript
 * const membershipId = asMembershipId(membershipDoc._id);
 * ```
 */
export function asMembershipId(id: string): MembershipId {
  return id as MembershipId;
}

/**
 * Default workflow markers used by isWorkflowUserId when no custom markers are provided
 */
export const DEFAULT_WORKFLOW_MARKERS = [
  'WORKFLOW_USER',
  'SYSTEM',
  'BACKGROUND_JOB',
] as const;

/**
 * Type guard to check if a user ID is a workflow marker
 *
 * Runtime check to distinguish between regular user IDs and workflow markers.
 * Useful for conditional logic based on call context.
 *
 * @param userId - The user ID to check (can be UserId or WorkflowUserId)
 * @param customMarkers - Optional custom markers to use instead of defaults
 * @returns true if the ID matches known workflow marker patterns
 *
 * @example Using default markers
 * ```typescript
 * if (isWorkflowUserId(ctx.userId)) {
 *   // Handle workflow context
 *   console.log('Called from workflow');
 * } else {
 *   // Handle user context
 *   console.log('Called by user:', ctx.userId);
 * }
 * ```
 *
 * @example Using custom markers
 * ```typescript
 * const MY_WORKFLOW_MARKERS = ['CRON_JOB', 'SCHEDULER', 'WEBHOOK'] as const;
 *
 * if (isWorkflowUserId(ctx.userId, MY_WORKFLOW_MARKERS)) {
 *   console.log('Called from custom workflow');
 * }
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic UserId<any> accepts any underlying type (string, number, etc.)
// Impact: Type guard function works with all UserId variants, no runtime cost
export function isWorkflowUserId(
  userId: UserId<any> | WorkflowUserId,
  customMarkers?: readonly string[]
): userId is WorkflowUserId {
  const markers = customMarkers ?? DEFAULT_WORKFLOW_MARKERS;
  return typeof userId === 'string' && markers.includes(userId);
}

/**
 * Type union for all user ID variants
 *
 * Useful when a function can accept either regular user IDs or workflow markers.
 *
 * @example
 * ```typescript
 * function logUser(userId: AnyUserId): void {
 *   if (isWorkflowUserId(userId)) {
 *     console.log('Workflow:', userId);
 *   } else {
 *     console.log('User:', userId);
 *   }
 * }
 * ```
 */
// @architectural-directive: library-generic-constraint
// Reason: Generic UserId<any> creates union type accepting all UserId variants
// Impact: Type-level only, enables flexible function signatures for user ID parameters
export type AnyUserId = UserId<any> | WorkflowUserId;

/**
 * Remove branding from a branded type
 *
 * Extract the underlying value type from a branded type.
 * Useful for type-level transformations and conditional types.
 *
 * @template T - The branded type
 *
 * @example
 * ```typescript
 * type RawUserId = Unbrand<UserId<string>>;  // string
 * type RawWorkflowId = Unbrand<WorkflowUserId>;  // string
 * ```
 */
export type Unbrand<T> =
  T extends UserId<infer U>
    ? U
    : T extends WorkflowUserId
      ? string
      : T extends MembershipId
        ? string
        : T;
