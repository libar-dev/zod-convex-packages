# Contributing to @libar-dev/zod-convex-codecs

Thank you for your interest in contributing to `@libar-dev/zod-convex-codecs`!

## Getting Started

For comprehensive contribution guidelines, including:
- Development workflow
- Testing requirements
- Code quality standards
- Pull request process

Please see the main contributing guide in [@libar-dev/zod-convex-core](../zod-convex-core/CONTRIBUTING.md).

## Package-Specific Notes

### What This Package Does

This package provides bidirectional codecs for type conversion between Zod schemas and Convex:
- `convexCodec(schema)` - Create encode/decode codec from a Zod schema
- `toConvexJS(value, schema?)` - Convert JavaScript values to Convex format
- `fromConvexJS(value, schema)` - Convert Convex values back to JavaScript
- Automatic Date ↔ timestamp conversion

### Key Files

```
src/
├── index.ts        # Main entry point and exports
└── codec.ts        # convexCodec(), toConvexJS(), fromConvexJS() implementation
__tests__/
└── codec.test.ts   # Test file
```

### Running Tests

```bash
# From the package directory
cd packages/zod-convex-codecs

# Run all tests
pnpm test

# Run tests in watch mode
pnpm vitest

# Run a specific test file
pnpm vitest run __tests__/codec.test.ts
```

### Common Contribution Areas

1. **New codec types** - Support for additional custom types
2. **Performance improvements** - Optimize encode/decode operations
3. **Type improvements** - Better TypeScript inference
4. **Documentation** - Examples and usage patterns
5. **Test coverage** - Edge cases and nested structure handling

## Quick Links

- [README.md](./README.md) - Package documentation
- [Core CONTRIBUTING.md](../zod-convex-core/CONTRIBUTING.md) - Full contribution guide
