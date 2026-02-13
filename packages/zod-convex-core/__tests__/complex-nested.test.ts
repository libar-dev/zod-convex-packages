/**
 * @libar-dev/zod-convex-core - Complex Nested Structure Tests
 *
 * Tests zodToConvex() handling of deeply nested structures, nested arrays,
 * optional nested objects, and complex metadata patterns.
 */

import { zid } from '@libar-dev/zod-convex-ids';
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/index';

/**
 * Domain-Agnostic Schemas for Nested Structure Testing
 */

// User Management with Nested Metadata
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

// Media with Optional Nested Metadata
const MediaUploadedEventSchema = z
  .object({
    eventType: z.literal('media.uploaded'),
    mediaId: zid('media'),
    uploadedBy: zid('users'),
    mimeType: z.string(),
    sizeBytes: z.number(),
    metadata: z
      .object({
        width: z.number().optional(),
        height: z.number().optional(),
        duration: z.number().optional(),
      })
      .strict(),
  })
  .strict();

// Order with Nested Array of Objects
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

// Comment with Array of IDs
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

// Team with Array of Member IDs
const TeamCreatedEventSchema = z
  .object({
    eventType: z.literal('team.created'),
    teamId: zid('teams'),
    organizationId: zid('organizations'),
    createdBy: zid('users'),
    members: z.array(zid('users')),
  })
  .strict();

// Document Sharing with Array of User IDs
const DocumentSharedEventSchema = z
  .object({
    eventType: z.literal('document.shared'),
    documentId: zid('documents'),
    sharedBy: zid('users'),
    sharedWith: z.array(zid('users')),
    permission: z.enum(['view', 'edit', 'admin']),
  })
  .strict();

/**
 * Nested Structure Tests
 */
describe('@libar-dev/zod-convex-core - Complex Nested Structure Conversion', () => {
  it('should handle nested metadata schemas with complex structures', () => {
    // Test schemas with complex nested structures
    const complexSchemas = [
      UserCreatedEventSchema, // Nested metadata object
      MediaUploadedEventSchema, // Nested optional metadata
      OrderPlacedEventSchema, // Array of nested objects with IDs
    ];

    for (const schema of complexSchemas) {
      const validator = zodToConvex(schema);
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      expect(validator).toHaveProperty('kind', 'object');
      expect(validator.fields).toBeDefined();
    }
  });

  it('should handle array validators with union ID types', () => {
    // Test schemas with complex array structures
    const arraySchemas = [
      CommentCreatedEventSchema, // Array of user IDs (mentions)
      OrderPlacedEventSchema, // Array of objects with product IDs
      TeamCreatedEventSchema, // Array of member IDs
      DocumentSharedEventSchema, // Array of user IDs (sharedWith)
    ];

    for (const schema of arraySchemas) {
      const validator = zodToConvex(schema);
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      expect(validator).toHaveProperty('kind', 'object');
      expect(validator.fields).toBeDefined();
    }
  });

  it('should handle nested arrays of objects with IDs', () => {
    const nestedArraySchema = z.object({
      orderId: zid('orders'),
      items: z.array(
        z.object({
          productId: zid('products'),
          vendorId: zid('vendors'),
          quantity: z.number(),
          metadata: z
            .object({
              sku: z.string(),
              variant: z.string().optional(),
            })
            .optional(),
        })
      ),
    });

    const validator = zodToConvex(nestedArraySchema);
    expect(validator).toBeDefined();
    expect(validator).toHaveProperty('isConvexValidator', true);
    expect(validator).toHaveProperty('kind', 'object');
    expect(validator.fields).toBeDefined();
    expect(validator.fields.items).toHaveProperty('kind', 'array');
  });

  it('should handle z.record() for dynamic metadata', () => {
    const recordSchema = z.object({
      eventType: z.string(),
      metadata: z.record(z.unknown()),
      variables: z.record(z.string()),
    });

    const validator = zodToConvex(recordSchema);
    expect(validator).toBeDefined();
    expect(validator).toHaveProperty('isConvexValidator', true);
    expect(validator).toHaveProperty('kind', 'object');
    expect(validator.fields.metadata).toHaveProperty('kind', 'record');
    expect(validator.fields.variables).toHaveProperty('kind', 'record');
    expect(validator.fields.eventType).toHaveProperty('kind', 'string');
  });

  it('should handle deeply nested optional structures', () => {
    const deeplyNestedSchema = z.object({
      level1: z.object({
        level2: z
          .object({
            level3: z
              .object({
                userId: zid('users').optional(),
                metadata: z.record(z.string()).optional(),
              })
              .optional(),
          })
          .optional(),
      }),
    });

    const validator = zodToConvex(deeplyNestedSchema);
    expect(validator).toBeDefined();
    expect(validator).toHaveProperty('isConvexValidator', true);
    expect(validator).toHaveProperty('kind', 'object');
    expect(validator.fields.level1).toHaveProperty('kind', 'object');
  });
});
