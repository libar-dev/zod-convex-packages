/**
 * Example schemas for build-time validator generation
 *
 * These schemas demonstrate the Generated Validators Pattern used by
 * @libar-dev/zod-convex-builders. Schemas defined here are:
 * 1. Converted to Convex validators at build time
 * 2. Imported as type-only in consuming code
 * 3. Never bundled in runtime (zero Zod in bundle)
 *
 * @example Usage Pattern
 * ```typescript
 * // In consuming code:
 * import type { ExampleArgs } from './schemas/example';
 * import { exampleArgsFields } from './generatedValidators/example';
 *
 * export const myQuery = zQuery(query, exampleArgsFields,
 *   async (ctx, args: ExampleArgs) => { ... }
 * );
 * ```
 */

import { z } from 'zod';

/**
 * Example arguments schema for testing build-time generation
 */
export const ExampleArgsSchema = z
  .object({
    userId: z.string(),
    message: z.string().min(1),
    timestamp: z.number().optional(),
  })
  .strict();

export type ExampleArgs = z.infer<typeof ExampleArgsSchema>;

/**
 * Example return schema for testing build-time generation
 */
export const ExampleReturnSchema = z
  .object({
    success: z.boolean(),
    data: z.string().optional(),
  })
  .strict();

export type ExampleReturn = z.infer<typeof ExampleReturnSchema>;
