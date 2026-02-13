/**
 * @libar-dev/zod-convex-ids - Lightweight ID Validation for Convex
 *
 * Provides type-safe ID validation for Convex tables using Zod v4.
 * This is the foundational package for all @libar-dev/zod-convex-* packages.
 *
 * @packageDocumentation
 *
 * @example Basic ID Validation
 * ```typescript
 * import { zid } from '@libar-dev/zod-convex-ids';
 * import { z } from 'zod';
 *
 * const UserSchema = z.object({
 *   name: z.string(),
 *   organizationId: zid('organizations'),
 * });
 * ```
 *
 * @example ID Validator Factory
 * ```typescript
 * import { createIdValidators } from '@libar-dev/zod-convex-ids';
 *
 * const ids = createIdValidators({
 *   user: 'users',
 *   company: 'companies',
 * } as const);
 *
 * const schema = z.object({
 *   userId: ids.userId(),
 *   companyId: ids.companyId(),
 * });
 * ```
 */

// ═══════════════════════════════════════════════════════════════════════════════
// CORE ID VALIDATION
// Type-safe ID validators for Convex tables
// ═══════════════════════════════════════════════════════════════════════════════
export { zid, registryHelpers } from './ids.js';
export type { Zid, ZidMetadata } from './ids.js';

// ═══════════════════════════════════════════════════════════════════════════════
// ID VALIDATOR FACTORY
// Create typed ID validators from table mappings
// ═══════════════════════════════════════════════════════════════════════════════
export { createIdValidators, type IdValidators } from './idValidators.js';
