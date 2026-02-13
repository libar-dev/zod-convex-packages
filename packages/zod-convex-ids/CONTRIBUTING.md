# Contributing to @libar-dev/zod-convex-ids

Thank you for your interest in contributing to `@libar-dev/zod-convex-ids`!

## Getting Started

For comprehensive contribution guidelines, including:
- Development workflow
- Testing requirements
- Code quality standards
- Pull request process

Please see the main contributing guide in the [monorepo root](../../CONTRIBUTING.md).

## Package-Specific Notes

### What This Package Does

This package provides type-safe ID validation for Convex tables using Zod v4:
- `zid(tableName)` - Creates a Zod schema for table IDs
- `createIdValidators(tables)` - Factory for reusable ID validators
- Metadata registry for runtime introspection

### Key Files

```
src/
├── index.ts          # Main entry point and exports
├── ids.ts            # Core zid() implementation
└── idValidators.ts   # createIdValidators factory
__tests__/
└── *.test.ts         # Test files
```

### Running Tests

```bash
# From the package directory
cd packages/zod-convex-ids

# Run all tests
pnpm test

# Run tests in watch mode
pnpm vitest

# Run a specific test file
pnpm vitest run __tests__/ids.test.ts
```

### Common Contribution Areas

1. **New ID validator features** - Extensions to the zid() API
2. **Type improvements** - Better TypeScript inference
3. **Documentation** - Examples and usage patterns
4. **Test coverage** - Edge cases and integration tests

## Quick Links

- [README.md](./README.md) - Package documentation
