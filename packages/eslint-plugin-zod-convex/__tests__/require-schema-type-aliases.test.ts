/**
 * @file Tests for require-schema-type-aliases ESLint rule
 *
 * Tests validation of hybrid validation pattern:
 * - Schema files must export type aliases
 * - Consumer files must import type aliases (not use z.infer<typeof>)
 */
import { RuleTester } from '@typescript-eslint/rule-tester';
import requireSchemaTypeAliases from '../src/rules/require-schema-type-aliases.js';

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

ruleTester.run('require-schema-type-aliases', requireSchemaTypeAliases, {
  valid: [
    {
      name: 'Type alias import with correct usage',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import type { MyArgs } from '../../src/validation-schemas/domain/mySchema';

        export const myMutation = mutation({
          args: myArgsFields,
          handler: async (ctx, args: MyArgs) => {
            // Correct: using type alias
          }
        });
      `,
    },
    {
      name: 'Runtime schema import (not type-only)',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import { MyArgsSchema } from '../../src/validation-schemas/domain/mySchema';
        import { zodToConvex } from '@libar-dev/zod-convex-core';

        export const myMutation = mutation({
          args: zodToConvex(MyArgsSchema),
          handler: async (ctx, args) => {
            // Allowed: runtime import for zodToConvex
          }
        });
      `,
    },
    {
      name: 'File outside convex directory',
      filename: '/project/src/utils/helpers.ts',
      code: `
        import type { MySchema } from '../schemas/mySchema';
        type MyType = z.infer<typeof MySchema>;
      `,
    },
    {
      name: 'Test file (excluded)',
      filename: '/project/convex/domain/myFunction.test.ts',
      code: `
        import type { MySchema } from '../../src/validation-schemas/domain/mySchema';
        type MyType = z.infer<typeof MySchema>;
      `,
    },
  ],
  invalid: [
    {
      name: 'Type-only schema import with z.infer<typeof>',
      filename: '/project/convex/domain/myFunction.ts',
      code: `
        import type { MyArgsSchema } from '../../src/validation-schemas/domain/mySchema';

        export const myMutation = mutation({
          args: myArgsFields,
          handler: async (ctx, args: z.infer<typeof MyArgsSchema>) => {
            // WRONG: Using z.infer<typeof> with type-only import
          }
        });
      `,
      errors: [
        {
          messageId: 'typeOnlyWithTypeof',
          data: {
            schemaName: 'MyArgsSchema',
            typeAlias: 'MyArgs',
            source: '../../src/validation-schemas/domain/mySchema',
          },
        },
      ],
    },
    {
      name: 'Multiple violations in same file',
      filename: '/project/convex/domain/complexFunction.ts',
      code: `
        import type { FooArgsSchema, BarArgsSchema } from '../../src/validation-schemas/domain/schemas';

        type FooArgs = z.infer<typeof FooArgsSchema>;
        type BarArgs = z.infer<typeof BarArgsSchema>;
      `,
      errors: [
        {
          messageId: 'typeOnlyWithTypeof',
          data: {
            schemaName: 'FooArgsSchema',
            typeAlias: 'FooArgs',
            source: '../../src/validation-schemas/domain/schemas',
          },
        },
        {
          messageId: 'typeOnlyWithTypeof',
          data: {
            schemaName: 'BarArgsSchema',
            typeAlias: 'BarArgs',
            source: '../../src/validation-schemas/domain/schemas',
          },
        },
      ],
    },
    {
      name: 'Table schema pattern (singular type alias)',
      filename: '/project/convex/queries/getUser.ts',
      code: `
        import type { UsersTableSchema } from '../../src/table-schemas/users';

        type User = z.infer<typeof UsersTableSchema>;
      `,
      errors: [
        {
          messageId: 'typeOnlyWithTypeof',
          data: {
            schemaName: 'UsersTableSchema',
            typeAlias: 'User', // Singular form
            source: '../../src/table-schemas/users',
          },
        },
      ],
    },
  ],
});

/**
 * Known Limitations (not yet detected):
 * - Renamed imports: import type { Schema as MySchema }
 * - Namespace imports: import type * as schemas
 * - Nested schema references: z.infer<typeof parent.schema>
 */
