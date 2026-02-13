/**
 * @libar-dev/zod-convex-builders - Vendored Custom Function Types
 *
 * Minimal vendored types from convex-helpers/server/customFunctions.ts
 * to achieve complete package independence and eliminate peer dependency conflicts.
 *
 * Original source: https://github.com/get-convex/convex-helpers
 * License: Apache 2.0 (compatible with our MIT license)
 * Copyright (c) Convex, Inc.
 *
 * Vendored to eliminate:
 * - Conflicting Zod v3 peer dependency (we use Zod v4)
 * - Unnecessary peer dependencies (Hono, React, TypeScript, etc.)
 * - External dependency for extractable @libar-dev package
 *
 * @copyright 2025 Libar AI (for modifications and integration)
 * @license MIT
 */

import type { PropertyValidators, ObjectType } from 'convex/values';

/**
 * Customization type for custom function builders.
 *
 * Enables context injection and argument transformation for Convex functions.
 * Used by zCustomQuery, zCustomMutation, zCustomAction for authentication,
 * multi-tenancy, and other cross-cutting concerns.
 *
 * @template Ctx - Original Convex context type (QueryCtx, MutationCtx, ActionCtx)
 * @template CustomArgsValidator - Convex PropertyValidators for custom args
 * @template CustomCtx - Extended context with injected properties (userId, companyId, etc.)
 * @template CustomMadeArgs - Transformed args passed to handler
 * @template ExtraArgs - Additional args from outer scope (optional)
 *
 * @architectural-directive: library-generic-constraint
 * Reason: Type-level any in Record<string, any> for flexible context types in custom function patterns
 * Impact: Compile-time generic constraints only, runtime values are validated via Convex PropertyValidators
 */
export type Customization<
  // @architectural-directive: library-generic-constraint
  Ctx extends Record<string, any>,
  CustomArgsValidator extends PropertyValidators,
  // @architectural-directive: library-generic-constraint
  CustomCtx extends Record<string, any>,
  // @architectural-directive: library-generic-constraint
  CustomMadeArgs extends Record<string, any>,
  // @architectural-directive: library-generic-constraint
  ExtraArgs extends Record<string, any> = Record<string, any>,
> = {
  /** Convex validators for custom arguments (e.g., auth headers, tenant ID) */
  args: CustomArgsValidator;

  /**
   * Input transformation function - executes before handler.
   *
   * Common patterns:
   * - Extract userId from authentication context
   * - Load user's company/organization memberships
   * - Inject feature flags or tenant configuration
   * - Transform/validate custom arguments
   *
   * @param ctx - Original Convex context
   * @param args - Validated custom args (from CustomArgsValidator)
   * @param extra - Additional args from outer scope
   * @returns Extended context and transformed args, plus optional onSuccess callback
   */
  input: (
    ctx: Ctx,
    args: ObjectType<CustomArgsValidator>,
    extra: ExtraArgs
  ) =>
    | Promise<{
        ctx: CustomCtx;
        args: CustomMadeArgs;
        onSuccess?: (obj: {
          ctx: Ctx;
          args: Record<string, unknown>;
          result: unknown;
        }) => void | Promise<void>;
      }>
    | {
        ctx: CustomCtx;
        args: CustomMadeArgs;
        onSuccess?: (obj: {
          ctx: Ctx;
          args: Record<string, unknown>;
          result: unknown;
        }) => void | Promise<void>;
      };
};

/**
 * No-operation customization - passthrough with no context injection.
 *
 * Use when you want Zod validation without custom context:
 * ```typescript
 * export const zq = zCustomQuery(query, NoOp);
 * export const zm = zCustomMutation(mutation, NoOp);
 * ```
 *
 * Equivalent to using zQuery/zMutation/zAction directly, but enables
 * consistent builder patterns across your codebase.
 */
export const NoOp = {
  args: {},
  input(): { args: Record<string, never>; ctx: Record<string, never> } {
    return { args: {}, ctx: {} };
  },
};
