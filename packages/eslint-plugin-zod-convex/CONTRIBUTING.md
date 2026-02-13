# Contributing to @libar-dev/eslint-plugin-zod-convex

Thank you for your interest in contributing to `@libar-dev/eslint-plugin-zod-convex`!

## Getting Started

For comprehensive contribution guidelines, including:
- Development workflow
- Testing requirements
- Code quality standards
- Pull request process

Please see the main contributing guide in [@libar-dev/zod-convex-core](../zod-convex-core/CONTRIBUTING.md).

## Package-Specific Notes

### What This Package Does

This ESLint plugin enforces the zod-convex hybrid validation pattern through 4 rules organized by trust boundary layer:

| Rule | Layer | Severity | Purpose |
|------|-------|----------|---------|
| `require-api-validation` | Layer 1 (API boundary) | error | Enforce Zod validation at API routes |
| `no-runtime-zod-in-convex` | Layer 2 (Convex) | error | Prevent runtime Zod in 64MB-limited Convex |
| `require-schema-type-aliases` | Layer 2 (Convex) | error | Enforce correct type-only import patterns |
| `no-layer-3-validation` | Layer 3 (Frontend) | warn | Prevent redundant validation in trusted zone |

### Key Files

```
src/
├── index.ts                 # Plugin entry point (rules + configs)
├── configs/
│   └── recommended.ts       # Recommended config preset
└── rules/
    ├── require-schema-type-aliases.ts   # Type alias enforcement
    ├── no-runtime-zod-in-convex.ts      # Runtime Zod prevention
    ├── no-layer-3-validation.ts         # Redundant validation prevention
    └── require-api-validation.ts        # API boundary validation
__tests__/
├── require-schema-type-aliases.test.ts
├── no-runtime-zod-in-convex.test.ts
├── no-layer-3-validation.test.ts
└── require-api-validation.test.ts
```

### Testing Pattern

All rules are tested using `@typescript-eslint/rule-tester`:

```typescript
import { RuleTester } from '@typescript-eslint/rule-tester';
import myRule from '../src/rules/my-rule.js';

const ruleTester = new RuleTester({
  languageOptions: {
    parser: require('@typescript-eslint/parser'),
    parserOptions: { ecmaVersion: 2020, sourceType: 'module' },
  },
  files: ['**/*.ts', '**/*.tsx'],
});

ruleTester.run('my-rule', myRule, {
  valid: [/* cases that should pass */],
  invalid: [/* cases that should report errors */],
});
```

Each rule scopes itself by file path (e.g., `/convex/`, `/app/api/`) so test cases must provide realistic `filename` values.

### Running Tests

```bash
# From the package directory
cd packages/eslint-plugin-zod-convex

# Run all tests
pnpm test

# Run tests in watch mode
pnpm vitest

# Run a specific test file
pnpm vitest run __tests__/no-runtime-zod-in-convex.test.ts
```

### Common Contribution Areas

1. **New rules** - Additional validation pattern enforcement
2. **Directive support** - New architectural directive types for `no-runtime-zod-in-convex`
3. **Edge cases** - Renamed imports, namespace imports, nested references
4. **Autofix** - Adding automatic fixes for simple violations
5. **Documentation** - Rule examples and migration guides

## Quick Links

- [README.md](./README.md) - Package documentation
- [Core CONTRIBUTING.md](../zod-convex-core/CONTRIBUTING.md) - Full contribution guide
