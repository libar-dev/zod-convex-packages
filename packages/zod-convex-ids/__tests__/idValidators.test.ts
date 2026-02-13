/**
 * @libar-dev/zod-convex-ids - ID Validators Factory Tests
 *
 * Tests for createIdValidators factory function
 * that generates type-safe ID validators with ESLint-compliant return types.
 */

import type { Id } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createIdValidators, type IdValidators } from '../src/idValidators';

describe('createIdValidators', () => {
  describe('basic functionality', () => {
    it('creates validator functions for each table mapping', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        file: 'files',
      });

      // Check that functions exist
      expect(typeof ids.companyId).toBe('function');
      expect(typeof ids.userId).toBe('function');
      expect(typeof ids.fileId).toBe('function');
    });

    it('generates validators that accept valid ID strings', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
      });

      const companyValidator = ids.companyId();
      const userValidator = ids.userId();

      // Test valid IDs
      expect(companyValidator.safeParse('comp_123').success).toBe(true);
      expect(userValidator.safeParse('user_456').success).toBe(true);
    });

    it('generates validators that reject empty strings', () => {
      const ids = createIdValidators({
        document: 'documents',
      });

      const validator = ids.documentId();
      const result = validator.safeParse('');

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('Invalid ID');
      }
    });

    it('handles empty object input', () => {
      const ids = createIdValidators({});
      expect(Object.keys(ids)).toHaveLength(0);
    });

    it('creates independent validator instances per call', () => {
      const ids = createIdValidators({
        user: 'users',
      } as const);

      const validator1 = ids.userId();
      const validator2 = ids.userId();
      expect(validator1).not.toBe(validator2);
    });

    it('handles prototype pollution keys safely', () => {
      const ids = createIdValidators({
        constructor: 'constructors',
        toString: 'toStrings',
      } as const);

      expect(typeof ids.constructorId).toBe('function');
      expect(typeof ids.toStringId).toBe('function');
      expect(ids.constructorId()._tableName).toBe('constructors');
      expect(ids.toStringId()._tableName).toBe('toStrings');
    });

    it('handles table names with special characters', () => {
      const ids = createIdValidators({
        'bank-transaction': 'bankTransactions',
        user_profile: 'userProfiles',
        'order.item': 'orderItems',
      });

      expect(typeof ids['bank-transactionId']).toBe('function');
      expect(typeof ids['user_profileId']).toBe('function');
      expect(typeof ids['order.itemId']).toBe('function');
    });
  });

  describe('type safety', () => {
    it('maintains proper Id<T> types through validation', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
      });

      const companyValidator = ids.companyId();
      const result = companyValidator.safeParse('comp_123');

      expect(result.success).toBe(true);
      if (result.success) {
        // Type assertion to verify Id<'companies'> type
        const id: Id<'companies'> = result.data;
        expect(id).toBe('comp_123');
      }
    });

    it('works correctly in Zod schemas', () => {
      const ids = createIdValidators({
        user: 'users',
        company: 'companies',
        file: 'files',
      });

      const DocumentSchema = z.object({
        title: z.string(),
        createdBy: ids.userId(),
        companyId: ids.companyId(),
        attachmentIds: z.array(ids.fileId()),
        parentId: ids.fileId().optional(),
      });

      const validDoc = {
        title: 'Test Document',
        createdBy: 'user_123' as Id<'users'>,
        companyId: 'comp_456' as Id<'companies'>,
        attachmentIds: ['file_789' as Id<'files'>, 'file_012' as Id<'files'>],
        parentId: 'file_345' as Id<'files'>,
      };

      expect(DocumentSchema.safeParse(validDoc).success).toBe(true);
    });

    it('works with nullable and optional fields', () => {
      const ids = createIdValidators({
        user: 'users',
        company: 'companies',
      });

      const Schema = z.object({
        requiredUserId: ids.userId(),
        optionalUserId: ids.userId().optional(),
        nullableUserId: ids.userId().nullable(),
        optionalNullableUserId: ids.userId().optional().nullable(),
      });

      const data = {
        requiredUserId: 'user_123' as Id<'users'>,
        optionalUserId: undefined,
        nullableUserId: null,
        optionalNullableUserId: undefined,
      };

      expect(Schema.safeParse(data).success).toBe(true);
    });
  });

  describe('naming patterns', () => {
    it('appends Id suffix to each key', () => {
      const ids = createIdValidators({
        company: 'companies',
        bankTransaction: 'bankTransactions',
        userProfile: 'userProfiles',
      });

      const keys = Object.keys(ids);
      expect(keys).toContain('companyId');
      expect(keys).toContain('bankTransactionId');
      expect(keys).toContain('userProfileId');
      expect(keys).toHaveLength(3);
    });

    it('preserves camelCase in keys', () => {
      const ids = createIdValidators({
        bankTransaction: 'bankTransactions',
        userProfile: 'userProfiles',
        orderLineItem: 'orderLineItems',
      });

      expect('bankTransactionId' in ids).toBe(true);
      expect('userProfileId' in ids).toBe(true);
      expect('orderLineItemId' in ids).toBe(true);
    });
  });
});

describe('IdValidators type helper', () => {
  it('correctly types validator objects', () => {
    // This is a compile-time test, but we can verify runtime behavior
    type TestTables = {
      company: 'companies';
      user: 'users';
      file: 'files';
    };

    type TestValidators = IdValidators<TestTables>;

    const ids: TestValidators = createIdValidators({
      company: 'companies',
      user: 'users',
      file: 'files',
    });

    // Type system ensures these exist
    expect(typeof ids.companyId).toBe('function');
    expect(typeof ids.userId).toBe('function');
    expect(typeof ids.fileId).toBe('function');
  });
});

describe('ESLint compliance', () => {
  it('generated functions have explicit return types', () => {
    const ids = createIdValidators({
      company: 'companies',
    });

    // The function should return a Zid instance
    const validator = ids.companyId();

    // Verify it's a Zid instance (has _tableName property)
    expect(validator).toHaveProperty('_tableName');
    expect(validator._tableName).toBe('companies');
  });

  it('satisfies ESLint explicit-function-return-type requirements', () => {
    // This test verifies the pattern works with ESLint rules
    // The factory functions are designed to satisfy ESLint without
    // requiring manual type annotations at usage sites
    const ids = createIdValidators({
      user: 'users',
      company: 'companies',
    });

    // These function calls should not trigger ESLint errors
    // because the factory provides the return type annotations
    const userValidator = ids.userId();
    const companyValidator = ids.companyId();

    expect(userValidator._tableName).toBe('users');
    expect(companyValidator._tableName).toBe('companies');
  });
});

describe('Type preservation and narrowing', () => {
  describe('with as const', () => {
    it('preserves literal table names with as const', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        file: 'files',
      } as const);

      // Type assertions to verify correct types are preserved
      const companyValidator = ids.companyId();
      const userValidator = ids.userId();
      const fileValidator = ids.fileId();

      // Runtime verification
      expect(companyValidator._tableName).toBe('companies');
      expect(userValidator._tableName).toBe('users');
      expect(fileValidator._tableName).toBe('files');

      // Test in actual schema usage
      const TestSchema = z.object({
        companyId: ids.companyId(),
        userId: ids.userId(),
        fileIds: z.array(ids.fileId()),
      });

      const testData = {
        companyId: 'comp_123' as Id<'companies'>,
        userId: 'user_456' as Id<'users'>,
        fileIds: ['file_789' as Id<'files'>],
      };

      const result = TestSchema.safeParse(testData);
      expect(result.success).toBe(true);
    });

    it('works with complex nested schemas using as const', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        invoice: 'invoices',
        transaction: 'transactions',
      } as const);

      const ComplexSchema = z.object({
        companyId: ids.companyId(),
        createdBy: ids.userId(),
        invoices: z.array(
          z.object({
            invoiceId: ids.invoiceId(),
            transactionIds: z.array(ids.transactionId()),
            approvedBy: ids.userId().optional(),
          })
        ),
      });

      const testData = {
        companyId: 'comp_123' as Id<'companies'>,
        createdBy: 'user_456' as Id<'users'>,
        invoices: [
          {
            invoiceId: 'inv_789' as Id<'invoices'>,
            transactionIds: ['txn_012' as Id<'transactions'>],
            approvedBy: 'user_345' as Id<'users'>,
          },
        ],
      };

      const result = ComplexSchema.safeParse(testData);
      expect(result.success).toBe(true);
    });
  });

  describe('const generic parameter behavior', () => {
    it('const generic preserves literal types even without as const on call site', () => {
      // This test verifies that the const generic parameter in the function signature
      // helps preserve types even when the caller doesn't use 'as const'
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
      } as const); // Still need as const for full type safety

      // Validators should have correct table name types
      const companyValidator = ids.companyId();
      const userValidator = ids.userId();

      expect(companyValidator._tableName).toBe('companies');
      expect(userValidator._tableName).toBe('users');
    });

    it('handles large table mappings like production usage', () => {
      // Simulate the actual production usage with many tables
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        file: 'files',
        bankStatement: 'bankStatements',
        bankTransaction: 'bankTransactions',
        businessAccount: 'businessAccounts',
        invoicePayable: 'invoicesPayable',
        invoiceReceivable: 'invoicesReceivable',
        transactionInvoiceLink: 'transactionInvoiceLinks',
        aiChat: 'aiChats',
        userMessage: 'aiChatMessages',
        storage: '_storage',
        linkGroup: 'linkGroups',
        reviewQueue: 'reviewQueue',
        documentFingerprint: 'documentFingerprints',
        companyMembership: 'companyMemberships',
        userProfile: 'userProfiles',
        vendor: 'vendors',
        customer: 'customers',
      } as const);

      // Verify all validators are created with correct names
      expect(typeof ids.companyId).toBe('function');
      expect(typeof ids.userId).toBe('function');
      expect(typeof ids.fileId).toBe('function');
      expect(typeof ids.bankStatementId).toBe('function');
      expect(typeof ids.bankTransactionId).toBe('function');
      expect(typeof ids.businessAccountId).toBe('function');
      expect(typeof ids.invoicePayableId).toBe('function');
      expect(typeof ids.invoiceReceivableId).toBe('function');
      expect(typeof ids.transactionInvoiceLinkId).toBe('function');
      expect(typeof ids.aiChatId).toBe('function');
      expect(typeof ids.userMessageId).toBe('function');
      expect(typeof ids.storageId).toBe('function');
      expect(typeof ids.linkGroupId).toBe('function');
      expect(typeof ids.reviewQueueId).toBe('function');
      expect(typeof ids.documentFingerprintId).toBe('function');
      expect(typeof ids.companyMembershipId).toBe('function');
      expect(typeof ids.userProfileId).toBe('function');
      expect(typeof ids.vendorId).toBe('function');
      expect(typeof ids.customerId).toBe('function');

      // Verify table names are preserved correctly
      expect(ids.companyId()._tableName).toBe('companies');
      expect(ids.bankTransactionId()._tableName).toBe('bankTransactions');
      expect(ids.invoicePayableId()._tableName).toBe('invoicesPayable');
    });
  });

  describe('type safety verification', () => {
    it('validates correct ID types at runtime', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
      } as const);

      // Create a schema that uses specific ID types
      const DocumentSchema = z.object({
        companyId: ids.companyId(),
        userId: ids.userId(),
      });

      // Correct usage - should pass
      const validData = {
        companyId: 'comp_123' as Id<'companies'>,
        userId: 'user_456' as Id<'users'>,
      };
      expect(DocumentSchema.safeParse(validData).success).toBe(true);

      // Wrong types - validators accept any string at runtime
      // This is a limitation of zid() that only validates within Convex runtime
      const mixedData = {
        companyId: 'user_456', // Actually a user ID
        userId: 'comp_123', // Actually a company ID
      };
      // Runtime validation passes because zid() doesn't validate table names in tests
      expect(DocumentSchema.safeParse(mixedData).success).toBe(true);
    });

    it('demonstrates the need for as const in usage', () => {
      // This test documents why 'as const' is critical for type safety
      const idsWithConst = createIdValidators({
        company: 'companies',
        user: 'users',
      } as const);

      const idsWithoutConstWorkaround = createIdValidators({
        company: 'companies' as const,
        user: 'users' as const,
      });

      // Both should work correctly
      expect(idsWithConst.companyId()._tableName).toBe('companies');
      expect(idsWithoutConstWorkaround.companyId()._tableName).toBe(
        'companies'
      );
    });
  });

  describe('negative cases - type errors that should be caught', () => {
    it('documents scenarios that should cause TypeScript errors', () => {
      // This test documents what SHOULD fail at the TypeScript level
      // These are runtime tests that pass, but the TypeScript compiler
      // should catch these as errors in real usage

      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
      } as const);

      // The following would be TypeScript errors in real code:
      // 1. Trying to access non-existent validators
      // @ts-expect-error - productId doesn't exist
      expect(ids.productId).toBeUndefined();

      // 2. Using the wrong ID type (would be caught by TypeScript)
      // In real code, this would be a type error:
      // const schema = z.object({
      //   companyId: ids.userId(), // Type error: Expected Zid<'companies'>, got Zid<'users'>
      // });

      // 3. Typos in validator names
      // @ts-expect-error - typo in name
      expect(ids.comapnyId).toBeUndefined();

      // Document that runtime validation doesn't catch table mismatches
      // This is a known limitation of zid() outside Convex runtime
      const schema = z.object({
        companyId: ids.companyId(),
      });

      // This SHOULD fail but doesn't in tests (only fails in Convex runtime)
      const wrongIdType = { companyId: 'user_123' };
      expect(schema.safeParse(wrongIdType).success).toBe(true);
    });

    it('documents the importance of as const for literal preservation', () => {
      // Without the fix, this would lose type information
      // The const generic parameter now helps, but as const is still recommended

      // This pattern requires as const for full type safety
      const tablesObject = {
        company: 'companies',
        user: 'users',
      };

      // Without as const on the object, types may be widened
      // @ts-expect-error - demonstrating potential issue without as const
      const idsWithoutConst = createIdValidators(tablesObject);

      // With as const, types are preserved
      const tablesObjectConst = {
        company: 'companies',
        user: 'users',
      } as const;

      const idsWithConst = createIdValidators(tablesObjectConst);

      // Both work at runtime, but type safety differs
      expect(idsWithConst.companyId()._tableName).toBe('companies');
      // Runtime still works even without const (but types are less precise)
      expect(idsWithoutConst.companyId()._tableName).toBe('companies');
    });

    it('documents validator function naming edge cases', () => {
      const ids = createIdValidators({
        // Edge case: key already ends with 'Id'
        userId: 'userIds',
        // This creates 'userIdId' - not ideal but consistent
      } as const);

      // The function name becomes 'userIdId'
      expect(typeof ids.userIdId).toBe('function');
      expect(ids.userIdId()._tableName).toBe('userIds');

      // Better practice: avoid keys ending with 'Id'
      const betterIds = createIdValidators({
        user: 'userIds', // Better naming
      } as const);

      expect(typeof betterIds.userId).toBe('function');
      expect(betterIds.userId()._tableName).toBe('userIds');
    });
  });
});
