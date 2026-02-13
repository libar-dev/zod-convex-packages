/**
 * @libar-dev/zod-convex-ids - ID Validators Integration Tests
 *
 * Integration tests that simulate real-world usage patterns.
 * These tests ensure the factory functions work correctly in production-like scenarios.
 */

import type { Id } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createIdValidators } from '../src/idValidators';

describe('Production-like usage patterns', () => {
  describe('Main codebase integration pattern', () => {
    it('mimics convex/toolkit/validation/idValidators.ts usage', () => {
      // This exactly replicates how the main codebase uses the factory
      const ids = createIdValidators({
        // Core business entities
        company: 'companies',
        user: 'users',
        file: 'files',

        // Financial entities
        bankStatement: 'bankStatements',
        bankTransaction: 'bankTransactions',
        businessAccount: 'businessAccounts',
        invoicePayable: 'invoicesPayable',
        invoicePayableView: 'invoicePayableViews',
        bankTransactionView: 'bankTransactionViews',
        reviewQueueView: 'reviewQueueViews',
        performanceMetricsView: 'performanceMetricsViews',
        invoiceReceivable: 'invoicesReceivable',
        transactionInvoiceLink: 'transactionInvoiceLinks',

        // AI and chat entities
        aiChat: 'aiChats',
        userMessage: 'aiChatMessages',

        // System entities
        storage: '_storage',
        linkGroup: 'linkGroups',
        reviewQueue: 'reviewQueue',
        documentFingerprint: 'documentFingerprints',
        companyMembership: 'companyMemberships',
        userProfile: 'userProfiles',
        billingInvoice: 'billingInvoices',
        documentSharingRecord: 'documentSharingRecords',
        libarReport: 'libarReports',
        reparseHistory: 'reparseHistory',
        linkingEvent: 'linkingEvents',
        processingEvent: 'processingEvents',
        workpoolWork: 'workpool_work',
        vendor: 'vendors',

        // Exchange rate system
        bank: 'banks',
        exchangeRate: 'exchangeRates',

        // Workflow and business entities
        workflowOutcome: 'workflowOutcomes',
        customer: 'customers',
      } as const);

      // Verify all expected validators exist
      const expectedValidators = [
        'companyId',
        'userId',
        'fileId',
        'bankStatementId',
        'bankTransactionId',
        'businessAccountId',
        'invoicePayableId',
        'invoicePayableViewId',
        'bankTransactionViewId',
        'reviewQueueViewId',
        'performanceMetricsViewId',
        'invoiceReceivableId',
        'transactionInvoiceLinkId',
        'aiChatId',
        'userMessageId',
        'storageId',
        'linkGroupId',
        'reviewQueueId',
        'documentFingerprintId',
        'companyMembershipId',
        'userProfileId',
        'billingInvoiceId',
        'documentSharingRecordId',
        'libarReportId',
        'reparseHistoryId',
        'linkingEventId',
        'processingEventId',
        'workpoolWorkId',
        'vendorId',
        'bankId',
        'exchangeRateId',
        'workflowOutcomeId',
        'customerId',
      ];

      for (const validatorName of expectedValidators) {
        expect(validatorName in ids).toBe(true);
        expect(typeof ids[validatorName as keyof typeof ids]).toBe('function');
      }
    });

    it('works correctly in financial domain schemas', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        bankTransaction: 'bankTransactions',
        invoicePayable: 'invoicesPayable',
        invoiceReceivable: 'invoicesReceivable',
        transactionInvoiceLink: 'transactionInvoiceLinks',
        businessAccount: 'businessAccounts',
      } as const);

      // Financial linking schema pattern
      const TransactionLinkSchema = z
        .object({
          transactionId: ids.bankTransactionId(),
          invoicePayableId: ids.invoicePayableId().optional(),
          invoiceReceivableId: ids.invoiceReceivableId().optional(),
          businessAccountId: ids.businessAccountId(),
          linkedBy: ids.userId(),
          companyId: ids.companyId(),
          confidence: z.number().min(0).max(1),
          matchType: z.enum(['exact', 'fuzzy', 'manual']),
        })
        .strict();

      const validLink = {
        transactionId: 'txn_123' as Id<'bankTransactions'>,
        invoicePayableId: 'inv_pay_456' as Id<'invoicesPayable'>,
        businessAccountId: 'acc_789' as Id<'businessAccounts'>,
        linkedBy: 'user_012' as Id<'users'>,
        companyId: 'comp_345' as Id<'companies'>,
        confidence: 0.95,
        matchType: 'exact' as const,
      };

      const result = TransactionLinkSchema.safeParse(validLink);
      expect(result.success).toBe(true);
    });

    it('handles AI chat schema patterns', () => {
      const ids = createIdValidators({
        aiChat: 'aiChats',
        user: 'users',
        company: 'companies',
        file: 'files',
      } as const);

      // AI chat message schema pattern
      const ChatMessageSchema = z
        .object({
          chatId: ids.aiChatId(),
          userId: ids.userId().optional(),
          companyId: ids.companyId(),
          attachmentIds: z.array(ids.fileId()).optional(),
          referencedFileId: ids.fileId().optional(),
          content: z.string(),
          role: z.enum(['user', 'assistant', 'system']),
        })
        .strict();

      const validMessage = {
        chatId: 'chat_123' as Id<'aiChats'>,
        userId: 'user_456' as Id<'users'>,
        companyId: 'comp_789' as Id<'companies'>,
        attachmentIds: ['file_012' as Id<'files'>, 'file_345' as Id<'files'>],
        content: 'Please analyze this invoice',
        role: 'user' as const,
      };

      const result = ChatMessageSchema.safeParse(validMessage);
      expect(result.success).toBe(true);
    });
  });

  describe('Complex discriminated union patterns', () => {
    it('handles processor event payloads with multiple ID types', () => {
      const ids = createIdValidators({
        file: 'files',
        company: 'companies',
        user: 'users',
        bankStatement: 'bankStatements',
        invoicePayable: 'invoicesPayable',
        invoiceReceivable: 'invoicesReceivable',
        processingEvent: 'processingEvents',
      } as const);

      // Simulate complex event payload union
      const FileProcessorPayload = z
        .object({
          type: z.literal('file_processor'),
          fileId: ids.fileId(),
          companyId: ids.companyId(),
          uploadedBy: ids.userId(),
        })
        .strict();

      const BankStatementPayload = z
        .object({
          type: z.literal('bank_statement_processor'),
          bankStatementId: ids.bankStatementId(),
          companyId: ids.companyId(),
          processedBy: ids.userId().optional(),
        })
        .strict();

      const InvoicePayload = z
        .object({
          type: z.literal('invoice_processor'),
          invoicePayableId: ids.invoicePayableId().optional(),
          invoiceReceivableId: ids.invoiceReceivableId().optional(),
          companyId: ids.companyId(),
          fileId: ids.fileId(),
        })
        .strict();

      const EventPayloadUnion = z.discriminatedUnion('type', [
        FileProcessorPayload,
        BankStatementPayload,
        InvoicePayload,
      ]);

      // Test each variant
      const fileEvent = {
        type: 'file_processor' as const,
        fileId: 'file_123' as Id<'files'>,
        companyId: 'comp_456' as Id<'companies'>,
        uploadedBy: 'user_789' as Id<'users'>,
      };
      expect(EventPayloadUnion.safeParse(fileEvent).success).toBe(true);

      const bankEvent = {
        type: 'bank_statement_processor' as const,
        bankStatementId: 'stmt_123' as Id<'bankStatements'>,
        companyId: 'comp_456' as Id<'companies'>,
      };
      expect(EventPayloadUnion.safeParse(bankEvent).success).toBe(true);

      const invoiceEvent = {
        type: 'invoice_processor' as const,
        invoicePayableId: 'inv_123' as Id<'invoicesPayable'>,
        companyId: 'comp_456' as Id<'companies'>,
        fileId: 'file_789' as Id<'files'>,
      };
      expect(EventPayloadUnion.safeParse(invoiceEvent).success).toBe(true);
    });
  });

  describe('Validation failure paths', () => {
    it('rejects extra properties in strict schemas', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
      } as const);

      const StrictSchema = z
        .object({
          companyId: ids.companyId(),
          userId: ids.userId(),
        })
        .strict();

      const dataWithExtra = {
        companyId: 'comp_123' as Id<'companies'>,
        userId: 'user_456' as Id<'users'>,
        extraField: 'should-fail',
      };

      const result = StrictSchema.safeParse(dataWithExtra);
      expect(result.success).toBe(false);
    });

    it('rejects empty string IDs in integration schemas', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        bankTransaction: 'bankTransactions',
      } as const);

      const TransactionSchema = z
        .object({
          transactionId: ids.bankTransactionId(),
          companyId: ids.companyId(),
          linkedBy: ids.userId(),
        })
        .strict();

      const dataWithEmptyId = {
        transactionId: '' as Id<'bankTransactions'>,
        companyId: 'comp_123' as Id<'companies'>,
        linkedBy: 'user_456' as Id<'users'>,
      };

      const result = TransactionSchema.safeParse(dataWithEmptyId);
      expect(result.success).toBe(false);
    });
  });

  describe('Edge cases and special patterns', () => {
    it('handles tables with underscores and special prefixes', () => {
      const ids = createIdValidators({
        storage: '_storage',
        workpoolWork: 'workpool_work',
        internalTemp: '_internal_temp',
      } as const);

      expect(ids.storageId()._tableName).toBe('_storage');
      expect(ids.workpoolWorkId()._tableName).toBe('workpool_work');
      expect(ids.internalTempId()._tableName).toBe('_internal_temp');
    });

    it('works with view tables pattern', () => {
      const ids = createIdValidators({
        invoicePayableView: 'invoicePayableViews',
        bankTransactionView: 'bankTransactionViews',
        reviewQueueView: 'reviewQueueViews',
        performanceMetricsView: 'performanceMetricsViews',
      } as const);

      // View aggregation schema
      const ViewSchema = z
        .object({
          invoiceViewId: ids.invoicePayableViewId(),
          transactionViewId: ids.bankTransactionViewId(),
          reviewQueueViewId: ids.reviewQueueViewId().optional(),
          metricsViewId: ids.performanceMetricsViewId().optional(),
        })
        .strict();

      const viewData = {
        invoiceViewId: 'view_123' as Id<'invoicePayableViews'>,
        transactionViewId: 'view_456' as Id<'bankTransactionViews'>,
        metricsViewId: 'view_789' as Id<'performanceMetricsViews'>,
      };

      expect(ViewSchema.safeParse(viewData).success).toBe(true);
    });

    it('handles deeply nested optional ID patterns', () => {
      const ids = createIdValidators({
        company: 'companies',
        user: 'users',
        file: 'files',
        documentFingerprint: 'documentFingerprints',
      } as const);

      const NestedSchema = z
        .object({
          companyId: ids.companyId(),
          metadata: z
            .object({
              createdBy: ids.userId().optional(),
              attachments: z
                .array(
                  z
                    .object({
                      fileId: ids.fileId(),
                      fingerprintId: ids.documentFingerprintId().optional(),
                      uploadedBy: ids.userId().optional(),
                    })
                    .strict()
                )
                .optional(),
              lastModifiedBy: ids.userId().optional(),
            })
            .strict()
            .optional(),
        })
        .strict();

      const nestedData = {
        companyId: 'comp_123' as Id<'companies'>,
        metadata: {
          createdBy: 'user_456' as Id<'users'>,
          attachments: [
            {
              fileId: 'file_789' as Id<'files'>,
              fingerprintId: 'fp_012' as Id<'documentFingerprints'>,
            },
            {
              fileId: 'file_345' as Id<'files'>,
              uploadedBy: 'user_678' as Id<'users'>,
            },
          ],
        },
      };

      expect(NestedSchema.safeParse(nestedData).success).toBe(true);
    });
  });

  describe('Performance with large schemas', () => {
    it('handles 50+ table definitions efficiently', () => {
      const startTime = performance.now();

      // Create a large mapping similar to a full production app
      const tables = {} as Record<string, string>;
      for (let i = 1; i <= 50; i++) {
        tables[`table${i}`] = `tables${i}`;
        tables[`view${i}`] = `views${i}`;
      }

      const ids = createIdValidators(tables as any);

      const endTime = performance.now();
      const creationTime = endTime - startTime;

      // Should create 100 validators quickly (< 100ms)
      expect(Object.keys(ids).length).toBe(100);
      expect(creationTime).toBeLessThan(100);

      // Verify a few random validators work
      expect(typeof ids.table1Id).toBe('function');
      expect(typeof ids.view25Id).toBe('function');
      expect(typeof ids.table50Id).toBe('function');
    });
  });
});

describe('Type system integration', () => {
  it('compiles with strict TypeScript settings', () => {
    // This test verifies the code compiles with strict type checking
    // The actual type checking happens at compile time
    const ids = createIdValidators({
      company: 'companies',
      user: 'users',
    } as const);

    // These should compile without errors
    const _companyValidator: () => any = ids.companyId;
    const _userValidator: () => any = ids.userId;

    // Runtime check to satisfy test runner
    expect(typeof _companyValidator).toBe('function');
    expect(typeof _userValidator).toBe('function');
  });

  it('provides IntelliSense-friendly return types', () => {
    // This test documents that the return types are properly inferred
    // for IDE autocomplete and type hints
    const ids = createIdValidators({
      company: 'companies',
      user: 'users',
      file: 'files',
    } as const);

    // The return types should be Zid<'companies'>, Zid<'users'>, etc.
    // This is verified at compile time, runtime test just ensures functions exist
    const validators = [ids.companyId(), ids.userId(), ids.fileId()];

    validators.forEach(validator => {
      expect(validator).toHaveProperty('_tableName');
      expect(validator).toHaveProperty('safeParse');
      expect(validator).toHaveProperty('parse');
    });
  });
});
