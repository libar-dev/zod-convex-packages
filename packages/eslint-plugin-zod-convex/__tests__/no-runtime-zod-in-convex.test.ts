/**
 * @file Tests for no-runtime-zod-in-convex ESLint rule
 *
 * Tests enforcement of Layer 2 (Internal Boundary - ENFORCE) validation pattern:
 * - Detect runtime Zod imports in convex/ directory
 * - Allow type-only Zod imports
 * - Detect runtime conversion function imports
 * - Exclude _generated/ and test files
 */
import { RuleTester } from '@typescript-eslint/rule-tester';
import noRuntimeZodInConvex from '../src/rules/no-runtime-zod-in-convex.js';

const ruleTester = new RuleTester({
  languageOptions: {
    parser: require('@typescript-eslint/parser'),
    parserOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
    },
  },
  // Required for flat config to match TypeScript files
  files: ['**/*.ts', '**/*.tsx'],
});

ruleTester.run('no-runtime-zod-in-convex', noRuntimeZodInConvex, {
  valid: [
    {
      name: 'Type-only Zod import (correct hybrid pattern)',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import type { z } from 'zod';
        import type { MyArgsSchema } from '../../src/validation-schemas/domain/mySchema';
        import { myArgsFields } from '../generatedValidators/mySchema';

        export const myMutation = mutation({
          args: myArgsFields,
          handler: async (ctx, args: z.infer<typeof MyArgsSchema>) => {
            // Correct: type-only Zod, using generated validators
          }
        });
      `,
    },
    {
      name: 'Generated validator imports only',
      filename: '/project/convex/domain/reports.ts',
      code: `
        import type { ReportArgs } from '../../src/validation-schemas/domain/reports';
        import { reportArgsFields } from '../generatedValidators/reports';

        export const createReport = internalAuthenticatedMutation({
          args: reportArgsFields,
          handler: async (ctx, args: ReportArgs) => {
            // Correct: no Zod dependency at all
          }
        });
      `,
    },
    {
      name: 'Type imports from validation-schemas',
      filename: '/project/convex/queries/getUser.ts',
      code: `
        import type { User } from '../../src/table-schemas/users';
        import { usersTableFields } from '../generatedValidators/users';

        export const getUser = query({
          args: { userId: v.id('users') },
          handler: async (ctx, args): Promise<User | null> => {
            return await ctx.db.get(args.userId);
          }
        });
      `,
    },
    {
      name: 'File outside convex directory',
      filename: '/project/src/utils/validation.ts',
      code: `
        import { z } from 'zod';
        import { zodToConvex } from '@libar-dev/zod-convex-core';

        export const MySchema = z.object({ name: z.string() }).strict();
        export const myValidator = zodToConvex(MySchema);
      `,
    },
    {
      name: 'Test file in convex directory (excluded)',
      filename: '/project/convex/domain/myFunction.test.ts',
      code: `
        import { z } from 'zod';
        import { MyArgsSchema } from '../../src/validation-schemas/domain/mySchema';

        const result = MyArgsSchema.safeParse({ test: 'data' });
        // Test files can use runtime Zod for validation
      `,
    },
    {
      name: 'Generated files in _generated directory (excluded)',
      filename: '/project/convex/_generated/api.ts',
      code: `
        import { z } from 'zod';
        // Generated files are excluded
      `,
    },
    {
      name: 'Other zod-convex package imports (not conversion functions)',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { someOtherUtility } from '@libar-dev/zod-convex-core';
        // Non-conversion utilities are allowed
      `,
    },
    {
      name: 'Individual type-only import specifier',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { type z } from 'zod';
        // Individual type-only specifier is allowed
      `,
    },
    {
      name: 'Type-only import from zod/v4 subpath (correct pattern)',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import type { z } from 'zod/v4';
        import type { MyArgsSchema } from '../../src/validation-schemas/domain/mySchema';
        import { myArgsFields } from '../generatedValidators/mySchema';

        export const myMutation = mutation({
          args: myArgsFields,
          handler: async (ctx, args: z.infer<typeof MyArgsSchema>) => {
            // Correct: type-only Zod v4 import
          }
        });
      `,
    },
    {
      name: 'Architectural directive: workflow-step-validation',
      filename: '/project/convex/steps/streaming/createStream.ts',
      code: `
        /**
         * Stream Creation Step
         *
         * @architectural-directive: workflow-step-validation
         * Reason: Validates external Convex component responses using @libar-dev/core utilities.
         * Impact: Requires runtime Zod for parseWithSchema() validation of component return values.
         * Context: Convex components return unknown types - validation required for type safety.
         */
        import { z } from 'zod';
        import { parseWithSchema } from '@libar-dev/core';

        const StreamIdSchema = z.string().min(1);

        export const createStream = internalAuthenticatedMutation({
          handler: async (ctx, args) => {
            const rawStreamId: unknown = await ctx.runMutation(
              components.persistentTextStreaming.lib.createStream,
              {}
            );

            // Validate component response using @libar-dev/core utility
            return parseWithSchema(StreamIdSchema, rawStreamId);
          },
        });
      `,
    },
    {
      name: 'Architectural directive: validation-at-boundary',
      filename: '/project/convex/domain/saveParsedInvoice.ts',
      code: `
        /**
         * Save Parsed Invoice Data
         *
         * @architectural-directive: validation-at-boundary
         * Hybrid validation: args validated by generated validators, return type validated by Convex runtime
         */
        import type { z } from 'zod';
        import type { SaveParsedInvoiceArgsSchema } from '../../src/validation-schemas/steps/db/saveParsedInvoice';
        import {
          saveParsedInvoiceArgsFields,
          saveParsedInvoiceArgsEnums,
        } from '../generatedValidators/saveParsedInvoice';

        export const saveParsedInvoice = internalAuthenticatedMutation({
          args: { ...saveParsedInvoiceArgsFields, ...saveParsedInvoiceArgsEnums },
          handler: async (
            ctx,
            args: z.infer<typeof SaveParsedInvoiceArgsSchema>
          ) => {
            const invoiceId = await ctx.db.insert('invoicesPayable', { });
            return invoiceId;
          },
        });
      `,
    },
    {
      name: 'Architectural directive: schema-composition-utility',
      filename: '/project/convex/toolkit/validation/convexHelpers.ts',
      code: `
        /**
         * JSON primitive values compatible with Convex (no functions/undefined).
         * Use this for building Convex-safe JSON structures.
         *
         * @architectural-directive: schema-composition-utility
         * Reason: Utility schema for composition in z.record() patterns, not direct validation target
         * Impact: Enables Convex-safe JSON records while avoiding z.unknown() compatibility issues
         */
        import { z } from 'zod';

        export const JsonPrimitive = z.union([z.string(), z.number(), z.boolean(), z.null()]);

        // Used in other schemas like:
        // payload: z.record(z.string(), JsonPrimitive).optional()
      `,
    },
    {
      name: 'Architectural directive: test-enforcement-safe',
      filename: '/project/convex/__mocks__/workflow.ts',
      code: `
        /**
         * Workflow Test Mock
         *
         * @architectural-directive: test-enforcement-safe
         * Reason: Test mock must store original Math.random to enforce determinism during tests
         * Impact: Enables determinism testing by intercepting and replacing non-deterministic operations
         */
        import { z } from 'zod';

        const originalMathRandom = Math.random;

        try {
          Math.random = () => {
            throw new Error('Math.random() is forbidden in workflow handlers.');
          };

          return handlerFn();
        } finally {
          Math.random = originalMathRandom;
        }
      `,
    },
    {
      name: 'Architectural directive with runtime zodToConvex import',
      filename: '/project/convex/toolkit/validation/legacy.ts',
      code: `
        /**
         * Legacy validation utilities
         *
         * @architectural-directive: validation-at-boundary
         * This file maintains legacy zodToConvex patterns for backward compatibility
         */
        import { zodToConvex } from '@libar-dev/zod-convex-core';
        import { z } from 'zod';

        export const legacyValidator = zodToConvex(z.object({ name: z.string() }));
      `,
    },
    {
      name: 'Architectural directive positioned before import (within 500 chars)',
      filename: '/project/convex/steps/validation/validateOutcome.ts',
      code: `
        /**
         * Workflow Outcome Validation Step
         *
         * @architectural-directive: workflow-step-validation
         * Reason: Validates workflow outcomes that require runtime Zod parsing
         * Impact: Maintains type safety for complex workflow result types
         */

        // Some other comments and code here
        // More context...
        // Still within 500 character range

        import { z } from 'zod';

        export function validateOutcome<T>(schema: z.ZodType<T>, data: unknown): T {
          return schema.parse(data);
        }
      `,
    },
    {
      name: 'Architectural directive: schema-infrastructure',
      filename: '/project/convex/toolkit/types.ts',
      code: `
        /**
         * Toolkit Type Definitions and Schema Infrastructure
         *
         * @architectural-directive: schema-infrastructure
         * Reason: Defines shared schema utilities and factory functions (ZodVersionedJsonBase, createVersionedJsonSchema, etc.).
         * Impact: Requires runtime Zod for schema construction and validation utilities.
         * Context: Infrastructure for versioned JSON schemas and detect context validation.
         */
        import { z } from 'zod';

        export const createVersionedJsonSchema = <T extends z.ZodObject<any>>(
          version: string,
          schema: T
        ) => {
          return z.object({
            version: z.literal(version),
            data: schema
          }).strict();
        };
      `,
    },
    {
      name: 'Architectural directive: workflow-validation-infrastructure',
      filename: '/project/convex/toolkit/validation/runtimeWorkflowSchemas.ts',
      code: `
        /**
         * Runtime Workflow Schemas
         *
         * @architectural-directive: workflow-validation-infrastructure
         * Reason: Runtime validation infrastructure for workflow outcomes and test utilities.
         * Impact: Requires runtime Zod for safeParse() wrappers and frontend schema exports.
         * Context: Infrastructure layer providing safe validation patterns for workflows and tests.
         */
        import { z } from 'zod';

        export const safeValidateWorkflowOutcome = (data: unknown) => {
          const { WorkflowOutcomeSchema } = require('../../../src/validation-schemas/workflows/outcomeUnion');
          return WorkflowOutcomeSchema.safeParse(data);
        };
      `,
    },
    {
      name: 'Architectural directive: projection-validation-infrastructure',
      filename: '/project/convex/toolkit/validation/projectionHelpers.ts',
      code: `
        /**
         * CQRS Projection Validation Helpers
         *
         * @architectural-directive: projection-validation-infrastructure
         * Reason: Projection validation helpers for CQRS event sourcing.
         * Impact: Requires runtime Zod for projection data validation.
         */
        import { z } from 'zod';

        export const validateProjectionData = (schema: z.ZodType, data: unknown) => {
          return schema.safeParse(data);
        };
      `,
    },
    {
      name: 'Architectural directive: ai-response-normalization',
      filename: '/project/convex/toolkit/ai/invoiceResponseValidation.ts',
      code: `
        /**
         * Invoice Response Validation and Normalization
         *
         * @architectural-directive: ai-response-normalization
         * Reason: Runtime validation and normalization of external AI responses (OpenAI, etc.).
         * Impact: Requires runtime Zod .safeParse() for validating malformed/truncated AI outputs.
         * Context: Cannot use generated validators - this validates external responses, not function args.
         */
        import { z } from 'zod';
        import {
          AiInvoiceExtractionResultSchema,
          type AiInvoiceExtractionResult,
        } from '../../../src/validation-schemas/ai-extraction/invoiceData';

        export function normalizeInvoiceResponse(rawResponse: string): AiInvoiceExtractionResult | null {
          const parsed: unknown = JSON.parse(rawResponse);
          const result = AiInvoiceExtractionResultSchema.safeParse(parsed);
          return result.success ? result.data : null;
        }
      `,
    },
    {
      name: 'Architectural directive: test-infrastructure',
      filename: '/project/convex/testingFunctions.ts',
      code: `
        /**
         * Testing Utilities and Test-Only Functions
         *
         * @architectural-directive: test-infrastructure
         * Reason: Test-only helper functions with runtime guards (IS_TEST environment check).
         * Impact: Requires runtime Zod for test data creation and validation utilities.
         * Context: Test infrastructure protected by environment guards - never executes in production.
         */
        import { z } from 'zod';
        import { zodToConvex } from '@libar-dev/zod-convex-core';

        export const testingMutation = customMutation(mutation, {
          args: {},
          input: async (_ctx, _args) => {
            if (process.env.IS_TEST === undefined) {
              throw new Error('SECURITY: Test-only function called without IS_TEST environment variable');
            }
            return { ctx: {}, args: {} };
          },
        });
      `,
    },
  ],
  invalid: [
    {
      name: 'Runtime Zod import (basic violation)',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { z } from 'zod';

        export const myMutation = mutation({
          args: zodToConvex(MyArgsSchema),
          handler: async (ctx, args) => {
            // WRONG: Runtime Zod in Convex
          }
        });
      `,
      errors: [
        {
          messageId: 'runtimeZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
          },
        },
      ],
    },
    {
      name: 'Runtime zodToConvex import',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { zodToConvex } from '@libar-dev/zod-convex-core';
        import { MyArgsSchema } from '../../src/validation-schemas/domain/mySchema';

        export const myMutation = mutation({
          args: zodToConvex(MyArgsSchema),
          handler: async (ctx, args) => {
            // WRONG: Runtime zodToConvex conversion
          }
        });
      `,
      errors: [
        {
          messageId: 'runtimeConversionImport',
          data: {
            importedName: 'zodToConvex',
            schemaName: 'MyArgsSchema',
            validatorName: 'myArgsFields',
          },
        },
      ],
    },
    {
      name: 'Runtime zodToConvexFields import',
      filename: '/project/convex/tables/users.ts',
      code: `
        import { zodToConvexFields } from '@libar-dev/zod-convex-core';
        import { UsersTableSchema } from '../../src/table-schemas/users';

        export const usersTable = defineTable(
          zodToConvexFields(UsersTableSchema)
        );
      `,
      errors: [
        {
          messageId: 'runtimeConversionImport',
          data: {
            importedName: 'zodToConvexFields',
            schemaName: 'MyArgsSchema',
            validatorName: 'myArgsFields',
          },
        },
      ],
    },
    {
      name: 'Mixed runtime and type-only Zod imports',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { z, type ZodSchema } from 'zod';

        const schema = z.object({ name: z.string() });
      `,
      errors: [
        {
          messageId: 'mixedZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
            runtimeImports: 'z',
          },
        },
      ],
    },
    {
      name: 'Multiple runtime imports from zod',
      filename: '/project/convex/domain/complex.ts',
      code: `
        import { z, ZodSchema } from 'zod';

        const schema1 = z.object({ id: z.string() });
        type Schema2 = ZodSchema;
      `,
      errors: [
        {
          messageId: 'runtimeZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
          },
        },
      ],
    },
    {
      name: 'Default import of Zod',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import zod from 'zod';

        const schema = zod.object({ name: zod.string() });
      `,
      errors: [
        {
          messageId: 'runtimeZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
          },
        },
      ],
    },
    {
      name: 'Namespace import of Zod',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import * as z from 'zod';

        const schema = z.object({ name: z.string() });
      `,
      errors: [
        {
          messageId: 'runtimeZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
          },
        },
      ],
    },
    {
      name: 'Both zodToConvex and zodToConvexFields',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { zodToConvex, zodToConvexFields } from '@libar-dev/zod-convex-core';
      `,
      errors: [
        {
          messageId: 'runtimeConversionImport',
          data: {
            importedName: 'zodToConvex',
            schemaName: 'MyArgsSchema',
            validatorName: 'myArgsFields',
          },
        },
        {
          messageId: 'runtimeConversionImport',
          data: {
            importedName: 'zodToConvexFields',
            schemaName: 'MyArgsSchema',
            validatorName: 'myArgsFields',
          },
        },
      ],
    },
    {
      name: 'Runtime import from zod/v4 subpath (bypasses old detection)',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { z } from 'zod/v4';

        const schema = z.object({ name: z.string() });
      `,
      errors: [
        {
          messageId: 'runtimeZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
          },
        },
      ],
    },
    {
      name: 'Runtime import from zod internal module (zod/lib/*)',
      filename: '/project/convex/domain/errorHandling.ts',
      code: `
        import { ZodError } from 'zod/lib/ZodError';

        function handleError(error: ZodError) {
          // WRONG: Runtime Zod internal module
        }
      `,
      errors: [
        {
          messageId: 'runtimeZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
          },
        },
      ],
    },
    {
      name: 'Mixed runtime and type-only from zod/v4 subpath',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { z, type ZodSchema } from 'zod/v4';

        const schema = z.object({ name: z.string() });
      `,
      errors: [
        {
          messageId: 'mixedZodImport',
          data: {
            validatorName: 'schemaFields',
            typeName: 'SchemaType',
            runtimeImports: 'z',
          },
        },
      ],
    },
  ],
});

/**
 * Test Coverage Summary:
 *
 * VALID CASES (22 tests):
 * Standard patterns (9):
 *   1. Type-only Zod import with generated validators
 *   2. Generated validator imports only (zero Zod)
 *   3. Type imports from validation-schemas
 *   4. Files outside convex directory
 *   5. Test files in convex directory (excluded)
 *   6. Generated files in _generated (excluded)
 *   7. Other zod-convex utilities (not conversion functions)
 *   8. Individual type-only import specifier
 *   9. Type-only import from zod/v4 subpath
 * Architectural directives (13):
 *  10. workflow-step-validation
 *  11. validation-at-boundary
 *  12. schema-composition-utility
 *  13. test-enforcement-safe
 *  14. Directive with runtime zodToConvex import
 *  15. Directive positioned before import (within range)
 *  16. schema-infrastructure
 *  17. workflow-validation-infrastructure
 *  18. projection-validation-infrastructure
 *  19. ai-response-normalization
 *  20. test-infrastructure
 *
 * INVALID CASES (11 tests):
 *   1. Runtime Zod import (basic violation)
 *   2. Runtime zodToConvex import
 *   3. Runtime zodToConvexFields import
 *   4. Mixed runtime and type-only Zod imports
 *   5. Multiple runtime imports from zod
 *   6. Default import of Zod
 *   7. Namespace import of Zod
 *   8. Both zodToConvex and zodToConvexFields
 *   9. Runtime import from zod/v4 subpath
 *  10. Runtime import from zod internal module (zod/lib/*)
 *  11. Mixed runtime and type-only from zod/v4 subpath
 */
