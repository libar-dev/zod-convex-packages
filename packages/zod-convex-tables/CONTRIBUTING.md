# Contributing to @libar-dev/zod-convex-tables

Thank you for your interest in contributing to `@libar-dev/zod-convex-tables`!

## Getting Started

For comprehensive contribution guidelines, including:
- Development workflow
- Testing requirements
- Code quality standards
- Pull request process

Please see the main contributing guide in [@libar-dev/zod-convex-core](../zod-convex-core/CONTRIBUTING.md).

## Package-Specific Notes

### What This Package Does

This package provides table definition helpers and schema manipulation utilities:
- `zodTable(name, shape)` - Create Convex table definitions from Zod shapes
- `zodDoc(tableName, schema)` - Add `_id` and `_creationTime` to schemas
- `zodDocOrNull(tableName, schema)` - Nullable document schema for query returns
- `pickShape(schemaOrShape, keys)` - Extract raw shape subset
- `safePick(schema, keys)` / `safeOmit(schema, keys)` - TS2589-safe schema utilities

### Key Files

```
src/
├── index.ts        # Main entry point and exports
├── tables.ts       # zodTable(), zodDoc(), zodDocOrNull()
└── pick.ts         # pickShape(), safePick(), safeOmit()
__tests__/
├── tables.test.ts  # Table definition tests
└── pick.test.ts    # Pick/omit utility tests
```

### Running Tests

```bash
# From the package directory
cd packages/zod-convex-tables

# Run all tests
pnpm test

# Run tests in watch mode
pnpm vitest

# Run a specific test file
pnpm vitest run __tests__/tables.test.ts
```

### Common Contribution Areas

1. **New table utilities** - Additional helpers for schema manipulation
2. **TS2589 prevention** - Ensuring utilities work with complex schemas
3. **Type improvements** - Better TypeScript inference
4. **Documentation** - Examples and usage patterns
5. **Test coverage** - Edge cases and integration tests

## Quick Links

- [README.md](./README.md) - Package documentation
- [Core CONTRIBUTING.md](../zod-convex-core/CONTRIBUTING.md) - Full contribution guide
