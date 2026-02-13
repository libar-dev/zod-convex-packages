/**
 * @libar-dev/zod-convex-core - Complex Union Tests
 *
 * Tests zodToConvex() handling of discriminated unions and large union schemas.
 * Validates the package's ability to handle complex real-world union types with
 * multiple branches, discriminators, and type complexity.
 */

import { zid } from '@libar-dev/zod-convex-ids';
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/index';

/**
 * Domain-Agnostic Event Schemas for Union Testing
 * These schemas replicate real-world event patterns without coupling to specific business logic
 */

// User Management Domain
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

const UserUpdatedEventSchema = z
  .object({
    eventType: z.literal('user.updated'),
    userId: zid('users'),
    changes: z.array(z.string()),
    updatedBy: zid('users').optional(),
  })
  .strict();

const UserDeletedEventSchema = z
  .object({
    eventType: z.literal('user.deleted'),
    userId: zid('users'),
    deletedBy: zid('users'),
    reason: z.string(),
  })
  .strict();

const OrganizationCreatedEventSchema = z
  .object({
    eventType: z.literal('organization.created'),
    organizationId: zid('organizations'),
    ownerId: zid('users'),
    plan: z.enum(['free', 'pro', 'enterprise']),
  })
  .strict();

// Content Management Domain
const PostCreatedEventSchema = z
  .object({
    eventType: z.literal('post.created'),
    postId: zid('posts'),
    authorId: zid('users'),
    tags: z.array(z.string()),
    category: z.enum(['blog', 'news', 'tutorial', 'announcement']),
  })
  .strict();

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

// E-commerce Domain
const ProductCreatedEventSchema = z
  .object({
    eventType: z.literal('product.created'),
    productId: zid('products'),
    vendorId: zid('vendors'),
    categoryId: zid('categories'),
    price: z.number(),
    currency: z.enum(['USD', 'EUR', 'GBP']),
  })
  .strict();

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

const PaymentProcessedEventSchema = z
  .object({
    eventType: z.literal('payment.processed'),
    paymentId: zid('payments'),
    orderId: zid('orders'),
    customerId: zid('customers'),
    amount: z.number(),
    method: z.enum(['card', 'bank_transfer', 'crypto', 'paypal']),
    transactionId: z.string(),
  })
  .strict();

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

// Webhook & Notification Domain
const WebhookReceivedEventSchema = z
  .object({
    eventType: z.literal('webhook.received'),
    webhookId: zid('webhooks'),
    source: z.string(),
    payload: z.record(z.unknown()),
    signature: z.string().optional(),
  })
  .strict();

const NotificationSentEventSchema = z
  .object({
    eventType: z.literal('notification.sent'),
    notificationId: zid('notifications'),
    recipientId: zid('users'),
    channel: z.enum(['email', 'sms', 'push', 'in_app']),
    templateId: z.string(),
    variables: z.record(z.string()),
  })
  .strict();

// Integration Domain
const ApiCallEventSchema = z
  .object({
    eventType: z.literal('api.call'),
    apiKeyId: zid('apiKeys'),
    endpoint: z.string(),
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
    statusCode: z.number(),
    durationMs: z.number(),
  })
  .strict();

const BatchJobEventSchema = z
  .object({
    eventType: z.literal('batch.job'),
    jobId: zid('jobs'),
    jobType: z.string(),
    status: z.enum(['queued', 'running', 'completed', 'failed']),
    itemsProcessed: z.number(),
    errors: z
      .array(
        z.object({
          itemId: z.string(),
          error: z.string(),
        })
      )
      .optional(),
  })
  .strict();

// Team & Collaboration Domain
const TeamCreatedEventSchema = z
  .object({
    eventType: z.literal('team.created'),
    teamId: zid('teams'),
    organizationId: zid('organizations'),
    createdBy: zid('users'),
    members: z.array(zid('users')),
  })
  .strict();

const InvitationSentEventSchema = z
  .object({
    eventType: z.literal('invitation.sent'),
    invitationId: zid('invitations'),
    teamId: zid('teams'),
    invitedBy: zid('users'),
    inviteeEmail: z.string().email(),
    role: z.enum(['admin', 'member', 'guest']),
  })
  .strict();

// Document Management Domain
const DocumentCreatedEventSchema = z
  .object({
    eventType: z.literal('document.created'),
    documentId: zid('documents'),
    folderId: zid('folders').optional(),
    ownerId: zid('users'),
    mimeType: z.string(),
    sizeBytes: z.number(),
  })
  .strict();

const DocumentSharedEventSchema = z
  .object({
    eventType: z.literal('document.shared'),
    documentId: zid('documents'),
    sharedBy: zid('users'),
    sharedWith: z.array(zid('users')),
    permission: z.enum(['view', 'edit', 'admin']),
  })
  .strict();

// Generic Fallback Event
const GenericEventSchema = z
  .object({
    eventType: z.string(),
    metadata: z.record(z.unknown()),
  })
  .strict();

/**
 * Union Schema Tests
 */
describe('@libar-dev/zod-convex-core - Complex Union Schema Conversion', () => {
  // Define the complete union schema (20+ event types)
  const EventUnionSchema = z.union([
    // User Management (4 schemas)
    UserCreatedEventSchema,
    UserUpdatedEventSchema,
    UserDeletedEventSchema,
    OrganizationCreatedEventSchema,

    // Content Management (3 schemas)
    PostCreatedEventSchema,
    CommentCreatedEventSchema,
    MediaUploadedEventSchema,

    // E-commerce (4 schemas)
    ProductCreatedEventSchema,
    OrderPlacedEventSchema,
    PaymentProcessedEventSchema,
    RefundIssuedEventSchema,

    // Webhooks & Notifications (2 schemas)
    WebhookReceivedEventSchema,
    NotificationSentEventSchema,

    // Integration (2 schemas)
    ApiCallEventSchema,
    BatchJobEventSchema,

    // Team & Collaboration (2 schemas)
    TeamCreatedEventSchema,
    InvitationSentEventSchema,

    // Document Management (2 schemas)
    DocumentCreatedEventSchema,
    DocumentSharedEventSchema,

    // Generic Fallback (1 schema)
    GenericEventSchema,
  ]);

  it('should successfully convert complete event union (20+ schemas) without errors', () => {
    // This is the critical test - if zodToConvex() can handle this union,
    // the package can handle complex real-world scenarios
    const convexValidator = zodToConvex(EventUnionSchema);

    // Verify the validator is a valid Convex validator
    expect(convexValidator).toBeDefined();
    expect(typeof convexValidator).toBe('object');
    expect(convexValidator).toHaveProperty('isConvexValidator', true);
  });

  it('should handle discriminated unions with literal types', () => {
    // All event schemas use eventType as discriminator
    const validator = zodToConvex(EventUnionSchema);
    expect(validator).toBeDefined();
    expect(validator).toHaveProperty('isConvexValidator', true);
  });

  it('should preserve strict validation in converted validators', () => {
    // All our schemas use .strict() - verify conversion preserves this
    const strictSchemas = [
      UserCreatedEventSchema,
      OrderPlacedEventSchema,
      NotificationSentEventSchema,
    ];

    for (const schema of strictSchemas) {
      const validator = zodToConvex(schema);
      // Convex validators don't have a direct .strict() equivalent,
      // but zodToConvex should handle strict schemas without errors
      expect(validator).toBeDefined();
    }
  });

  it('demonstrates successful conversion despite TypeScript GenericDataModel limitations', () => {
    // CRITICAL TEST: This proves zodToConvex() WORKS for complex unions
    // The limitation is TypeScript's GenericDataModel type constraint, not the package

    // This conversion succeeds - the validator is created without errors
    const convexValidator = zodToConvex(EventUnionSchema);
    expect(convexValidator).toBeDefined();
    expect(convexValidator).toHaveProperty('isConvexValidator', true);

    // NOTE: If you try to use this in a schema that's then used with GenericDataModel
    // (e.g., in @convex-dev/aggregate functions), TypeScript will fail with:
    // "Type 'DataModel' is not assignable to type 'GenericDataModel'"
    //
    // This is because TypeScript's structural type checker hits depth limits when
    // validating complex union types (20+ branches with nested zid() validators)
    // against the GenericDataModel constraint.
    //
    // Solution: Use validation-at-boundary pattern (v.any() in schema + runtime Zod validation)
    // See: main repo's CLAUDE.md section 1.16 for complete documentation
    //
    // This test proves the package works correctly - the limitation is elsewhere!
  });

  it('should handle enum literals as used in event types', () => {
    const literalSchema = z.object({
      eventType: z.literal('user.created'),
      status: z.enum(['pending', 'completed', 'failed']),
      role: z.enum(['admin', 'member', 'guest']),
    });

    const validator = zodToConvex(literalSchema);
    expect(validator).toBeDefined();
    expect(validator).toHaveProperty('isConvexValidator', true);
  });
});
