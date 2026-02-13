# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

This is a pnpm monorepo for the `@libar-dev/zod-convex-*` package suite — a Zod v4 to Convex validator bridge with build-time code generation and an ESLint plugin for enforcing hybrid validation patterns.

**Repo:** https://github.com/libar-dev/zod-convex-packages

## Commands

```bash
# Build all packages (respects dependency order via turborepo)
pnpm build

# Build specific package
pnpm --filter @libar-dev/zod-convex-core build

# Type check all packages
pnpm typecheck

# Lint all packages
pnpm lint

# Run all tests
pnpm test

# Run tests for specific package
pnpm --filter @libar-dev/zod-convex-core test

# Run single test file
cd packages/zod-convex-core && pnpm vitest run __tests__/mapping.test.ts

# Watch mode for tests
cd packages/zod-convex-core && pnpm vitest

# Clean all builds
pnpm clean

# Create a changeset for versioning
pnpm changeset

# Bump versions based on changesets
pnpm version-packages

# Build and publish changed packages
pnpm release
```

## Package Dependency Graph

```
zod-convex-ids (leaf) → zod-convex-core → zod-convex-tables
                                        → zod-convex-codecs → zod-convex-builders
                                        → zod-convex-gen ──────┘ (CLI prebuild)

Standalone:
eslint-plugin-zod-convex
```

All packages live under `packages/` as flat siblings.

## Architecture

### Zod-Convex Packages

Convert Zod v4 schemas to Convex validators with two strategies:

1. **Runtime conversion** (`zod-convex-core`): Use `zodToConvex()` for development/prototyping
2. **Build-time generation** (`zod-convex-gen`): CLI generates pure Convex validators for production (90% memory reduction)

Key pattern - hybrid validation:
```typescript
// Schema file: export type alias alongside schema
export const MyArgsSchema = z.object({...}).strict();
export type MyArgs = z.infer<typeof MyArgsSchema>;

// Consumer: use type-only import + generated validators
import type { MyArgs } from './schemas';
import { myArgsFields } from './generatedValidators';

export const myMutation = mutation({
  args: myArgsFields,
  handler: async (ctx, args: MyArgs) => { ... }
});
```

## Architectural Directives

All packages use `@libar-dev/eslint-plugin-directives` to replace `eslint-disable` comments with self-documenting architectural directives. **Never add bare `eslint-disable` comments** — use an architectural directive instead.

Pattern — place directive comment on the line(s) before the code:
```typescript
// @architectural-directive: library-generic-constraint - Conditional return type prevents branch-specific verification
return zodToConvexFields(zod as ZodValidator, options, freshCache) as any;
```

The `directive-suppression` processor (configured in each package's `eslint.config.mjs`) enables directives to suppress third-party rules like `@typescript-eslint/no-unsafe-return` without `eslint-disable`.

Built-in directives:
- **`library-generic-constraint`** (type-level) — `as any` in generic constraints. Suppresses: `no-explicit-any`, `@typescript-eslint/no-unsafe-return`
- **`adapter-contract`** (behavioral) — Behavioral interfaces for adapters. Suppresses: `no-explicit-any`, `no-eslint-disable`
- **`intersection-fallback`** (type-level) — Fallback for unsupported intersection types. Suppresses: `no-explicit-any`
- **`schema-compatibility`** (validation) — `v.any()` or `z.any()` with runtime validation. Suppresses: `no-explicit-any`
- **`test-any-type-handling`** (testing) — Testing converter behavior with any-typed schemas. Suppresses: `no-explicit-any`
- **`spec-driven-stub`** (design) — Intentionally unused stubs per feature specs. Suppresses: `no-unused-type-imports`, `@typescript-eslint/no-unused-vars`

## TypeScript Configuration

Strict mode enabled in `tsconfig.base.json`:
- `exactOptionalPropertyTypes: true` - distinguishes `undefined` from missing
- `noUncheckedIndexedAccess: true` - array/object access returns `T | undefined`
- `noPropertyAccessFromIndexSignature: true` - requires bracket notation for index signatures

Exception: `eslint-plugin-zod-convex` has `exactOptionalPropertyTypes: false` due to ESLint type incompatibility.

## Testing

Tests use Vitest with:
- Test files in `__tests__/` directories
- Pattern: `*.test.ts`

## Peer Dependencies

- **zod-convex packages**: `convex >=1.30.0 <2.0.0`, `zod ^4.1.0`

## Workspace Dependencies

All internal dependencies use `workspace:*` protocol for local linking.

## Build Order

Turborepo handles dependency ordering. For manual builds:
1. Leaf packages first (`zod-convex-ids`)
2. Core packages (`zod-convex-core`)
3. Dependent packages
4. `zod-convex-builders` runs `zod-convex-gen` CLI in prebuild step

## Key Files

- `/turbo.json` - Build task definitions
- `/tsconfig.base.json` - Shared TypeScript config
- `/pnpm-workspace.yaml` - Workspace package locations
- `/.changeset/config.json` - Versioning configuration
