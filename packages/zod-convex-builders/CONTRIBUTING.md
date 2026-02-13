# Contributing to @libar-dev/zod-convex-builders

Thank you for your interest in contributing to `@libar-dev/zod-convex-builders`!

## Getting Started

For comprehensive contribution guidelines, including:
- Development workflow
- Testing requirements
- Code quality standards
- Pull request process

Please see the main contributing guide in [@libar-dev/zod-convex-core](../zod-convex-core/CONTRIBUTING.md).

## Package-Specific Notes

### What This Package Does

This package provides authentication-aware function builders for Convex:
- `zQuery`, `zMutation`, `zAction` - Direct function wrappers
- `createAuthWrappers()` - Factory for auth-aware function builders
- `createHttpAuthWrappers()` - HTTP endpoint builders with CORS
- Branded types for type-safe user IDs

### Key Files

```
src/
├── index.ts                # Main entry point and exports
├── wrappers.ts             # zQuery, zMutation, zAction direct wrappers
├── custom.ts               # zCustomQuery, zCustomMutation, zCustomAction
├── internalCustom.ts       # zInternalCustomQuery, zInternalCustomMutation, zInternalCustomAction
├── customFunctions.ts      # Vendored Customization type + NoOp
├── authWrappers.ts         # createAuthWrappers()
├── httpAuthWrappers.ts     # createHttpAuthWrappers()
├── internalAuth.ts         # createInternalAuthBuilders()
├── internalAuthGeneric.ts  # createGenericInternalBuilders()
├── utils.ts                # isConvexValidator type guard
├── testUtils.ts            # Test-only helpers (separate subpath)
├── shared/
│   └── conversion.ts       # toConvexJSSafe wrapper
├── types/
│   ├── branded.ts          # UserId, WorkflowUserId, etc.
│   └── customBuilderTypes.ts # Shared type utilities
├── schemas/                # Example Zod schemas (gen input)
└── generatedValidators/    # Generated Convex validators (gen output)
examples/
├── withReturns.ts        # End-to-end example
├── testPatterns.ts       # Testing patterns
└── commonTypes.ts        # Reusable schema library
__tests__/
└── *.test.ts             # Test files
```

### Architecture Documentation

This package has a dedicated architecture document:
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Design decisions and patterns

Key patterns:
- **Convex-Native Design** - Zero-cast integration
- **PropertyValidators-Only Pattern** - No runtime Zod overhead
- **Workflow User Marker Conversion** - Background job authentication

### Running Tests

```bash
# From the package directory
cd packages/zod-convex-builders

# Run all tests
pnpm test

# Run tests in watch mode
pnpm vitest

# Run a specific test file
pnpm vitest run __tests__/auth.test.ts
```

### Common Contribution Areas

1. **New authentication patterns** - Additional auth wrapper configurations
2. **HTTP endpoint features** - CORS, headers, response handling
3. **Type improvements** - Better TypeScript inference
4. **Documentation** - Examples in the examples/ directory
5. **Test coverage** - Authentication edge cases

## Quick Links

- [README.md](./README.md) - Package documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Architecture decisions
- [examples/](./examples/) - Code examples
- [Core CONTRIBUTING.md](../zod-convex-core/CONTRIBUTING.md) - Full contribution guide
