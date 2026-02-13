// eslint.config.mjs for @libar-dev/zod-convex-builders
//
// Uses ESLint flat config cascading: base rules apply to all files,
// then tier-specific overrides only change what differs.
//
// TIER 1: Public API - Strict (no any)
// TIER 2: Infrastructure - Moderate (warn on any) [DEFAULT]
// TIER 3: Internal/Type Utils - Permissive (any allowed)

import tsParser from '@typescript-eslint/parser';
import typescriptEslintPlugin from '@typescript-eslint/eslint-plugin';
import directivesPlugin from '@libar-dev/eslint-plugin-directives';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Shared configuration
const baseLanguageOptions = {
  parser: tsParser,
  parserOptions: {
    ecmaFeatures: { jsx: false },
    project: './tsconfig.json',
    tsconfigRootDir: __dirname,
  },
};

const basePlugins = {
  '@typescript-eslint': typescriptEslintPlugin,
  'directives': directivesPlugin,
};

export default [
  // Global ignores
  {
    ignores: [
      'node_modules/',
      'dist/',
      '*.d.ts',
      '__tests__/',
    ],
  },

  {
    // Directive-suppression processor: enables @architectural-directive comments
    // to suppress third-party ESLint rules (e.g., @typescript-eslint/no-unsafe-return)
    // without requiring eslint-disable comments.
    files: ['src/**/*.ts'],
    processor: directivesPlugin.processors['directive-suppression'],
  },

  // BASE CONFIG (TIER 2): Applies to all src files as default
  // Moderate safety for internal transformations
  {
    files: ['src/**/*.ts'],
    languageOptions: baseLanguageOptions,
    plugins: basePlugins,
    rules: {
      // Directives plugin (TIER 2 - Infrastructure default)
      'directives/no-explicit-any': 'warn',
      'directives/no-eslint-disable': 'error',

      // TypeScript type safety
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': 'error',

      // Allow internal type manipulation
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
    },
  },

  // TIER 1 OVERRIDE: Public API - Stricter rules
  // No `any` types allowed in public exports
  {
    files: [
      'src/index.ts',
      'src/wrappers.ts',
      'src/custom.ts',
      'src/authWrappers.ts',
    ],
    rules: {
      'directives/no-explicit-any': 'error',
    },
  },

  // TIER 3 OVERRIDE: Internal Implementation - Permissive
  // Type-level any allowed for generic constraints and type utilities
  {
    files: [
      'src/internalCustom.ts',
      'src/testUtils.ts',
      'src/types/customBuilderTypes.ts',
    ],
    rules: {
      'directives/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
    },
  },

  // Test files - Relaxed rules
  {
    files: ['**/*.test.ts', '__tests__/**/*.ts'],
    languageOptions: baseLanguageOptions,
    plugins: basePlugins,
    rules: {
      'directives/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
    },
  },
];
