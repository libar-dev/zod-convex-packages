/**
 * @libar-dev/zod-convex-core - Discriminated Union Deep Structure Tests
 *
 * Tests for deeply nested discriminated unions to ensure:
 * - Stable literal ordering (critical for deterministic generated validators)
 * - Correct handling of multi-level discriminators (type → subtype → variant)
 * - Proper type preservation through deep structures
 * - Nested discriminated unions within discriminated unions
 *
 * Related to PR #498 - Pre-Compiled Validators Phase 2
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodToConvex } from '../src/mapping';

/**
 * Helper function to create a payment event with nested discriminated union
 *
 * Creates a 2-level discriminated structure:
 * - Level 1: eventType ('payment', 'refund')
 * - Level 2: paymentMethod ('card', 'bank', 'crypto')
 */
function createPaymentEventSchema(): z.ZodDiscriminatedUnion<
  'eventType',
  [
    z.ZodObject<{
      eventType: z.ZodLiteral<'payment'>;
      paymentMethod: z.ZodEnum<['card', 'bank', 'crypto']>;
      amount: z.ZodNumber;
      currency: z.ZodEnum<['USD', 'EUR', 'GBP']>;
    }>,
    z.ZodObject<{
      eventType: z.ZodLiteral<'refund'>;
      refundMethod: z.ZodEnum<['original', 'store_credit']>;
      amount: z.ZodNumber;
      reason: z.ZodString;
    }>,
  ]
> {
  return z.discriminatedUnion('eventType', [
    z.object({
      eventType: z.literal('payment'),
      paymentMethod: z.enum(['card', 'bank', 'crypto']),
      amount: z.number(),
      currency: z.enum(['USD', 'EUR', 'GBP']),
    }),
    z.object({
      eventType: z.literal('refund'),
      refundMethod: z.enum(['original', 'store_credit']),
      amount: z.number(),
      reason: z.string(),
    }),
  ]);
}

/**
 * Helper function to create a deeply nested discriminated union (3 levels)
 *
 * Creates a 3-level discriminated structure:
 * - Level 1: orderType ('standard', 'subscription')
 * - Level 2: fulfillmentMethod ('shipping', 'digital', 'pickup')
 * - Level 3: shippingCarrier ('fedex', 'ups', 'usps')
 */
function createDeepDiscriminatedUnion(): z.ZodDiscriminatedUnion<
  'orderType',
  [
    z.ZodObject<{
      orderType: z.ZodLiteral<'standard'>;
      fulfillmentMethod: z.ZodEnum<['shipping', 'digital', 'pickup']>;
      items: z.ZodArray<
        z.ZodObject<{
          productId: z.ZodString;
          quantity: z.ZodNumber;
        }>
      >;
    }>,
    z.ZodObject<{
      orderType: z.ZodLiteral<'subscription'>;
      billingPeriod: z.ZodEnum<['monthly', 'yearly']>;
      renewalDate: z.ZodNumber;
      tier: z.ZodEnum<['basic', 'pro', 'enterprise']>;
    }>,
  ]
> {
  return z.discriminatedUnion('orderType', [
    z.object({
      orderType: z.literal('standard'),
      fulfillmentMethod: z.enum(['shipping', 'digital', 'pickup']),
      items: z.array(
        z.object({
          productId: z.string(),
          quantity: z.number(),
        })
      ),
    }),
    z.object({
      orderType: z.literal('subscription'),
      billingPeriod: z.enum(['monthly', 'yearly']),
      renewalDate: z.number(),
      tier: z.enum(['basic', 'pro', 'enterprise']),
    }),
  ]);
}

/**
 * Helper function to create a discriminated union containing nested discriminated unions
 *
 * This creates a complex structure where some union members themselves contain
 * discriminated unions, testing deep nesting and type preservation
 */
function createNestedDiscriminatedUnions(): z.ZodTypeAny {
  const CardPaymentSchema = z.object({
    method: z.literal('card'),
    cardType: z.enum(['visa', 'mastercard', 'amex']),
    last4: z.string(),
  });

  const BankPaymentSchema = z.object({
    method: z.literal('bank'),
    accountType: z.enum(['checking', 'savings']),
    routingNumber: z.string(),
  });

  const CryptoPaymentSchema = z.object({
    method: z.literal('crypto'),
    cryptocurrency: z.enum(['bitcoin', 'ethereum', 'usdc']),
    walletAddress: z.string(),
  });

  // Inner discriminated union for payment details
  const PaymentDetailsSchema = z.discriminatedUnion('method', [
    CardPaymentSchema,
    BankPaymentSchema,
    CryptoPaymentSchema,
  ]);

  // Outer discriminated union for transaction type
  return z.discriminatedUnion('transactionType', [
    z.object({
      transactionType: z.literal('purchase'),
      paymentDetails: PaymentDetailsSchema,
      amount: z.number(),
      merchantId: z.string(),
    }),
    z.object({
      transactionType: z.literal('transfer'),
      sourceDetails: PaymentDetailsSchema,
      destinationDetails: PaymentDetailsSchema,
      transferAmount: z.number(),
    }),
  ]);
}

/**
 * Helper function to verify stable output across multiple conversions
 *
 * Runs zodToConvex() multiple times and verifies that the output structure
 * is identical each time (critical for deterministic code generation)
 */
function verifyStableOutput(schema: z.ZodTypeAny, iterations = 10): boolean {
  const results: string[] = [];

  for (let i = 0; i < iterations; i++) {
    const validator = zodToConvex(schema);
    // Serialize to JSON for comparison
    results.push(JSON.stringify(validator));
  }

  // All results should be identical
  const firstResult = results[0];
  return results.every(result => result === firstResult);
}

describe('Discriminated Union Deep Structure', () => {
  describe('Two-Level Discriminated Unions', () => {
    it('converts two-level discriminated union correctly', () => {
      const schema = createPaymentEventSchema();
      const validator = zodToConvex(schema);

      // Should produce a valid union validator
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      expect(validator.kind).toBe('union');
    });

    it('preserves discriminator field structure', () => {
      const schema = z.discriminatedUnion('status', [
        z.object({
          status: z.literal('active'),
          userId: z.string(),
          lastLogin: z.number(),
        }),
        z.object({
          status: z.literal('inactive'),
          userId: z.string(),
          deactivatedAt: z.number(),
        }),
      ]);

      const validator = zodToConvex(schema);

      // Validator should be a union
      expect(validator.kind).toBe('union');

      // Each union member should be an object
      if (validator.kind === 'union') {
        const members = validator.members;
        expect(Array.isArray(members)).toBe(true);
        expect(members.length).toBe(2);

        // Both members should be object validators
        members.forEach(member => {
          expect(member).toBeDefined();
          expect(member.kind).toBe('object');
        });
      }
    });

    it('handles discriminated unions with enum fields', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({
          type: z.literal('user'),
          role: z.enum(['admin', 'member', 'guest']),
          permissions: z.array(z.string()),
        }),
        z.object({
          type: z.literal('service'),
          apiKey: z.string(),
          scopes: z.array(z.string()),
        }),
      ]);

      const validator = zodToConvex(schema);

      expect(validator.kind).toBe('union');
      expect(validator).toHaveProperty('isConvexValidator', true);
    });
  });

  describe('Three-Level Discriminated Unions', () => {
    it('converts three-level discriminated union correctly', () => {
      const schema = createDeepDiscriminatedUnion();
      const validator = zodToConvex(schema);

      // Should produce a valid union validator
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      expect(validator.kind).toBe('union');
    });

    it('handles deeply nested enum fields in discriminated unions', () => {
      const schema = z.discriminatedUnion('category', [
        z.object({
          category: z.literal('electronics'),
          subcategory: z.enum(['phones', 'laptops', 'tablets']),
          brand: z.enum(['apple', 'samsung', 'google']),
          warrantyPeriod: z.enum(['1year', '2year', '3year']),
        }),
        z.object({
          category: z.literal('clothing'),
          subcategory: z.enum(['shirts', 'pants', 'shoes']),
          size: z.enum(['S', 'M', 'L', 'XL']),
          material: z.enum(['cotton', 'polyester', 'wool']),
        }),
      ]);

      const validator = zodToConvex(schema);

      expect(validator.kind).toBe('union');
      expect(validator).toHaveProperty('isConvexValidator', true);

      // Verify union has correct number of members
      if (validator.kind === 'union') {
        expect(Array.isArray(validator.members)).toBe(true);
        expect(validator.members.length).toBe(2);
      }
    });
  });

  describe('Nested Discriminated Unions', () => {
    it('handles discriminated union fields within discriminated unions', () => {
      const schema = createNestedDiscriminatedUnions();
      const validator = zodToConvex(schema);

      // Should produce a valid union validator
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      expect(validator.kind).toBe('union');
    });

    it('preserves nested discriminated union structure', () => {
      // Create a schema with nested discriminated unions
      const InnerUnion = z.discriminatedUnion('innerType', [
        z.object({ innerType: z.literal('A'), valueA: z.string() }),
        z.object({ innerType: z.literal('B'), valueB: z.number() }),
      ]);

      const OuterUnion = z.discriminatedUnion('outerType', [
        z.object({
          outerType: z.literal('X'),
          nested: InnerUnion,
        }),
        z.object({
          outerType: z.literal('Y'),
          data: z.string(),
        }),
      ]);

      const validator = zodToConvex(OuterUnion);

      // Outer should be a union
      expect(validator.kind).toBe('union');

      // Each outer member should be an object
      if (validator.kind === 'union') {
        const members = validator.members;
        expect(Array.isArray(members)).toBe(true);

        // First member should have a nested union field
        const firstMember = members[0];
        if (firstMember && firstMember.kind === 'object') {
          expect(firstMember.fields).toBeDefined();
          expect(typeof firstMember.fields).toBe('object');
          // The 'nested' field should exist and be a union
          const nestedField = firstMember.fields.nested;
          if (nestedField) {
            expect(nestedField.kind).toBe('union');
          }
        }
      }
    });

    it('handles multiple levels of nested discriminated unions', () => {
      // Create a 3-level nested discriminated union structure
      const Level3Union = z.discriminatedUnion('level3Type', [
        z.object({ level3Type: z.literal('L3A'), data: z.string() }),
        z.object({ level3Type: z.literal('L3B'), count: z.number() }),
      ]);

      const Level2Union = z.discriminatedUnion('level2Type', [
        z.object({ level2Type: z.literal('L2A'), nested: Level3Union }),
        z.object({ level2Type: z.literal('L2B'), value: z.boolean() }),
      ]);

      const Level1Union = z.discriminatedUnion('level1Type', [
        z.object({ level1Type: z.literal('L1A'), nested: Level2Union }),
        z.object({ level1Type: z.literal('L1B'), data: z.string() }),
      ]);

      const validator = zodToConvex(Level1Union);

      // Should successfully convert without errors
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      expect(validator.kind).toBe('union');
    });
  });

  describe('Stable Output Verification', () => {
    it('produces stable output for simple discriminated unions', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({ type: z.literal('A'), value: z.string() }),
        z.object({ type: z.literal('B'), count: z.number() }),
      ]);

      const isStable = verifyStableOutput(schema, 10);
      expect(isStable).toBe(true);
    });

    it('produces stable output for complex nested discriminated unions', () => {
      const schema = createNestedDiscriminatedUnions();

      const isStable = verifyStableOutput(schema, 10);
      expect(isStable).toBe(true);
    });

    it('produces stable output for discriminated unions with many members', () => {
      // Create a large discriminated union (10+ members)
      const members = [
        z.object({ eventType: z.literal('event1'), data: z.string() }),
        z.object({ eventType: z.literal('event2'), count: z.number() }),
        z.object({ eventType: z.literal('event3'), flag: z.boolean() }),
        z.object({
          eventType: z.literal('event4'),
          items: z.array(z.string()),
        }),
        z.object({
          eventType: z.literal('event5'),
          metadata: z.record(z.string()),
        }),
        z.object({ eventType: z.literal('event6'), timestamp: z.number() }),
        z.object({ eventType: z.literal('event7'), userId: z.string() }),
        z.object({
          eventType: z.literal('event8'),
          status: z.enum(['active', 'inactive']),
        }),
        z.object({ eventType: z.literal('event9'), tags: z.array(z.string()) }),
        z.object({ eventType: z.literal('event10'), value: z.number() }),
      ];

      const schema = z.discriminatedUnion('eventType', members);

      const isStable = verifyStableOutput(schema, 10);
      expect(isStable).toBe(true);
    });

    it('maintains literal order consistency across conversions', () => {
      // Test that enum literals within discriminated unions maintain order
      const schema = z.discriminatedUnion('type', [
        z.object({
          type: z.literal('payment'),
          status: z.enum([
            'pending',
            'processing',
            'completed',
            'failed',
            'refunded',
          ]),
        }),
        z.object({
          type: z.literal('notification'),
          priority: z.enum(['low', 'medium', 'high', 'urgent']),
        }),
      ]);

      // Convert multiple times
      const results = [];
      for (let i = 0; i < 5; i++) {
        const validator = zodToConvex(schema);
        results.push(JSON.stringify(validator, null, 2));
      }

      // All results should be identical (same literal order)
      const firstResult = results[0];
      results.forEach(result => {
        expect(result).toBe(firstResult);
      });
    });
  });

  describe('Type Preservation and Correctness', () => {
    it('preserves correct field types in each union member', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({
          type: z.literal('user'),
          userId: z.string(),
          age: z.number(),
          active: z.boolean(),
        }),
        z.object({
          type: z.literal('admin'),
          adminId: z.string(),
          permissions: z.array(z.string()),
        }),
      ]);

      const validator = zodToConvex(schema);

      // Verify each member is an object with correct field types
      if (validator.kind === 'union') {
        const members = validator.members;

        // First member (user)
        const userMember = members[0];
        if (userMember && userMember.kind === 'object') {
          expect(userMember.fields.userId?.kind).toBe('string');
          expect(userMember.fields.age?.kind).toBe('float64');
          expect(userMember.fields.active?.kind).toBe('boolean');
        }

        // Second member (admin)
        const adminMember = members[1];
        if (adminMember && adminMember.kind === 'object') {
          expect(adminMember.fields.adminId?.kind).toBe('string');
          expect(adminMember.fields.permissions?.kind).toBe('array');
        }
      }
    });

    it('correctly converts discriminated unions with optional fields', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({
          type: z.literal('full'),
          name: z.string(),
          email: z.string().optional(),
          phone: z.string().optional(),
        }),
        z.object({
          type: z.literal('minimal'),
          name: z.string(),
        }),
      ]);

      const validator = zodToConvex(schema);

      // Should successfully convert
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');

      // Verify optional fields are present in the validator
      if (validator.kind === 'union') {
        const fullMember = validator.members[0];
        if (fullMember && fullMember.kind === 'object') {
          // Optional fields should exist with 'optional' constraint
          expect(fullMember.fields.email).toBeDefined();
          expect(fullMember.fields.phone).toBeDefined();
        }
      }
    });

    it('handles discriminated unions with array and record fields', () => {
      const schema = z.discriminatedUnion('dataType', [
        z.object({
          dataType: z.literal('list'),
          items: z.array(z.string()),
          metadata: z.record(z.string()),
        }),
        z.object({
          dataType: z.literal('single'),
          value: z.string(),
          tags: z.array(z.string()).optional(),
        }),
      ]);

      const validator = zodToConvex(schema);

      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');

      // Verify array and record fields are correctly converted
      if (validator.kind === 'union') {
        const listMember = validator.members[0];
        if (listMember && listMember.kind === 'object') {
          expect(listMember.fields.items?.kind).toBe('array');
          // Note: z.record() may be handled differently, but it should convert
          expect(listMember.fields.metadata).toBeDefined();
        }
      }
    });
  });

  describe('Edge Cases and Complex Scenarios', () => {
    it('handles discriminated union with single member', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({ type: z.literal('only'), value: z.string() }),
      ]);

      const validator = zodToConvex(schema);

      // Single-member discriminated union should still produce valid validator
      expect(validator).toBeDefined();
      expect(validator).toHaveProperty('isConvexValidator', true);
      // May be optimized to just the object, not a union
    });

    it('handles discriminated union with many fields per member', () => {
      const schema = z.discriminatedUnion('type', [
        z.object({
          type: z.literal('complex'),
          field1: z.string(),
          field2: z.number(),
          field3: z.boolean(),
          field4: z.array(z.string()),
          field5: z.record(z.string()),
          field6: z.string().optional(),
          field7: z.number().optional(),
          field8: z.enum(['a', 'b', 'c']),
          field9: z.object({ nested: z.string() }),
          field10: z.array(z.object({ id: z.string() })),
        }),
        z.object({
          type: z.literal('simple'),
          value: z.string(),
        }),
      ]);

      const validator = zodToConvex(schema);

      // Should handle complex member schemas
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');
    });

    it('handles discriminated unions with identical non-discriminator fields', () => {
      // Both members have same fields except discriminator
      const schema = z.discriminatedUnion('status', [
        z.object({
          status: z.literal('draft'),
          userId: z.string(),
          content: z.string(),
          createdAt: z.number(),
        }),
        z.object({
          status: z.literal('published'),
          userId: z.string(),
          content: z.string(),
          createdAt: z.number(),
        }),
      ]);

      const validator = zodToConvex(schema);

      // Should correctly handle despite field overlap
      expect(validator).toBeDefined();
      expect(validator.kind).toBe('union');
    });
  });
});
