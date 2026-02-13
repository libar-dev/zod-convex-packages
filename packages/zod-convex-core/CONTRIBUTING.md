# Contributing to @libar-dev/zod-convex-core

Welcome! We're excited that you're interested in contributing to `@libar-dev/zod-convex-core`, the core Zod v4 to Convex validator conversion engine. This guide will help you understand our architecture and show you how to add new converter types to the registry system.

## Table of Contents

- [Introduction](#introduction)
- [Getting Started](#getting-started)
- [Architecture Overview](#architecture-overview)
- [Adding a New Converter (Step-by-Step)](#adding-a-new-converter-step-by-step)
- [Testing Requirements](#testing-requirements)
- [Code Quality Standards](#code-quality-standards)
- [Pull Request Process](#pull-request-process)
- [Common Patterns](#common-patterns)
- [Getting Help](#getting-help)

## Introduction

This package provides the core conversion engine that transforms Zod v4 schemas into Convex validators. At the heart of this system is the **converter registry pattern**, which replaces the monolithic 514-line switch statement from earlier implementations with a modular, testable, and extensible architecture.

### Why the Registry Pattern?

- **Modularity**: Each type handler is an independent, testable unit
- **Extensibility**: Users can register custom converters via `registerZodConverter()`
- **Maintainability**: Clear separation of concerns across converter modules
- **Type Safety**: Full TypeScript type inference throughout the pipeline

### Quick Links

- [README.md](./README.md) - Package overview and usage examples
- [Source Code](./src) - Browse the implementation
- [Tests](./__tests__) - Example test cases

## Getting Started

### Prerequisites

- Node.js >= 20.10.0
- npm >= 10.0.0
- Git
- Basic understanding of Zod v4 and Convex

### Clone and Setup

```bash
# Clone the monorepo
git clone https://github.com/libar-ai/libar-ai.git
cd libar-ai

# Navigate to package
cd packages/zod-convex-core

# Install dependencies (from monorepo root)
cd ../..
npm install

# Build the package
cd packages/zod-convex-core
npm run build
```

### Development Workflow

```bash
# Run TypeScript type checking
npm run typecheck

# Run tests
npm test

# Run tests in watch mode (recommended during development)
npm test -- --watch

# Build the package
npm run build

# Clean build artifacts
npm run clean
```

### Running Tests in Watch Mode

For the best development experience, run tests in watch mode while you work:

```bash
npm test -- --watch
```

This will re-run tests automatically whenever you save changes, giving you instant feedback on your implementation.

## Architecture Overview

### Converter Registry System

The converter registry is the backbone of the conversion engine. Here's how it works:

```typescript
// 1. Each converter is a pure function
type ZodConverter = (schema: z.ZodTypeAny, context: ConversionContext) => GenericValidator;

// 2. Converters are registered with type names
registerZodConverter('string', stringConverter);
registerZodConverter('array', arrayConverter);

// 3. At conversion time, the registry looks up the appropriate converter
const converter = getConverter(typeName);
const validator = converter(schema, context);
```

**Key Components:**

1. **Registry** (`src/converters/registry.ts`) - Stores and retrieves converters
2. **Context** - Provides recursive conversion capability and options
3. **Converters** - Pure functions that transform Zod schemas to Convex validators

### File Organization

Converters are organized by type category:

```
src/converters/
├── registry.ts          # Core registry infrastructure
├── index.ts             # Registry initialization and exports
├── primitives.ts        # Simple value mappings (string, number, boolean)
├── collections.ts       # Nested recursive types (array, object, record)
├── unions.ts            # Multi-option types (union, enum, discriminatedUnion)
├── literals.ts          # Literal value types
├── advanced.ts          # Complex unwrapping (nullable, tuple, lazy)
├── transforms.ts        # Codec integration (transform, pipe)
└── fallback.ts          # Unsupported types (any, unknown, instanceof)
```

**When to add to each module:**

- **primitives.ts** - Zod primitives that map 1:1 to Convex (e.g., `z.string()` → `v.string()`)
- **collections.ts** - Container types that hold other types (arrays, objects, records)
- **unions.ts** - Types with multiple alternatives (union, enum, discriminatedUnion)
- **advanced.ts** - Complex types requiring unwrapping or special handling
- **transforms.ts** - Types that require codec registration for bidirectional conversion
- **fallback.ts** - Unsupported types that fall back to `v.any()`

### Type Safety with Helper Utilities

The package provides two key utilities to safely access Zod's internal structure:

1. **`zodInternals`** (`src/utils/zodInternals.ts`) - Centralized Zod internal API access
2. **`unwrapZodSchema`** (`src/utils/unwrapZodSchema.ts`) - Safe unwrapping of optional/default wrappers

These utilities isolate internal API usage and provide consistent fallback strategies.

## Adding a New Converter (Step-by-Step)

This is the core workflow for extending the package. Follow these steps carefully to ensure your converter integrates seamlessly with the existing system.

### Step 1: Choose the Right Module

**Decision Tree:**

```
Is it a primitive type (1:1 mapping to Convex)?
├─ YES → Add to primitives.ts
└─ NO → Is it a container type (holds other types)?
    ├─ YES → Add to collections.ts
    └─ NO → Is it a union/enum type?
        ├─ YES → Add to unions.ts
        └─ NO → Does it require unwrapping or special handling?
            ├─ YES → Add to advanced.ts
            └─ NO → Does it require codec registration?
                ├─ YES → Add to transforms.ts
                └─ NO → Add to fallback.ts
```

**Examples:**

- `z.set()` → **collections.ts** (container type, similar to array)
- `z.nativeEnum()` → **unions.ts** (multi-option type, similar to enum)
- `z.branded()` → **advanced.ts** (requires unwrapping)
- `z.custom()` → **fallback.ts** (no direct Convex equivalent)

### Step 2: Write the Converter Function

Here's a complete worked example showing how to add support for Zod Set types.

**File:** `src/converters/collections.ts`

```typescript
import { v } from 'convex/values';
import { z } from 'zod';
import type { ZodConverter } from './registry.js';
import { zodInternals } from '../utils/zodInternals.js';

/**
 * Set Converter
 *
 * Converts Zod Set schemas to Convex array validators.
 *
 * Strategy:
 * Sets are converted to arrays since Convex doesn't have native Set support.
 * The element type is extracted and recursively converted.
 *
 * Conversion:
 * - z.set(z.string()) → v.array(v.string())
 * - z.set(z.object({ id: z.string() })) → v.array(v.object({ id: v.string() }))
 *
 * Location Tracking:
 * - Appends '[set:element]' to location path for nested validation
 * - Example: 'tags' → 'tags[set:element]'
 *
 * @param schema - Zod schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex array validator
 *
 * @example
 * ```typescript
 * const schema = z.set(z.string());
 * const validator = setConverter(schema, context);
 * // Returns: v.array(v.string())
 * ```
 */
export const setConverter: ZodConverter = (schema, context) => {
  // Type guard: Ensure this is actually a ZodSet
  if (!(schema instanceof z.ZodSet)) {
    // Fallback for type safety
    return v.array(v.any());
  }

  // Extract element type using zodInternals helper
  // @architectural-directive: zod-internal-api-access
  // Reason: ZodSet stores value type in ._def.valueType (no public API)
  // Impact: Enables extraction of set element type for conversion
  const elementType = (schema as any)._def?.valueType;

  if (!elementType || !(elementType instanceof z.ZodType)) {
    // Element extraction failed, fallback to any
    return v.array(v.any());
  }

  // Recursively convert element type
  const elementValidator = context.convert(
    elementType,
    context.location ? `${context.location}[set:element]` : '[set:element]',
    context.depth + 1
  );

  // Return array validator (Convex doesn't have Set type)
  return v.array(elementValidator);
};
```

**Key Points:**

1. **Type Guard** - Always check `instanceof` first to ensure type safety
2. **Fallback Strategy** - Return `v.any()` if extraction fails (fail gracefully)
3. **Recursive Conversion** - Use `context.convert()` for nested types
4. **Location Tracking** - Append to `context.location` for error messages
5. **Depth Increment** - Always pass `context.depth + 1` for recursion protection
6. **JSDoc Documentation** - Include strategy, examples, and location tracking

### Step 3: Register the Converter

Add your converter to the initialization function in `src/converters/index.ts`:

```typescript
// File: src/converters/index.ts

import { registerZodConverter } from './registry.js';

// Import all converter modules
import {
  stringConverter,
  numberConverter,
  // ... existing imports
} from './primitives.js';

import {
  arrayConverter,
  objectConverter,
  recordConverter,
  setConverter,  // ← Add your import
} from './collections.js';

/**
 * Initialize all built-in type converters.
 *
 * This function is called automatically when the mapping module loads.
 * It registers all standard Zod type converters in the registry.
 */
export function initializeConverters(): void {
  // Primitives
  registerZodConverter('string', stringConverter);
  registerZodConverter('number', numberConverter);
  // ... existing registrations

  // Collections
  registerZodConverter('array', arrayConverter);
  registerZodConverter('object', objectConverter);
  registerZodConverter('record', recordConverter);
  registerZodConverter('set', setConverter);  // ← Add your registration

  // ... rest of registrations
}
```

**Registration Order:**

The order of registration doesn't matter functionally, but follow the existing grouping pattern (primitives, collections, unions, etc.) for maintainability.

### Step 4: Write Tests

Create comprehensive tests for your converter in the `__tests__/` directory.

**File:** `__tests__/setConverter.test.ts`

```typescript
import { describe, expect, it, beforeEach } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/mapping';
import { initializeConverters } from '../src/converters/index';

describe('ZodSet Conversion', () => {
  beforeEach(() => {
    // Ensure converters are registered
    initializeConverters();
  });

  describe('Basic Set Conversion', () => {
    it('should convert basic string set', () => {
      const schema = z.set(z.string());
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('array');
      expect((validator as any).value.kind).toBe('string');
    });

    it('should convert number set', () => {
      const schema = z.set(z.number());
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('array');
      expect((validator as any).value.kind).toBe('float64');
    });
  });

  describe('Nested Set Conversion', () => {
    it('should handle nested object sets', () => {
      const schema = z.set(
        z.object({
          id: z.string(),
          name: z.string(),
        })
      );

      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('array');
      expect((validator as any).value.kind).toBe('object');
    });

    it('should handle nested array sets', () => {
      const schema = z.set(z.array(z.string()));
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('array');
      expect((validator as any).value.kind).toBe('array');
    });
  });

  describe('Optional and Nullable Sets', () => {
    it('should handle optional sets', () => {
      const schema = z.set(z.string()).optional();
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');
    });

    it('should handle nullable sets', () => {
      const schema = z.set(z.string()).nullable();
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');
    });

    it('should handle optional nullable sets', () => {
      const schema = z.set(z.string()).optional().nullable();
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty set schema', () => {
      const schema = z.set(z.any());
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('array');
    });

    it('should handle set with default', () => {
      const schema = z.set(z.string()).default(new Set(['default']));
      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
    });
  });
});
```

**Test Structure:**

1. **Basic Conversion** - Test the fundamental conversion
2. **Nested Structures** - Test recursive conversion with nested types
3. **Optional/Nullable** - Test wrapper handling
4. **Edge Cases** - Test failure modes and special cases

### Step 5: Validation Checklist

Before submitting your pull request, verify all these steps:

#### Local Package Validation

```bash
# 1. Run tests
npm test
# Expected: All tests pass

# 2. Build package
npm run build
# Expected: No TypeScript errors, dist/ created

# 3. Type check
npm run typecheck
# Expected: No type errors
```

#### Parent Integration Validation

The package is part of a monorepo, so you must verify it integrates correctly with the parent application:

```bash
# 4. Build packages (from monorepo root)
cd ../..
npm run build:packages
# Expected: All packages build successfully

# 5. Generate validators (verify no changes)
npm run generate:validators
# Expected: 0 files changed (your converter shouldn't affect generated output)

# 6. Parent integration check
npm run check:minimal
# Expected: No TypeScript errors in parent app

# 7. Run parent tests (optional but recommended)
npm run test:packages
# Expected: All package tests pass
```

#### Final Checklist

- [ ] Tests pass: `npm test` (in package directory)
- [ ] Build succeeds: `npm run build`
- [ ] TypeScript clean: `npm run typecheck`
- [ ] No validator generation changes: `npm run generate:validators` shows 0 changes
- [ ] Parent integration works: `cd ../.. && npm run check:minimal`
- [ ] JSDoc documentation complete
- [ ] Code follows 3-tier linting standards (see [Code Quality Standards](#code-quality-standards))

## Testing Requirements

### Unit Tests

Every converter function must have unit tests covering:

1. **Basic conversion** - The simplest use case
2. **Nested structures** - Recursive conversion with nested types
3. **Optional wrappers** - `.optional()`, `.nullable()`, `.default()`
4. **Edge cases** - Malformed schemas, extraction failures

### Integration Tests

Use `zodToConvex()` to test the full conversion pipeline:

```typescript
import { zodToConvex } from '../src/mapping';

it('should convert through full pipeline', () => {
  const schema = z.set(z.string());
  const validator = zodToConvex(schema);

  expect(validator.kind).toBe('array');
});
```

### Edge Cases to Cover

**Always test these scenarios:**

- Schema wrapped with `.optional()`
- Schema wrapped with `.nullable()`
- Schema wrapped with `.default(value)`
- Schema with combined wrappers (`.optional().nullable()`)
- Nested structures (objects, arrays within your type)
- Invalid/malformed schemas (ensure graceful fallback to `v.any()`)

### Running Specific Tests

```bash
# Run a single test file
npm test -- setConverter.test.ts

# Run tests matching a pattern
npm test -- --grep "Set Conversion"

# Run in watch mode
npm test -- --watch
```

### Zod 4 Compatibility Testing

This package is built for Zod 4.1.0+ and includes comprehensive testing for Zod 4 features.

#### Internal API Migration Testing

This package uses the official `._zod.def` internal API pattern (Zod 4.1.0+). All internal API accesses are tested for:

1. **Correct API usage** - Uses `._zod.def` pattern consistently
2. **Fallback strategies** - Handles missing properties gracefully
3. **Type introspection** - Triple-strategy detection (internal API → constructor name → instanceof)

See `__tests__/zodInternals.test.ts` for internal API compatibility tests.

#### String Format Converter Testing

Zod 4 promotes string formats to top-level tree-shakable functions. All 16 string format converters are tested:

**Coverage Requirements:**
- Email: `z.email()`
- UUID/GUID: `z.uuid()`, `z.guid()`
- URLs: `z.url()`
- IP addresses: `z.ipv4()`, `z.ipv6()`
- CIDR notation: `z.cidrv4()`, `z.cidrv6()`
- Encoding: `z.base64()`, `z.base64url()`
- Phone: `z.e164()`
- JWT: `z.jwt()`
- ISO formats: `z.iso.date()`, `z.iso.time()`, `z.iso.datetime()`, `z.iso.duration()`

See `__tests__/stringFormats.test.ts` for comprehensive string format tests (35 test cases).

#### Adding New Zod 4 Type Support

When adding support for new Zod 4 types:

1. **Check constructor name** - Zod 4 types often have distinct constructor names
2. **Use triple-strategy detection** - Internal API → constructor name → instanceof
3. **Add comprehensive tests** - Cover all variants and edge cases
4. **Document internal API usage** - Use `@architectural-directive` comments

Example pattern for new Zod 4 types:

```typescript
export const newTypeConverter: ZodConverter = (schema, context) => {
  // Use zodInternals for type-safe internal access
  const typeName = zodInternals.getTypeName(schema);

  // Handle Zod 4 constructor-based detection
  if (typeName === 'ZodNewType') {
    return v.string(); // Convert to appropriate Convex validator
  }

  return v.any(); // Graceful fallback
};
```

#### Regression Testing

Run full test suite to ensure backward compatibility:

```bash
npm test  # 378 tests (as of string format update)
```

All tests must pass before submitting pull requests.

## Code Quality Standards

### TypeScript Best Practices

1. **Proper Type Annotations**

```typescript
// Good: Explicit converter type
export const setConverter: ZodConverter = (schema, context) => {
  // ...
};

// Bad: Implicit any
export const setConverter = (schema, context) => {
  // ...
};
```

2. **No Unguarded `any`**

```typescript
// Good: Justified internal API access with directive
// @architectural-directive: zod-internal-api-access
// Reason: ZodSet stores value type in ._def.valueType (no public API)
const elementType = (schema as any)._def?.valueType;

// Bad: Unexplained any
const elementType = (schema as any).element;
```

3. **Type Guards**

```typescript
// Good: Type guard before access
if (schema instanceof z.ZodSet) {
  const elementType = (schema as any)._def?.valueType;
}

// Bad: Assume schema type
const elementType = (schema as any)._def?.valueType;
```

### JSDoc Requirements

Every converter function must have complete JSDoc documentation:

```typescript
/**
 * Brief one-line description of what this converter does.
 *
 * Strategy:
 * - Explain the conversion approach
 * - Mention any special handling
 *
 * Conversion:
 * - Show input → output examples
 * - Document any data structure changes
 *
 * Location Tracking:
 * - Explain how location path is modified for nested validation
 *
 * @param schema - Zod schema to convert
 * @param context - Conversion context with recursive convert function
 * @returns Convex validator type
 *
 * @example
 * ```typescript
 * const schema = z.set(z.string());
 * const validator = setConverter(schema, context);
 * // Returns: v.array(v.string())
 * ```
 */
```

**Required Sections:**

1. **Description** - What the converter does
2. **Strategy** - How it approaches conversion
3. **Conversion** - Input/output examples
4. **Location Tracking** - How it modifies the location path
5. **@param** - Parameter documentation
6. **@returns** - Return type documentation
7. **@example** - Usage example with expected output

### Architectural Directives

When accessing Zod's internal API (unavoidable in some cases), use architectural directives to document WHY:

```typescript
// @architectural-directive: zod-internal-api-access
// Reason: ZodSet stores value type in ._def.valueType (no public API)
// Impact: Enables extraction of set element type for conversion
const elementType = (schema as any)._def?.valueType;
```

**Directive Format:**

```typescript
// @architectural-directive: <directive-type>
// Reason: [why internal access is necessary]
// Impact: [what this enables]
<code-requiring-directive>
```

**Common Directive Types:**

- `zod-internal-api-access` - Accessing Zod's internal `._def` properties
- `runtime-protection-safe` - Runtime checks for type safety
- `library-generic-constraint` - Constraint imposed by external library

**CRITICAL:** Never add `eslint-disable` after a directive. The directive itself is recognized by our custom ESLint rules and automatically suppresses linting warnings. Adding both is redundant.

### 3-Tier Linting System

This package follows a surgical 3-tier linting approach that balances type safety with pragmatic low-level transformations.

**Your converter code falls under TIER 2: Internal Implementation (Moderate)**

**Rules for Converter Files:**

- **Discouraged but allowed**: `any` types for Zod internal API access
- **Required**: Explicit function return types (TypeScript will error if missing)
- **Allowed**: Unsafe assignments/calls/member access for internal transformations

**What This Means for You:**

- Use `any` when accessing Zod internals, but document with `@architectural-directive`
- Always specify return types on functions (`export const converter: ZodConverter = ...`)
- Don't worry about unsafe access warnings for internal API usage
- Focus on type safety at PUBLIC boundaries (your converter signature)

**Example (Good):**

```typescript
// Explicit return type via ZodConverter
export const setConverter: ZodConverter = (schema, context) => {
  // Internal API access is allowed in TIER 2
  // @architectural-directive: zod-internal-api-access
  const elementType = (schema as any)._def?.valueType;

  // Fallback strategy
  if (!elementType) return v.array(v.any());

  // Recursive conversion
  return v.array(context.convert(elementType, ...));
};
```

**Example (Bad):**

```typescript
// Missing return type
export const setConverter = (schema, context) => {  // ❌ No type
  // ...
};

// Unexplained any without directive
const elementType = (schema as any)._def;  // ❌ No directive
```

## Pull Request Process

### Branch Naming

Use descriptive branch names following this pattern:

```
feature/add-<type>-converter
```

**Examples:**

- `feature/add-set-converter`
- `feature/add-native-enum-converter`
- `feature/add-branded-type-converter`

### Commit Messages

Write clear, descriptive commit messages:

```
Add ZodSet converter to collections module

- Implements set to array conversion (Convex has no Set type)
- Adds comprehensive tests covering basic, nested, and optional cases
- Registers converter in initializeConverters()
- Documents conversion strategy and location tracking
```

**Format:**

```
<Short summary (50 chars)>

<Detailed explanation>
- <Change 1>
- <Change 2>
- <Change 3>
```

### PR Template Checklist

When creating your pull request, include this checklist:

```markdown
## Description

Brief description of what this PR adds/changes.

## Type of Change

- [ ] New converter type
- [ ] Bug fix in existing converter
- [ ] Documentation improvement
- [ ] Test improvements

## Changes Made

- Added `setConverter` to `collections.ts`
- Registered converter in `index.ts`
- Added comprehensive tests in `__tests__/setConverter.test.ts`
- Updated JSDoc documentation

## Testing

- [ ] Unit tests added and passing
- [ ] Integration tests via `zodToConvex()` passing
- [ ] Edge cases covered (optional, nullable, nested)
- [ ] Parent integration validated (`npm run check:minimal`)

## Code Quality

- [ ] JSDoc documentation complete
- [ ] Architectural directives added where needed
- [ ] TypeScript types explicit
- [ ] No unguarded `any` usage
- [ ] Follows 3-tier linting standards

## Breaking Changes

- [ ] None
- [ ] Yes (describe below)

## Additional Notes

Any additional context, design decisions, or future considerations.
```

### Review Process

**What to Expect:**

1. **Automated Checks** - CI will run tests, linting, and type checking
2. **Code Review** - Maintainers will review your implementation
3. **Feedback** - You may receive requests for changes or clarifications
4. **Approval** - Once approved, your PR will be merged

**Timeline:**

- Initial review: 1-3 business days
- Follow-up reviews: 1-2 business days
- Merge: After approval and passing CI

## Common Patterns

### Using `zodInternals` Helpers

The `zodInternals` utility provides safe access to Zod's internal structure. Always prefer these helpers over direct `._def` access:

```typescript
import { zodInternals } from '../utils/zodInternals.js';

// Good: Use zodInternals helper
const elementType = zodInternals.getArrayElement(schema);

// Avoid: Direct internal access (use only when no helper exists)
const elementType = (schema as any)._def?.element;
```

**Available Helpers:**

- `getTypeName(schema)` - Get Zod type name for type discrimination
- `getArrayElement(schema)` - Extract array element type
- `getUnionOptions(schema)` - Extract union option types
- `getEnumValues(schema)` - Extract enum values
- `getLiteralValue(schema)` - Extract literal value
- `getRecordValueType(schema)` - Extract record value type
- `getTupleItems(schema)` - Extract tuple item types
- `getLazyGetter(schema)` - Extract lazy schema getter
- `getDiscriminatedUnionInfo(schema)` - Extract discriminator key and options

**When to Add New Helpers:**

If you find yourself accessing the same internal property multiple times across converters, consider adding a helper to `zodInternals.ts`:

```typescript
// In src/utils/zodInternals.ts

/**
 * Get set value type from ZodSet schema.
 *
 * Strategy: Use ._def.valueType (no public API available)
 *
 * @param schema - Zod set schema
 * @returns Value type or undefined
 */
export function getSetValueType(
  schema: z.ZodSet<any>
): z.ZodTypeAny | undefined {
  // @architectural-directive: zod-internal-api-access
  return (schema as any)._def?.valueType;
}
```

### Recursive Conversion for Nested Types

When your type contains other Zod schemas (arrays, objects, etc.), use `context.convert()` for recursive conversion:

```typescript
export const setConverter: ZodConverter = (schema, context) => {
  const elementType = zodInternals.getSetValueType(schema);

  if (!elementType) return v.array(v.any());

  // Recursively convert nested type
  const elementValidator = context.convert(
    elementType,
    context.location ? `${context.location}[set:element]` : '[set:element]',
    context.depth + 1  // Always increment depth
  );

  return v.array(elementValidator);
};
```

**Key Points:**

1. **Location Tracking** - Append descriptive suffix (e.g., `[set:element]`, `.fieldName`, `[]`)
2. **Depth Increment** - Always pass `context.depth + 1` to prevent infinite recursion
3. **Fallback** - If nested conversion fails, it will return `v.any()` automatically

### Handling Optional and Default Wrappers

Use the `unwrapZodSchema` utility to handle optional/default wrappers:

```typescript
import { unwrapZodSchema } from '../utils/unwrapZodSchema.js';

export const myConverter: ZodConverter = (schema, context) => {
  // Unwrap optional/default wrappers
  const { unwrapped, isOptional, hasDefault, defaultValue } = unwrapZodSchema(schema);

  // Convert the inner type
  const innerValidator = context.convert(unwrapped, context.location, context.depth + 1);

  // Wrap in optional if needed
  if (isOptional) {
    return v.optional(innerValidator);
  }

  return innerValidator;
};
```

**What `unwrapZodSchema` Handles:**

- `.optional()` wrappers
- `.default(value)` wrappers
- Combined `.optional().default(value)`
- Nested wrappers from `.partial()`

### Fallback to `v.any()` for Errors

Always provide a fallback strategy when extraction fails:

```typescript
export const myConverter: ZodConverter = (schema, context) => {
  // Try to extract nested type
  const nestedType = extractNestedType(schema);

  if (!nestedType || !(nestedType instanceof z.ZodType)) {
    // Extraction failed - fallback to any
    return v.any();
  }

  // Continue with conversion
  return convertNestedType(nestedType);
};
```

**Why Fallback Matters:**

- Prevents runtime errors from breaking the entire conversion
- Allows partial conversion when some types are unsupported
- Provides graceful degradation for edge cases

### Location Tracking for Debugging

The `context.location` field builds a path for error messages and debugging:

```typescript
// Root level: context.location is undefined or ''
context.location = undefined;

// Object field: append field name
context.location = 'user';

// Nested object: append with dot notation
context.location = 'user.profile';

// Array element: append []
context.location = 'users[]';

// Set element: append descriptive suffix
context.location = 'tags[set:element]';

// Record value: append descriptive suffix
context.location = 'metadata[record:value]';
```

**Pattern:**

```typescript
const elementValidator = context.convert(
  elementType,
  context.location ? `${context.location}[suffix]` : '[suffix]',
  context.depth + 1
);
```

## Getting Help

### Where to Ask Questions

- **GitHub Discussions** - General questions, feature requests, design discussions
- **GitHub Issues** - Bug reports, specific problems with converters
- **Pull Request Comments** - Questions about your specific implementation

### How to Report Issues

When reporting a bug or problem with a converter:

1. **Minimal Reproduction** - Provide the smallest Zod schema that demonstrates the issue
2. **Expected Behavior** - What Convex validator you expected
3. **Actual Behavior** - What validator was actually generated
4. **Environment** - Package version, Node version, TypeScript version

**Example:**

```markdown
**Bug:** ZodSet converter returns v.any() for nested objects

**Reproduction:**
const schema = z.set(z.object({ id: z.string() }));
const validator = zodToConvex(schema);

**Expected:**
v.array(v.object({ id: v.string() }))

**Actual:**
v.array(v.any())

**Environment:**
- @libar-dev/zod-convex-core: 0.1.0
- Node: 20.10.0
- TypeScript: 5.5.4
```

### Package Documentation

- **[README.md](./README.md)** - Package overview, usage examples, API reference
- **[/docs/adr/](./docs/adr/)** - Architectural Decision Records for design choices
- **[/src/converters/](./src/converters/)** - Source code with detailed JSDoc comments

### Contact Information

- **GitHub Issues**: https://github.com/libar-ai/libar-ai/issues
- **GitHub Discussions**: https://github.com/libar-ai/libar-ai/discussions

---

## Quick Reference: Complete Workflow

Here's the complete workflow from start to finish:

```bash
# 1. Create branch
git checkout -b feature/add-set-converter

# 2. Add converter to appropriate module
vim src/converters/collections.ts
# (implement setConverter)

# 3. Register converter
vim src/converters/index.ts
# (add to initializeConverters)

# 4. Write tests
vim __tests__/setConverter.test.ts
# (implement comprehensive tests)

# 5. Run tests
npm test
# Expected: All tests pass

# 6. Build package
npm run build
# Expected: No errors

# 7. Type check
npm run typecheck
# Expected: No errors

# 8. Verify parent integration
cd ../..
npm run build:packages
npm run generate:validators  # Should show 0 changes
npm run check:minimal
# Expected: No errors

# 9. Commit changes
git add .
git commit -m "Add ZodSet converter to collections module"

# 10. Push and create PR
git push origin feature/add-set-converter
gh pr create --title "Add ZodSet converter" --body "..."
```

---

Thank you for contributing to `@libar-dev/zod-convex-core`! Your work helps make Zod v4 and Convex integration better for everyone.
