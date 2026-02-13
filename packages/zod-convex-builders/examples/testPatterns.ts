/**
 * Test Patterns for Return Validators
 *
 * Comprehensive examples of testing Convex functions with return validators.
 * Shows strategies for handling VObject types, nullable returns, pagination,
 * and discriminated unions.
 *
 * @packageDocumentation
 */

import { convexTest } from 'convex-test';
import { describe, it, expect, fail } from 'vitest';
import {
  unwrapForTest,
  unwrapAsyncForTest,
  isNonNull,
  extractPage,
  isDiscriminatedAs,
} from '@libar-dev/zod-convex-builders/testUtils';
import type { Id } from './_generated/dataModel';

// =============================================================================
// Pattern 1: Simple Return Type (Non-Nullable)
// =============================================================================

describe('Pattern 1: Simple Return Types', () => {
  type CreateResult = {
    id: Id<'users'>;
    success: boolean;
  };

  it('using type annotation (recommended)', async () => {
    const t = convexTest(schema);

    // Type annotation is the simplest approach
    const result = (await t.mutation(api.users.create, {
      name: 'John',
    })) as CreateResult;

    expect(result.id).toBeDefined();
    expect(result.success).toBe(true);
  });

  it('using unwrap helper', async () => {
    const t = convexTest(schema);

    // Unwrap helper when type is imported from elsewhere
    const result = unwrapForTest<CreateResult>(
      await t.mutation(api.users.create, { name: 'Jane' })
    );

    expect(result.id).toBeDefined();
    expect(result.success).toBe(true);
  });

  it('using async unwrap helper', async () => {
    const t = convexTest(schema);

    // Async version combines await + unwrap
    const result = await unwrapAsyncForTest<CreateResult>(
      t.mutation(api.users.create, { name: 'Bob' })
    );

    expect(result.id).toBeDefined();
    expect(result.success).toBe(true);
  });
});

// =============================================================================
// Pattern 2: Nullable Returns (T | null)
// =============================================================================

describe('Pattern 2: Nullable Returns', () => {
  type UserDoc = {
    _id: Id<'users'>;
    name: string;
    email: string;
  };

  it('using isNonNull type guard (recommended)', async () => {
    const t = convexTest(schema);

    const result = await t.query(api.users.findByEmail, {
      email: 'john@example.com',
    });

    // Type guard narrows type from UserDoc | null to UserDoc
    if (isNonNull(result)) {
      const user = result as UserDoc;
      expect(user.name).toBe('John Doe');
      expect(user.email).toBe('john@example.com');
    } else {
      fail('Expected user to be found');
    }
  });

  it('using direct null check', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.users.findByEmail, {
      email: 'missing@example.com',
    })) as UserDoc | null;

    // Direct null check
    expect(result).toBeNull();
  });

  it('asserting non-null when you know it exists', async () => {
    const t = convexTest(schema);

    // Create user first
    await t.mutation(api.users.create, {
      name: 'Test User',
      email: 'test@example.com',
    });

    // Query and assert
    const result = await t.query(api.users.findByEmail, {
      email: 'test@example.com',
    });

    expect(result).not.toBeNull();
    const user = result as UserDoc; // Safe assertion
    expect(user.name).toBe('Test User');
  });
});

// =============================================================================
// Pattern 3: Paginated Results
// =============================================================================

describe('Pattern 3: Paginated Results', () => {
  type DocumentDoc = {
    _id: Id<'documents'>;
    title: string;
    content: string;
  };

  type PaginatedResult = {
    page: DocumentDoc[];
    isDone: boolean;
    continueCursor: string | null;
  };

  it('asserting full pagination structure', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.documents.list, {
      paginationOpts: { numItems: 10 },
    })) as PaginatedResult;

    // Assert structure
    expect(result.page).toBeInstanceOf(Array);
    expect(result.isDone).toBeTypeOf('boolean');
    expect(result.continueCursor).toSatisfy(
      (val: unknown) => typeof val === 'string' || val === null
    );

    // Assert content
    expect(result.page.length).toBeLessThanOrEqual(10);
    if (result.page.length > 0) {
      expect(result.page[0].title).toBeTypeOf('string');
    }
  });

  it('using extractPage helper (recommended)', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.documents.list, {
      paginationOpts: { numItems: 5 },
    })) as PaginatedResult;

    // Extract page for easier assertions
    const documents = extractPage(result);

    expect(documents).toHaveLength(5);
    expect(documents[0].title).toBeDefined();
    expect(documents[0].content).toBeDefined();
  });

  it('testing pagination continuation', async () => {
    const t = convexTest(schema);

    // First page
    const page1 = (await t.query(api.documents.list, {
      paginationOpts: { numItems: 3 },
    })) as PaginatedResult;

    expect(page1.page).toHaveLength(3);
    expect(page1.isDone).toBe(false);
    expect(page1.continueCursor).not.toBeNull();

    // Second page
    const page2 = (await t.query(api.documents.list, {
      paginationOpts: {
        numItems: 3,
        cursor: page1.continueCursor!,
      },
    })) as PaginatedResult;

    expect(page2.page).toHaveLength(3);
    // Verify different documents
    expect(page2.page[0]._id).not.toBe(page1.page[0]._id);
  });

  it('testing empty pagination', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.documents.list, {
      paginationOpts: { numItems: 10 },
    })) as PaginatedResult;

    if (result.page.length === 0) {
      expect(result.isDone).toBe(true);
      expect(result.continueCursor).toBeNull();
    }
  });
});

// =============================================================================
// Pattern 4: Discriminated Unions (Success/Error)
// =============================================================================

describe('Pattern 4: Discriminated Unions', () => {
  type SuccessResult = {
    success: true;
    data: { processedCount: number };
  };

  type ErrorResult = {
    success: false;
    error: string;
    code: 'VALIDATION_ERROR' | 'NETWORK_ERROR';
  };

  type ProcessResult = SuccessResult | ErrorResult;

  it('using isDiscriminatedAs (recommended)', async () => {
    const t = convexTest(schema);

    const result = (await t.action(api.external.processData, {
      data: 'valid data',
    })) as ProcessResult;

    // Type guard narrows union to specific branch
    if (isDiscriminatedAs(result, 'success', true)) {
      // TypeScript knows this is SuccessResult
      expect(result.data.processedCount).toBeGreaterThan(0);
    } else {
      fail(`Expected success, got error: ${result.error}`);
    }
  });

  it('handling error case', async () => {
    const t = convexTest(schema);

    const result = (await t.action(api.external.processData, {
      data: 'invalid',
    })) as ProcessResult;

    if (isDiscriminatedAs(result, 'success', false)) {
      // TypeScript knows this is ErrorResult
      expect(result.error).toBeDefined();
      expect(['VALIDATION_ERROR', 'NETWORK_ERROR']).toContain(result.code);
    } else {
      fail('Expected error result');
    }
  });

  it('testing both branches', async () => {
    const t = convexTest(schema);

    // Success case
    const successResult = (await t.action(api.external.processData, {
      data: 'valid',
    })) as ProcessResult;

    expect(successResult.success).toBe(true);
    if (successResult.success) {
      expect(successResult.data).toBeDefined();
    }

    // Error case
    const errorResult = (await t.action(api.external.processData, {
      data: 'invalid',
    })) as ProcessResult;

    expect(errorResult.success).toBe(false);
    if (!errorResult.success) {
      expect(errorResult.error).toContain('validation');
    }
  });
});

// =============================================================================
// Pattern 5: Complex Nested Types
// =============================================================================

describe('Pattern 5: Complex Nested Types', () => {
  type AnalyticsReport = {
    summary: {
      totalUsers: number;
      activeUsers: number;
      growthRate: number;
    };
    breakdown: Array<{
      date: string;
      metrics: {
        signups: number;
        churn: number;
      };
    }>;
    metadata: {
      generatedAt: number;
      version: string;
    };
  };

  it('asserting nested structure', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.analytics.getReport, {
      period: '30d',
    })) as AnalyticsReport;

    // Assert top-level structure
    expect(result.summary).toBeDefined();
    expect(result.breakdown).toBeInstanceOf(Array);
    expect(result.metadata).toBeDefined();

    // Assert nested properties
    expect(result.summary.totalUsers).toBeTypeOf('number');
    expect(result.summary.activeUsers).toBeLessThanOrEqual(
      result.summary.totalUsers
    );
    expect(result.summary.growthRate).toBeTypeOf('number');

    // Assert array elements
    if (result.breakdown.length > 0) {
      const firstDay = result.breakdown[0];
      expect(firstDay.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(firstDay.metrics.signups).toBeGreaterThanOrEqual(0);
      expect(firstDay.metrics.churn).toBeGreaterThanOrEqual(0);
    }

    // Assert metadata
    expect(result.metadata.generatedAt).toBeGreaterThan(0);
    expect(result.metadata.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('using destructuring for nested assertions', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.analytics.getReport, {
      period: '7d',
    })) as AnalyticsReport;

    // Destructure for cleaner assertions
    const { summary, breakdown, metadata } = result;

    expect(summary.totalUsers).toBeGreaterThan(0);
    expect(breakdown).toHaveLength(7); // 7 days
    expect(metadata.version).toBe('1.0.0');

    // Assert each day in breakdown
    breakdown.forEach(day => {
      expect(day.date).toBeDefined();
      expect(day.metrics.signups + day.metrics.churn).toBeGreaterThanOrEqual(0);
    });
  });
});

// =============================================================================
// Pattern 6: Array Returns
// =============================================================================

describe('Pattern 6: Array Returns', () => {
  type Tag = {
    id: Id<'tags'>;
    name: string;
    count: number;
  };

  it('asserting array structure', async () => {
    const t = convexTest(schema);

    const result = (await t.query(api.tags.list, {})) as Tag[];

    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(5);

    // Assert each element
    result.forEach(tag => {
      expect(tag.id).toBeDefined();
      expect(tag.name).toBeTypeOf('string');
      expect(tag.count).toBeGreaterThanOrEqual(0);
    });
  });

  it('testing array methods', async () => {
    const t = convexTest(schema);

    const tags = (await t.query(api.tags.list, {})) as Tag[];

    // Array methods work as expected
    const tagNames = tags.map(t => t.name);
    expect(tagNames).toContain('Technology');

    const popularTags = tags.filter(t => t.count > 10);
    expect(popularTags.length).toBeGreaterThan(0);

    const firstTag = tags.find(t => t.name === 'Technology');
    expect(firstTag).toBeDefined();
    expect(firstTag?.count).toBeGreaterThan(0);
  });
});

// =============================================================================
// Pattern 7: Optional Fields
// =============================================================================

describe('Pattern 7: Optional Fields', () => {
  type UserProfile = {
    userId: Id<'users'>;
    name: string;
    bio?: string;
    avatar?: string;
    socialLinks?: {
      twitter?: string;
      github?: string;
    };
  };

  it('asserting optional fields presence', async () => {
    const t = convexTest(schema);

    const profile = (await t.query(api.users.getProfile, {
      userId: 'user123' as Id<'users'>,
    })) as UserProfile;

    // Required fields
    expect(profile.userId).toBeDefined();
    expect(profile.name).toBeDefined();

    // Optional fields - conditional assertions
    if (profile.bio) {
      expect(profile.bio).toBeTypeOf('string');
      expect(profile.bio.length).toBeGreaterThan(0);
    }

    if (profile.avatar) {
      expect(profile.avatar).toMatch(/^https?:\/\//);
    }

    if (profile.socialLinks) {
      if (profile.socialLinks.twitter) {
        expect(profile.socialLinks.twitter).toMatch(/^@\w+$/);
      }
      if (profile.socialLinks.github) {
        expect(profile.socialLinks.github).toMatch(/^https:\/\/github\.com\//);
      }
    }
  });

  it('asserting optional fields absence', async () => {
    const t = convexTest(schema);

    const profile = (await t.query(api.users.getProfile, {
      userId: 'minimal-user' as Id<'users'>,
    })) as UserProfile;

    // Assert optionals are undefined
    expect(profile.bio).toBeUndefined();
    expect(profile.avatar).toBeUndefined();
    expect(profile.socialLinks).toBeUndefined();
  });
});

// =============================================================================
// Key Testing Strategies
// =============================================================================

/*

1. SIMPLE TYPES:
   - Use type annotation: `as ResultType`
   - Or unwrapForTest<ResultType>(...)

2. NULLABLE TYPES:
   - Use isNonNull() type guard
   - Or direct null check

3. PAGINATED RESULTS:
   - Use extractPage() helper
   - Assert pagination metadata separately

4. DISCRIMINATED UNIONS:
   - Use isDiscriminatedAs() type guard
   - Test both branches separately

5. COMPLEX NESTED:
   - Destructure for clarity
   - Assert layers separately

6. ARRAYS:
   - Use Array.isArray()
   - Test with map/filter/find

7. OPTIONAL FIELDS:
   - Conditional assertions
   - Test presence AND absence

REMEMBER:
- These are TEST-ONLY utilities
- Runtime validation still active
- TypeScript limitations workaround
- VObject types are correct Convex behavior

*/
