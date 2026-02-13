# Changelog

All notable changes to `@libar-dev/eslint-plugin-zod-convex` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Planned
- Additional rules: `no-runtime-zod-in-schema`, `prefer-generated-validators`, `enforce-schema-strict-mode`
- Support for renamed and namespace imports
- Autofix capability for simple cases

## [0.1.0] - 2025-12-22

### Added
- Initial release of ESLint plugin for zod-convex hybrid validation patterns
- **`require-schema-type-aliases` rule**: Enforces type alias exports from schema files and correct `import type` usage in consumer files
- **`no-runtime-zod-in-convex` rule**: Prevents runtime Zod imports in Convex directory (Layer 2 enforcement) with architectural directive support (9 built-in directives)
- **`require-api-validation` rule**: Enforces Zod validation at API route boundaries (Layer 1 enforcement) for Next.js App Router, Pages Router, and webhook handlers
- **`no-layer-3-validation` rule**: Prevents redundant validation in trusted zones (Layer 3) with form validation exception detection
- **Recommended config**: Pre-configured ESLint configuration (`error` for security/correctness rules, `warn` for optimization)
- ESLint flat config (v9+) support with ESLint 8 backward compatibility
- TypeScript type definitions included
- Comprehensive test suite using `@typescript-eslint/rule-tester`

### Known Limitations
- `require-schema-type-aliases` does not detect renamed imports or namespace imports
- `require-api-validation` does not track validation in helper functions called by the handler

[0.1.0]: https://github.com/libar-dev/zod-convex-packages/releases/tag/%40libar-dev/eslint-plugin-zod-convex%400.1.0
