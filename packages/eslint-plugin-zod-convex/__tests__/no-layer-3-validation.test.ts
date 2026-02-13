/**
 * @file Tests for no-layer-3-validation ESLint rule
 *
 * Tests enforcement of Layer 3 (Trusted Zone - TYPE-ONLY) validation pattern:
 * - Warn on validation in components/utilities (data already validated)
 * - Allow (with info) validation in form components (UX exception)
 * - Only check trusted zone directories
 * - Exclude API routes and Convex directory
 */
import { RuleTester } from '@typescript-eslint/rule-tester';
import noLayer3Validation from '../src/rules/no-layer-3-validation.js';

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

ruleTester.run('no-layer-3-validation', noLayer3Validation, {
  valid: [
    {
      name: 'Component with type-only imports (correct pattern)',
      filename: '/project/components/dashboard/UserCard.tsx',
      code: `
        import type { User } from '@/src/table-schemas/users';

        interface Props {
          user: User;
        }

        export function UserCard({ user }: Props) {
          return <div>{user.name}</div>;
        }
      `,
    },
    {
      name: 'Utility function with type-only imports',
      filename: '/project/src/utils/formatters.ts',
      code: `
        import type { ReportData } from '@/src/validation-schemas/domain/reports';

        export function formatReportPeriod(data: ReportData['period']): string {
          return \`\${new Date(data.start).toLocaleDateString()} - \${new Date(data.end).toLocaleDateString()}\`;
        }
      `,
    },
    {
      name: 'Hook using type-only imports',
      filename: '/project/hooks/useUserData.ts',
      code: `
        import type { User } from '@/src/table-schemas/users';
        import { useQuery } from 'convex/react';
        import { api } from '@/convex/_generated/api';

        export function useUserData(userId: string): User | null {
          const user = useQuery(api.users.getUser, { userId });
          return user ?? null;
        }
      `,
    },
    {
      name: 'Files in API directory (Layer 1, not checked)',
      filename: '/project/app/api/users/route.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export async function POST(request: Request) {
          const body = await request.json();
          const result = UserSchema.safeParse(body);
          // API routes SHOULD validate - Layer 1
        }
      `,
    },
    {
      name: 'Files in convex directory (Layer 2, not checked)',
      filename: '/project/convex/domain/users.ts',
      code: `
        import { UserSchema } from '../../src/validation-schemas/users';

        const result = UserSchema.safeParse(data);
        // Convex code not checked by this rule (has separate rule)
      `,
    },
    {
      name: 'Test files (excluded)',
      filename: '/project/components/UserCard.test.tsx',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        test('UserCard renders user data', () => {
          const result = UserSchema.safeParse({ name: 'Test' });
          // Tests can validate for test data setup
        });
      `,
    },
    {
      name: 'Component in app directory with type-only imports',
      filename: '/project/app/dashboard/page.tsx',
      code: `
        import type { ReportData } from '@/src/validation-schemas/domain/reports';

        export default function DashboardPage({ report }: { report: ReportData }) {
          return <div>{report.companyName}</div>;
        }
      `,
    },
    {
      name: 'Utility in lib directory with type-only imports',
      filename: '/project/lib/calculations.ts',
      code: `
        import type { InvoiceData } from '@/src/validation-schemas/domain/invoices';

        export function calculateTotal(invoice: InvoiceData): number {
          return invoice.items.reduce((sum, item) => sum + item.amount, 0);
        }
      `,
    },
    {
      name: 'Multiple components in file, all type-only',
      filename: '/project/components/reports/ReportComponents.tsx',
      code: `
        import type { ReportData } from '@/src/validation-schemas/domain/reports';

        export function ReportHeader({ report }: { report: ReportData }) {
          return <h1>{report.companyName}</h1>;
        }

        export function ReportSummary({ report }: { report: ReportData }) {
          return <div>{report.period.start}</div>;
        }
      `,
    },
    {
      name: 'Component using data from Convex query (trusted)',
      filename: '/project/components/users/UserList.tsx',
      code: `
        import type { User } from '@/src/table-schemas/users';
        import { useQuery } from 'convex/react';
        import { api } from '@/convex/_generated/api';

        export function UserList() {
          const users = useQuery(api.users.listUsers) ?? [];
          // Data from Convex is trusted - no validation needed
          return (
            <ul>
              {users.map((user: User) => (
                <li key={user._id}>{user.name}</li>
              ))}
            </ul>
          );
        }
      `,
    },
    {
      name: 'JSON.parse() should not trigger warning (not Zod validation)',
      filename: '/project/components/data/DataParser.tsx',
      code: `
        export function parseData(jsonString: string) {
          const data = JSON.parse(jsonString);
          return data;
        }
      `,
    },
    {
      name: 'Date.parse() should not trigger warning (not Zod validation)',
      filename: '/project/components/date/DateUtils.tsx',
      code: `
        export function parseTimestamp(dateString: string) {
          const timestamp = Date.parse(dateString);
          return timestamp;
        }
      `,
    },
    {
      name: 'Multiple JSON.parse() calls in component',
      filename: '/project/components/review/ReviewRenderer.tsx',
      code: `
        interface Props {
          metadata: string;
          config: string;
        }

        export function ReviewRenderer({ metadata, config }: Props) {
          const parsedMetadata = JSON.parse(metadata);
          const parsedConfig = JSON.parse(config);

          return (
            <div>
              <div>{parsedMetadata.name}</div>
              <div>{parsedConfig.setting}</div>
            </div>
          );
        }
      `,
    },
  ],
  invalid: [
    {
      name: 'Component with redundant validation',
      filename: '/project/components/dashboard/UserCard.tsx',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        function UserCard({ user }: { user: unknown }) {
          const result = UserSchema.safeParse(user);
          // WRONG: Data should already be validated by API/Convex
          if (!result.success) return null;
          return <div>{result.data.name}</div>;
        }
      `,
      errors: [
        {
          messageId: 'redundantValidation',
          data: {
            location: 'UserCard.tsx',
            methodName: 'safeParse',
          },
        },
      ],
    },
    {
      name: 'Utility function using .parse()',
      filename: '/project/src/utils/reportProcessing.ts',
      code: `
        import { ReportSchema } from '@/src/validation-schemas/domain/reports';

        export function processReport(data: unknown) {
          const validated = ReportSchema.parse(data);
          // WRONG: Utilities should receive already-validated data
          return validated;
        }
      `,
      errors: [
        {
          messageId: 'redundantValidation',
          data: {
            location: 'reportProcessing.ts',
            methodName: 'parse',
          },
        },
      ],
    },
    {
      name: 'Hook using .safeParse()',
      filename: '/project/hooks/useReportData.ts',
      code: `
        import { ReportSchema } from '@/src/validation-schemas/domain/reports';

        export function useReportData(data: unknown) {
          const result = ReportSchema.safeParse(data);
          // WRONG: Data from Convex/API is already validated
          return result.success ? result.data : null;
        }
      `,
      errors: [
        {
          messageId: 'redundantValidation',
          data: {
            location: 'useReportData.ts',
            methodName: 'safeParse',
          },
        },
      ],
    },
    {
      name: 'Component in app/ directory with validation',
      filename: '/project/app/dashboard/components/ReportCard.tsx',
      code: `
        import { ReportSchema } from '@/src/validation-schemas/domain/reports';

        export function ReportCard({ report }: { report: unknown }) {
          const result = ReportSchema.safeParse(report);
          // WRONG: Component should receive typed, validated data
          if (!result.success) return null;
          return <div>{result.data.companyName}</div>;
        }
      `,
      errors: [
        {
          messageId: 'redundantValidation',
          data: {
            location: 'ReportCard.tsx',
            methodName: 'safeParse',
          },
        },
      ],
    },
    {
      name: 'Multiple validation calls in component',
      filename: '/project/components/forms/DataDisplay.tsx',
      code: `
        import { UserSchema, ReportSchema } from '@/src/validation-schemas';

        export function DataDisplay({ user, report }: any) {
          const userResult = UserSchema.safeParse(user);
          const reportResult = ReportSchema.safeParse(report);
          // WRONG: Both validations redundant
          return <div>Data</div>;
        }
      `,
      errors: [
        {
          messageId: 'redundantValidation',
          data: {
            location: 'DataDisplay.tsx',
            methodName: 'safeParse',
          },
        },
        {
          messageId: 'redundantValidation',
          data: {
            location: 'DataDisplay.tsx',
            methodName: 'safeParse',
          },
        },
      ],
    },
    {
      name: 'Form component with zodResolver (exception - informational)',
      filename: '/project/components/forms/UserForm.tsx',
      code: `
        import { useForm } from 'react-hook-form';
        import { zodResolver } from '@hookform/resolvers/zod';
        import { UserSchema } from '@/src/validation-schemas/users';

        export function UserForm() {
          const form = useForm({
            resolver: zodResolver(UserSchema),
          });
          // Acceptable: Client-side validation for UX (but server still validates)
          return <form onSubmit={form.handleSubmit(() => {})}>...</form>;
        }
      `,
      errors: [
        {
          messageId: 'formValidationInfo',
        },
      ],
    },
    {
      name: 'Form component with manual validation (exception - informational)',
      filename: '/project/components/forms/ReportForm.tsx',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export function ReportForm() {
          const handleSubmit = (data: unknown) => {
            const result = UserSchema.safeParse(data);
            // Acceptable: Progressive enhancement for UX
            if (result.success) {
              submitToApi(result.data);
            }
          };

          return <form onSubmit={handleSubmit}>...</form>;
        }
      `,
      errors: [
        {
          messageId: 'formValidationInfo',
        },
      ],
    },
    {
      name: 'File with "form" in name using validation (exception - informational)',
      filename: '/project/components/userForm.tsx',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export function UserFormComponent() {
          const data = { name: 'test' };
          const result = UserSchema.safeParse(data);
          // Acceptable: Form file exception
        }
      `,
      errors: [
        {
          messageId: 'formValidationInfo',
        },
      ],
    },
    {
      name: 'Form in forms directory using validation (exception - informational)',
      filename: '/project/components/forms/CreateUser.tsx',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export default function CreateUser() {
          const validate = (data: unknown) => {
            return UserSchema.safeParse(data);
          };
          // Acceptable: In forms/ directory
        }
      `,
      errors: [
        {
          messageId: 'formValidationInfo',
        },
      ],
    },
    {
      name: 'Component with useForm import and validation (exception - informational)',
      filename: '/project/components/dashboard/Settings.tsx',
      code: `
        import { useForm } from 'react-hook-form';
        import { SettingsSchema } from '@/src/validation-schemas/settings';

        export function Settings() {
          const form = useForm();
          const validate = (data: unknown) => {
            return SettingsSchema.safeParse(data);
          };
          // Acceptable: Has useForm import (form context)
        }
      `,
      errors: [
        {
          messageId: 'formValidationInfo',
        },
      ],
    },
    {
      name: 'Component with namespace import from react-hook-form (exception - informational)',
      filename: '/project/components/forms/UserForm.tsx',
      code: `
        import * as form from 'react-hook-form';
        import { UserSchema } from '@/src/validation-schemas/users';

        export function UserForm() {
          const methods = form.useForm();
          const validate = (data: unknown) => {
            return UserSchema.safeParse(data);
          };
          // Acceptable: Has react-hook-form namespace import (form context)
        }
      `,
      errors: [
        {
          messageId: 'formValidationInfo',
        },
      ],
    },
  ],
});

describe('Validation utility file exclusion', () => {
  it('should allow validation in lib/validation.ts', () => {
    const code = `
      import { z } from 'zod';

      export function validateComponentData<T>(
        schema: z.ZodSchema<T>,
        data: unknown
      ): data is T {
        const result = schema.safeParse(data);
        return result.success;
      }
    `;

    const valid = [
      {
        code,
        filename: '/project/lib/validation.ts',
      },
    ];

    ruleTester.run('no-layer-3-validation', noLayer3Validation, {
      valid,
      invalid: [],
    });
  });

  it('should allow validation in utils/validation.ts', () => {
    const code = `
      import { MySchema } from './schemas';

      export function validateData(data: unknown) {
        return MySchema.safeParse(data);
      }
    `;

    const valid = [
      {
        code,
        filename: '/project/src/utils/validation.ts',
      },
    ];

    ruleTester.run('no-layer-3-validation', noLayer3Validation, {
      valid,
      invalid: [],
    });
  });

  it('should allow validation in helpers/validation.tsx', () => {
    const code = `
      import { z } from 'zod';

      export function createValidator<T>(schema: z.ZodSchema<T>) {
        return (data: unknown): data is T => {
          const result = schema.safeParse(data);
          return result.success;
        };
      }
    `;

    const valid = [
      {
        code,
        filename: '/project/helpers/validation.tsx',
      },
    ];

    ruleTester.run('no-layer-3-validation', noLayer3Validation, {
      valid,
      invalid: [],
    });
  });

  it('should still detect validation in non-utility files', () => {
    const code = `
      import { UserSchema } from './schemas';

      function UserCard({ user }: any) {
        const result = UserSchema.safeParse(user);
        return <div>{result.success ? user.name : 'Invalid'}</div>;
      }
    `;

    const invalid = [
      {
        code,
        filename: '/project/components/UserCard.tsx',
        errors: [
          {
            messageId: 'redundantValidation',
          },
        ],
      },
    ];

    ruleTester.run('no-layer-3-validation', noLayer3Validation, {
      valid: [],
      invalid,
    });
  });
});

/**
 * Test Coverage Summary:
 *
 * VALID CASES (10 tests):
 * 1. ✅ Component with type-only imports (correct pattern)
 * 2. ✅ Utility function with type-only imports
 * 3. ✅ Hook using type-only imports
 * 4. ✅ Files in API directory (Layer 1, not checked)
 * 5. ✅ Files in convex directory (Layer 2, not checked)
 * 6. ✅ Test files (excluded)
 * 7. ✅ Component in app directory with type-only imports
 * 8. ✅ Utility in lib directory with type-only imports
 * 9. ✅ Multiple components in file, all type-only
 * 10. ✅ Component using data from Convex query (trusted)
 *
 * INVALID CASES (10 tests):
 * 1. ❌ Component with redundant validation (warning)
 * 2. ❌ Utility function using .parse() (warning)
 * 3. ❌ Hook using .safeParse() (warning)
 * 4. ❌ Component in app/ directory with validation (warning)
 * 5. ❌ Multiple validation calls in component (warning)
 * 6. ⚠️  Form component with zodResolver (info - acceptable exception)
 * 7. ⚠️  Form component with manual validation (info - acceptable exception)
 * 8. ⚠️  File with "form" in name (info - acceptable exception)
 * 9. ⚠️  Form in forms directory (info - acceptable exception)
 * 10. ⚠️ Component with useForm import (info - acceptable exception)
 *
 * Edge Cases Covered:
 * - Components in different locations (components/, app/, hooks/)
 * - Utilities in different locations (src/utils/, lib/)
 * - Form detection: filename, directory, imports
 * - Different validation methods (.safeParse, .parse)
 * - Multiple validation calls in same file
 * - Excluded directories (app/api/, convex/, tests)
 * - Different message types (warning vs informational)
 *
 * Form Detection Strategy:
 * 1. Filename contains "form" (case-insensitive)
 * 2. Path contains "form" or "forms" directory
 * 3. Imports from react-hook-form or @hookform/resolvers/zod
 * 4. Imports specific identifiers: useForm, FormProvider, zodResolver
 *
 * Message Strategy:
 * - Non-form validation: Warning (redundantValidation) - should be fixed
 * - Form validation: Info (formValidationInfo) - acceptable but note server validation
 *
 * Implementation Notes:
 * - Uses 'suggestion' severity (not 'problem') - optimization, not breaking
 * - Warns about bundle size impact for form validation
 * - Emphasizes trust model (data already validated at boundaries)
 * - Clear fix instructions for non-form cases
 * - Security reminder for form cases (server must validate)
 */
