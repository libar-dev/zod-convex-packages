/**
 * @libar-dev/zod-convex-core - Complex ID Validator Tests
 *
 * Tests zodToConvex() handling of zid() ID validators in various combinations:
 * multiple IDs per schema, optional/nullable IDs, arrays of IDs, and nested IDs.
 */

import { zid } from '@libar-dev/zod-convex-ids';
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/index';

/**
 * Domain-Agnostic Schemas for ID Validator Testing
 */

// User Management with Multiple IDs
const UserCreatedEventSchema = z
  .object({
    eventType: z.literal('user.created'),
    userId: zid('users'),
    organizationId: zid('organizations'),
    role: z.enum(['admin', 'member', 'guest']),
    metadata: z.object({
      source: z.string(),
      ipAddress: z.string().optional(),
    }),
  })
  .strict();

// Comment with Array of IDs and Optional ID
const CommentCreatedEventSchema = z
  .object({
    eventType: z.literal('comment.created'),
    commentId: zid('comments'),
    postId: zid('posts'),
    authorId: zid('users'),
    parentCommentId: zid('comments').optional(),
    mentions: z.array(zid('users')),
  })
  .strict();

// Order with Nested Array Containing IDs
const OrderPlacedEventSchema = z
  .object({
    eventType: z.literal('order.placed'),
    orderId: zid('orders'),
    customerId: zid('customers'),
    items: z.array(
      z.object({
        productId: zid('products'),
        quantity: z.number(),
        pricePerUnit: z.number(),
      })
    ),
    totalAmount: z.number(),
    status: z.enum(['pending', 'processing', 'completed', 'cancelled']),
  })
  .strict();

// Refund with Multiple Related IDs
const RefundIssuedEventSchema = z
  .object({
    eventType: z.literal('refund.issued'),
    refundId: zid('refunds'),
    paymentId: zid('payments'),
    orderId: zid('orders'),
    amount: z.number(),
    reason: z.string(),
    approvedBy: zid('users'),
  })
  .strict();

/**
 * ID Validator Combination Tests
 */
describe('@libar-dev/zod-convex-core - Complex ID Validator Combinations', () => {
  it('should handle individual schemas with zid() validators', () => {
    // Test representative schemas with ID validators
    const schemas = [
      UserCreatedEventSchema, // Multiple IDs
      CommentCreatedEventSchema, // Array of IDs + optional ID
      OrderPlacedEventSchema, // Nested array with IDs
      RefundIssuedEventSchema, // Multiple related IDs
    ];

    for (const schema of schemas) {
      const validator = zodToConvex(schema);
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
    }
  });

  it('should handle zid() ID validators correctly', () => {
    // Verify individual ID validators work
    const idSchemas = [
      z.object({ userId: zid('users') }),
      z.object({ organizationId: zid('organizations') }),
      z.object({ postId: zid('posts') }),
      z.object({
        postId: zid('posts'),
        authorId: zid('users'),
        commentId: zid('comments'),
      }),
    ];

    for (const schema of idSchemas) {
      const validator = zodToConvex(schema);
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
    }
  });

  it('should handle optional and nullable ID fields correctly', () => {
    const optionalIdSchema = z.object({
      requiredId: zid('users'),
      optionalId: zid('users').optional(),
      nullableId: zid('users').nullable(),
      bothId: zid('users').optional().nullable(),
    });

    const validator = zodToConvex(optionalIdSchema);
    expect(validator).toBeDefined();
    expect(validator).toHaveProperty('isConvexValidator', true);
  });
});
