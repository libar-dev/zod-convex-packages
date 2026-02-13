# Contributing to @libar-dev/zod-convex-gen

Thank you for your interest in contributing to zod-convex-gen! This document provides guidelines for contributing to this project.

## 🎯 Project Philosophy

This package is **mission-critical infrastructure** that eliminates Zod from Convex runtime bundles, solving the 64MB memory limit issue. Quality and reliability are paramount.

### Core Principles

1. **No Regressions**: All existing tests must pass
2. **Type Safety**: Strict TypeScript, no `any` escapes
3. **Production-Proven**: Changes must not break existing users
4. **Clear Errors**: User-facing errors must be actionable

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ (LTS recommended)
- pnpm 9+
- Familiarity with TypeScript, Zod, and Convex

### Development Setup

```bash
# Clone the repository
git clone https://github.com/libar-dev/zod-convex-packages.git
cd zod-convex-packages

# Install dependencies from root
pnpm install

# Build the package
pnpm --filter @libar-dev/zod-convex-gen build

# Run tests
pnpm --filter @libar-dev/zod-convex-gen test

# Watch mode for development
cd packages/zod-convex-gen
pnpm dev
```

### Project Structure

```
packages/zod-convex-gen/
├── src/
│   ├── cli.ts           # CLI entry point with commander
│   ├── generator.ts     # Core two-stage conversion logic
│   ├── serializer.ts    # Runtime validator → TypeScript code
│   ├── loaders.ts       # Multi-loader system (tsx, ts-node, esbuild, swc)
│   ├── config.ts        # Configuration management
│   ├── index.ts         # Public API exports
│   └── types/
│       ├── branded.ts   # Branded types (TableName, DomainName, etc.)
│       └── extraction.ts # TS2589 extraction system types
├── __tests__/
│   ├── config.test.ts           # Config loading and merging tests
│   ├── edge-cases.test.ts       # Edge case validation
│   ├── extraction.test.ts       # Extraction context and shouldExtract tests
│   ├── generator.test.ts        # Generator core tests
│   ├── manifest-cleanup.test.ts # Manifest and stale file detection tests
│   ├── serializer-basic.test.ts # Basic type serialization tests
│   ├── serializer.test.ts       # Full serializer tests with Convex validators
│   └── verbosity.test.ts        # Output control tests
├── docs/                # Extended documentation
├── README.md            # Complete user documentation
└── package.json
```

## 📝 Contributing Workflow

### 1. Find or Create an Issue

- Search existing issues before creating new ones
- For bugs, provide reproduction steps
- For features, explain the use case clearly

### 2. Fork and Branch

```bash
# Fork the repository on GitHub
# Clone your fork
git clone https://github.com/YOUR_USERNAME/zod-convex-packages.git

# Create a feature branch
git checkout -b feature/your-feature-name
```

### 3. Make Changes

**Code Style**:
- Follow existing patterns (two-stage conversion approach)
- Use TypeScript strict mode (already configured)
- Document complex logic with comments
- Keep functions focused and testable

**Testing Requirements**:
- Add tests for all new features
- Update tests for bug fixes
- Maintain existing test coverage
- Run `pnpm test` before committing

**Common Patterns**:
```typescript
// ✅ Good: Clear error messages
throw new Error('Schema must be z.object(). Got ZodString.\n' +
  '   Table schemas must be objects. Use z.object({ ... })');

// ❌ Bad: Vague errors
throw new Error('Invalid schema');

// ✅ Good: Two-stage conversion
const runtimeValidator = zodToConvex(zodSchema);
const code = serializeValidator(runtimeValidator);

// ❌ Bad: Direct AST parsing (fragile)
const ast = parseZodSchemaAST(zodSchema);
```

### 4. Test Thoroughly

```bash
# Run all tests
pnpm test

# Run specific test file
pnpm vitest run __tests__/generator.test.ts

# Type check
pnpm typecheck

# Build and type check from monorepo root
cd ../..
pnpm build && pnpm typecheck
```

### 5. Commit with Clear Messages

```bash
git add .
git commit -m "feat: Add support for z.promise() validators"
git commit -m "fix: Handle empty enum arrays without crashing"
git commit -m "docs: Update CLI options in README"
```

**Commit Message Format**:
- `feat:` New features
- `fix:` Bug fixes
- `docs:` Documentation changes
- `test:` Test additions/updates
- `refactor:` Code refactoring (no behavior change)
- `perf:` Performance improvements
- `chore:` Build/tooling changes

### 6. Push and Create Pull Request

```bash
git push origin feature/your-feature-name
```

Then create a PR on GitHub with:
- Clear title describing the change
- Reference to related issue(s)
- Description of what changed and why
- Screenshots/examples if UI-related

## 🧪 Testing Guidelines

### Test Structure

We use **Vitest** for testing. Follow these patterns:

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('Feature Name', () => {
  it('should handle expected case', () => {
    // Arrange
    const input = createTestInput();

    // Act
    const result = functionUnderTest(input);

    // Assert
    expect(result).toEqual(expectedOutput);
  });

  it('should handle edge case', () => {
    // Test edge cases explicitly
  });
});
```

### Critical Test Areas

1. **Generator Core** (generator.test.ts):
   - Schema conversion accuracy
   - Empty schema handling
   - Non-object schema rejection
   - Enum detection logic

2. **Serializer** (serializer.test.ts):
   - All Convex validator types
   - Nested structures
   - Complex records with unions
   - Optional/nullable chains

3. **Edge Cases** (edge-cases.test.ts):
   - z.lazy() circular references
   - Branded types
   - Refinements (ignored as expected)
   - Invalid schema types

### Running Tests

```bash
# All tests
pnpm test

# Watch mode
pnpm vitest

# Specific file
pnpm vitest run __tests__/serializer.test.ts

# Coverage report
pnpm vitest run --coverage
```

## 🐛 Bug Reports

When reporting bugs, include:

1. **Environment**:
   - Node.js version
   - Package version
   - OS

2. **Reproduction**:
   - Minimal Zod schema that triggers bug
   - Command used
   - Expected vs actual output

3. **Error Message**:
   - Full stack trace
   - Console output

## ✨ Feature Requests

When requesting features:

1. **Use Case**: Explain the problem you're solving
2. **Current Workaround**: How do you handle it now?
3. **Proposed Solution**: How would you like it to work?
4. **Alternatives Considered**: Other approaches you thought about

## 📚 Documentation

Documentation improvements are highly valued:

- Fix typos or unclear explanations
- Add examples for complex use cases
- Improve error message clarity
- Update README for new features

## 🔍 Code Review Process

All PRs require review before merging:

1. **Automated Checks**:
   - Tests pass
   - Type check succeeds
   - Linting passes

2. **Manual Review**:
   - Code quality
   - Test coverage
   - Documentation updates
   - Breaking changes noted

3. **Approval**: Maintainer approval required

## 🚫 What We Don't Accept

- Changes that break existing users
- Features without tests
- Untested bug fixes
- PRs without linked issues (for non-trivial changes)
- Code that disables ESLint rules without justification

## 📜 License

By contributing, you agree that your contributions will be licensed under the MIT License.

## 💬 Questions?

- Open an issue with the `question` label
- Check existing documentation in README.md
- Review closed issues for similar questions

## 🙏 Thank You

Your contributions make this project better for everyone. We appreciate your time and effort!
