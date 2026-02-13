// eslint.config.mjs for @libar-dev/zod-convex-core
import tsParser from '@typescript-eslint/parser';
import typescriptEslintPlugin from '@typescript-eslint/eslint-plugin';
import directivesPlugin from '@libar-dev/eslint-plugin-directives';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default [
  {
    // Ignore build artifacts and test files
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
  {
    // TIER 2: Infrastructure Package - Default Configuration
    // Moderate safety for internal transformations
    files: ['src/**/*.ts'],
    ignores: [
      'src/index.ts',           // Public API handled separately (Tier 1)
      'src/converters/**/*.ts', // Low-level converters (Tier 3)
      'src/utils/**/*.ts',      // Low-level utilities (Tier 3)
      'src/utils.ts',           // Public utilities (Tier 3)
      'src/typeInference.ts',   // Type inference utilities (Tier 3)
    ],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: false },
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
    },
    plugins: {
      '@typescript-eslint': typescriptEslintPlugin,
      'directives': directivesPlugin,
    },
    rules: {
      // Directives plugin (TIER 2 - Infrastructure default)
      'directives/no-explicit-any': 'warn',
      'directives/no-eslint-disable': 'error',

      // TypeScript type safety
      '@typescript-eslint/explicit-function-return-type': 'error', // MUST type boundaries
      '@typescript-eslint/no-unsafe-return': 'error',              // Prevent any leakage
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': 'error',

      // Allow internal type manipulation (TIER 2)
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
    },
  },
  {
    // TIER 3: Low-Level Utilities - Permissive
    // Maximum flexibility for deep Zod introspection and type transformations
    files: [
      'src/converters/**/*.ts',  // Zod type introspection
      'src/utils/**/*.ts',        // Schema unwrapping utilities
      'src/utils.ts',             // Public utilities (pick, formatZodIssues)
      'src/typeInference.ts',     // Type inference utilities
    ],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: false },
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
    },
    plugins: {
      '@typescript-eslint': typescriptEslintPlugin,
      'directives': directivesPlugin,
    },
    rules: {
      // Directives plugin (TIER 3 - Permissive)
      'directives/no-explicit-any': 'off',
      'directives/no-eslint-disable': 'error',

      // Relaxed type safety for introspection
      '@typescript-eslint/explicit-function-return-type': 'off',  // Inferred types OK
      '@typescript-eslint/no-unsafe-return': 'off',               // Type introspection needs this
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-non-null-assertion': 'warn',         // Warn but allow
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',      // Keep consistency
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    // TIER 1: Public API - Strict Type Safety
    // No `any` types allowed in public exports
    files: ['src/index.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: false },
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
    },
    plugins: {
      '@typescript-eslint': typescriptEslintPlugin,
      'directives': directivesPlugin,
    },
    rules: {
      // Directives plugin (TIER 1 - Public API)
      'directives/no-explicit-any': 'error',
      'directives/no-eslint-disable': 'error',

      // Strict type safety
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'off',  // Cascading effects from type-level any
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    // Test files - Relaxed rules
    files: ['**/*.test.ts', '__tests__/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: false },
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
    },
    plugins: {
      '@typescript-eslint': typescriptEslintPlugin,
      'directives': directivesPlugin,
    },
    rules: {
      // Directives plugin (Tests - Permissive)
      'directives/no-explicit-any': 'off',

      // Disable strict rules for tests
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
    },
  },
];
