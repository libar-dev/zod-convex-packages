/**
 * @libar-dev/zod-convex-tables - Table and Schema Utilities
 *
 * @architectural-directive: schema-composition-utility
 * Helper utilities for working with Convex table definitions and
 * schema manipulation using Zod v4.
 *
 * @packageDocumentation
 *
 * @example Table Definition
 * ```typescript
 * import { zodTable } from '@libar-dev/zod-convex-tables';
 * import { z } from 'zod';
 *
 * export const Users = zodTable('users', {
 *   name: z.string(),
 *   email: z.string().email(),
 * });
 *
 * // Use in schema.ts:
 * export default defineSchema({
 *   users: Users.table,
 * });
 *
 * // Type-safe document:
 * type User = z.infer<typeof Users.zDoc>;
 * ```
 *
 * @example Schema Picking
 * ```typescript
 * import { safePick, safeOmit } from '@libar-dev/zod-convex-tables';
 * import { z } from 'zod';
 *
 * const UserSchema = z.object({
 *   name: z.string(),
 *   email: z.string(),
 *   password: z.string(),
 * });
 *
 * // Pick specific fields
 * const PublicUserSchema = safePick(UserSchema, ['name', 'email']);
 *
 * // Omit sensitive fields
 * const SafeUserSchema = safeOmit(UserSchema, ['password']);
 * ```
 *
 * MIT License - See LICENSE file for details
 */

// ═══════════════════════════════════════════════════════════════════════════════
// TABLE DEFINITION HELPERS
// Create Convex tables from Zod schemas with automatic document types
// ═══════════════════════════════════════════════════════════════════════════════
export { zodTable, zodDoc, zodDocOrNull } from './tables';

// ═══════════════════════════════════════════════════════════════════════════════
// SCHEMA PICKING UTILITIES
// Type-safe schema manipulation that avoids TS2589 depth errors
// ═══════════════════════════════════════════════════════════════════════════════
export { pickShape, safePick, safeOmit } from './pick';
