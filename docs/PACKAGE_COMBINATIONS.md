# Package Combinations Guide

This guide helps you choose the right combination of @libar-dev/zod-convex packages for your use case.

## Quick Decision Matrix

| Use Case | Packages | Memory | Complexity |
|----------|----------|--------|------------|
| Prototyping | `core` | 55-62 MB | Low |
| Simple production | `core` + `gen` | 10-15 MB | Medium |
| With ID references | `core` + `ids` | 55-62 MB | Low |
| With ID refs + optimization | `core` + `ids` + `gen` | 10-15 MB | Medium |
| With Date encoding | `core` + `codecs` | 55-62 MB | Low |
| Full-featured app | `builders` + `gen` + `ids` | 10-15 MB | Medium |
| Enterprise with auth | `builders` + `gen` + `ids` + `tables` | 10-15 MB | Higher |

## Combination Details

### 1. Core Only (Prototyping)

**Best for:** Learning, prototyping, small projects

```bash
npm install @libar-dev/zod-convex-core zod@^4
```

**What you get:**
- `zodToConvex()` - Convert Zod schemas to Convex validators
- `zodToConvexFields()` - Convert to PropertyValidators
- Basic type utilities

**Limitations:**
- Runtime Zod (~55-62 MB memory)
- No build-time optimization
- No ID type tracking

```typescript
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { z } from 'zod';

const schema = z.object({ name: z.string() }).strict();
const validator = zodToConvex(schema);
```

---

### 2. Core + IDs (Type-Safe References)

**Best for:** Apps with table relationships

```bash
npm install @libar-dev/zod-convex-core @libar-dev/zod-convex-ids zod@^4
```

**What you get:**
- Everything from `core`
- `zid()` - Type-safe ID validators with table name tracking
- `createIdValidators()` - Factory for reusable ID validators
- Compile-time table name validation

```typescript
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { zid, createIdValidators } from '@libar-dev/zod-convex-ids';
import { z } from 'zod';

const ids = createIdValidators({
  user: 'users',
  post: 'posts',
} as const);

const CommentSchema = z.object({
  content: z.string(),
  authorId: ids.userId(),    // Type: Id<'users'>
  postId: ids.postId(),      // Type: Id<'posts'>
}).strict();
```

---

### 3. Core + Gen (Production Optimization)

**Best for:** Production apps needing memory optimization

```bash
# Runtime
npm install @libar-dev/zod-convex-core zod@^4

# Build-time
npm install -D @libar-dev/zod-convex-gen tsx
```

**What you get:**
- Type definitions from `core`
- Build-time validator generation (90% memory reduction)
- Watch mode for development
- Pre-composed validators (arrays, records, optional)

**Memory impact:** 55-62 MB → 10-15 MB

```typescript
// Define once (src/table-schemas/users.ts)
export const UsersTableSchema = z.object({...}).strict();
export type User = z.infer<typeof UsersTableSchema>;

// Generate (build-time)
// npx zod-convex-gen

// Use generated (zero runtime Zod)
import { usersFields } from './generatedValidators/users';
export const createUser = mutation({ args: usersFields, ... });
```

---

### 4. Core + IDs + Gen (Production with References)

**Best for:** Production apps with table relationships

```bash
# Runtime
npm install @libar-dev/zod-convex-core @libar-dev/zod-convex-ids zod@^4

# Build-time
npm install -D @libar-dev/zod-convex-gen tsx
```

**What you get:**
- Type-safe ID references
- Build-time optimization
- Generated validators include ID fields correctly typed

```typescript
// src/table-schemas/posts.ts
import { zid } from '@libar-dev/zod-convex-ids';

export const PostsTableSchema = z.object({
  title: z.string(),
  authorId: zid('users'),  // Generates: v.id('users')
}).strict();
export type Post = z.infer<typeof PostsTableSchema>;
```

---

### 5. Core + Codecs (Date/Custom Type Encoding)

**Best for:** Apps needing JavaScript Date objects or custom types

```bash
npm install @libar-dev/zod-convex-core @libar-dev/zod-convex-codecs zod@^4
```

**What you get:**
- Everything from `core`
- `convexCodec()` - Bidirectional encoding/decoding
- `toConvexJS()` - Encode JavaScript values for Convex
- `fromConvexJS()` - Decode Convex values to JavaScript
- Automatic Date ↔ number conversion

```typescript
import { convexCodec, toConvexJS, fromConvexJS } from '@libar-dev/zod-convex-codecs';
import { z } from 'zod';

const EventSchema = z.object({
  name: z.string(),
  date: z.date(),  // JavaScript Date
}).strict();

const codec = convexCodec(EventSchema);

// Encode for storage
const encoded = toConvexJS(EventSchema, {
  name: 'Meeting',
  date: new Date('2024-01-01'),  // → { name: 'Meeting', date: 1704067200000 }
});

// Decode from storage
const decoded = fromConvexJS(encoded, EventSchema);
// decoded.date is a Date object
```

---

### 6. Builders + Gen (Full-Featured)

**Best for:** Apps with authentication requirements

```bash
# Runtime
npm install @libar-dev/zod-convex-builders zod@^4

# Build-time
npm install -D @libar-dev/zod-convex-gen tsx
```

**What you get:**
- Authentication-aware function wrappers
- HTTP endpoint builders with CORS
- Zero-cast integration
- 90% memory reduction
- Return type validation

**Note:** `builders` automatically includes `core` and `codecs` as dependencies.

```typescript
import { createAuthWrappers } from '@libar-dev/zod-convex-builders';

const { zAuthenticatedQuery, zAuthenticatedMutation } = createAuthWrappers(
  { getUser: async (ctx, token) => { /* ... */ } },
  { query, mutation, action }
);
```

---

### 7. Builders + Gen + IDs (Recommended Full Stack)

**Best for:** Most production applications

```bash
# Runtime
npm install @libar-dev/zod-convex-builders @libar-dev/zod-convex-ids zod@^4

# Build-time
npm install -D @libar-dev/zod-convex-gen tsx
```

**What you get:**
- Everything from `builders`
- Type-safe ID validators
- Build-time optimization
- Authentication wrappers
- HTTP endpoint builders

This is the **recommended combination** for most production applications.

---

### 8. All Packages (Maximum Features)

**Best for:** Complex enterprise applications

```bash
# Runtime
npm install @libar-dev/zod-convex-builders @libar-dev/zod-convex-ids @libar-dev/zod-convex-tables zod@^4

# Build-time
npm install -D @libar-dev/zod-convex-gen tsx
```

**Additional from `tables`:**
- `zodTable()` - Table definition with schema picking
- `zodDoc()` / `zodDocOrNull()` - Document schema helpers
- `safePick()` / `safeOmit()` - Type-safe schema utilities

---

## Package Dependencies

Understanding what each package includes:

```
@libar-dev/zod-convex-builders
├── @libar-dev/zod-convex-core (included)
└── @libar-dev/zod-convex-codecs (included)

@libar-dev/zod-convex-tables
├── @libar-dev/zod-convex-core (included)
└── @libar-dev/zod-convex-ids (included)

@libar-dev/zod-convex-codecs
└── @libar-dev/zod-convex-core (included)

@libar-dev/zod-convex-core
└── @libar-dev/zod-convex-ids (included)
```

**Implication:** If you install `builders`, you don't need to separately install `core` or `codecs`.

---

## Memory Impact Summary

| Configuration | Approximate Bundle Size |
|---------------|------------------------|
| Any package without `gen` | 55-62 MB |
| Any package with `gen` | 10-15 MB |

The memory difference is due to Zod being present at runtime vs. only at build-time.

---

## Peer Dependencies

All packages require:
- `zod` ^4.1.0
- `convex` >=1.30.0 <2.0.0

Install with any combination:
```bash
npm install <packages> zod@^4
```

---

## Upgrade Path

### From Prototyping to Production

1. Add generator:
   ```bash
   npm install -D @libar-dev/zod-convex-gen tsx
   ```

2. Move schemas to `src/table-schemas/`

3. Add type aliases to schemas:
   ```typescript
   export type MyType = z.infer<typeof MySchema>;
   ```

4. Generate:
   ```bash
   npx zod-convex-gen
   ```

5. Update imports to use generated validators

### Adding Authentication

1. Install builders:
   ```bash
   npm install @libar-dev/zod-convex-builders
   ```

2. Create auth configuration (see [Getting Started](./GETTING_STARTED.md#journey-3-full-featured-application))

3. Replace direct `query`/`mutation` with auth wrappers
