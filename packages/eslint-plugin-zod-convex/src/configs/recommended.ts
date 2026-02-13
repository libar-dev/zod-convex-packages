/**
 * Recommended ESLint configuration for zod-convex projects
 *
 * Usage:
 * ```javascript
 * import zodConvex from '@libar-dev/eslint-plugin-zod-convex';
 *
 * export default [
 *   {
 *     plugins: { 'zod-convex': zodConvex },
 *     rules: {
 *       ...zodConvex.configs.recommended.rules,
 *     },
 *   },
 * ];
 * ```
 */

export default {
  rules: {
    'zod-convex/require-schema-type-aliases': 'error',
    'zod-convex/no-runtime-zod-in-convex': 'error',
    'zod-convex/require-api-validation': 'error',
    'zod-convex/no-layer-3-validation': 'warn', // Use 'warn' - optimization, not breaking
  },
} as const;
