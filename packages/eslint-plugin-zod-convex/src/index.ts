/**
 * @libar-dev/eslint-plugin-zod-convex
 *
 * ESLint plugin for zod-convex hybrid validation pattern enforcement.
 *
 * Ensures correct usage of:
 * - Type alias exports from schema files
 * - Type-only imports in consumer files
 * - Proper hybrid validation pattern (generated validators + Zod types)
 *
 * @packageDocumentation
 * @module @libar-dev/eslint-plugin-zod-convex
 */

import recommendedConfig from './configs/recommended.js';
import noLayer3Validation from './rules/no-layer-3-validation.js';
import noRuntimeZodInConvex from './rules/no-runtime-zod-in-convex.js';
import requireApiValidation from './rules/require-api-validation.js';
import requireSchemaTypeAliases from './rules/require-schema-type-aliases.js';

/**
 * Collection of ESLint rules for zod-convex patterns
 *
 * @example
 * ```javascript
 * import zodConvex from '@libar-dev/eslint-plugin-zod-convex';
 *
 * export default [{
 *   plugins: { 'zod-convex': zodConvex },
 *   rules: {
 *     'zod-convex/require-schema-type-aliases': 'error',
 *   },
 * }];
 * ```
 */
export const rules = {
  'require-schema-type-aliases': requireSchemaTypeAliases,
  'no-runtime-zod-in-convex': noRuntimeZodInConvex,
  'require-api-validation': requireApiValidation,
  'no-layer-3-validation': noLayer3Validation,
};

/**
 * Pre-configured ESLint configurations for common use cases
 *
 * @example
 * ```javascript
 * import zodConvex from '@libar-dev/eslint-plugin-zod-convex';
 *
 * export default [{
 *   plugins: { 'zod-convex': zodConvex },
 *   rules: {
 *     ...zodConvex.configs.recommended.rules,
 *   },
 * }];
 * ```
 */
export const configs = {
  recommended: recommendedConfig,
};

/**
 * Default ESLint plugin export
 *
 * Contains both rules and configs for use in ESLint flat config (v9+)
 *
 * @see {@link https://eslint.org/docs/latest/use/configure/configuration-files}
 */
export default {
  rules,
  configs,
};
