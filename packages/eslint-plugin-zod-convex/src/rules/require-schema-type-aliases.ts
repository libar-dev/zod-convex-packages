/**
 * @file ESLint rule to enforce type alias usage in hybrid validation pattern
 *
 * Prevents using z.infer<typeof Schema> with type-only imports, which breaks
 * TypeScript compilation because typeof requires runtime values.
 *
 * Enforces correct hybrid pattern:
 * - Schema files: Export both schema AND type alias
 * - Consumer files: Import type alias, not schema with typeof
 */
import type { TSESTree } from '@typescript-eslint/types';
import { ESLintUtils, type TSESLint } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
  name => `https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#${name}`
);

/** Tracks imported schemas from validation-schemas files */
export interface SchemaImportInfo {
  schemaName: string;
  source: string;
  isTypeOnly: boolean;
}

export default createRule({
  name: 'require-schema-type-aliases',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce type alias exports from schema files and correct usage in hybrid validation pattern',
    },
    fixable: undefined, // Autofixing disabled - requires schema file changes
    schema: [],
    messages: {
      typeOnlyWithTypeof:
        'Cannot use z.infer<typeof {{schemaName}}> with type-only import.\n\n' +
        'Schema imported as type-only but used with typeof operator.\n' +
        'The typeof operator requires a runtime value, but type-only imports are erased at compile time.\n\n' +
        'Fix: Import the type alias instead:\n' +
        "  - import type { {{schemaName}} } from '{{source}}'\n" +
        "  + import type { {{typeAlias}} } from '{{source}}'\n\n" +
        'And update handler args:\n' +
        '  - args: z.infer<typeof {{schemaName}}>\n' +
        '  + args: {{typeAlias}}\n\n' +
        'Note: Schema file must export the type alias:\n' +
        '  export type {{typeAlias}} = z.infer<typeof {{schemaName}}>;',
    },
  },
  defaultOptions: [],

  create(context): TSESLint.RuleListener {
    const filename = context.filename || context.getFilename();
    const fn = filename.replace(/\\/g, '/');

    // Only check convex directory files (excluding _generated and tests)
    if (
      !fn.includes('/convex/') ||
      fn.includes('/_generated/') ||
      /\.(test|spec)\.ts$/.test(fn)
    ) {
      return {};
    }

    // Track schema imports from validation-schemas
    const schemaImports = new Map<string, SchemaImportInfo>();

    /**
     * Derives expected type alias name from schema name
     * Examples:
     *   RouteSingleEventArgsSchema → RouteSingleEventArgs
     *   CreateInvoiceArgsSchema → CreateInvoiceArgs
     *   UsersTableSchema → User (special case for table schemas)
     */
    function getTypeAliasName(schemaName: string): string {
      // Handle table schemas: UsersTableSchema → User (singular)
      if (schemaName.endsWith('TableSchema')) {
        const tableName = schemaName.replace(/TableSchema$/, '');
        // Simple singularization (covers most cases)
        if (tableName.endsWith('s')) {
          return tableName.slice(0, -1);
        }
        return tableName;
      }

      // Standard pattern: FooArgsSchema → FooArgs
      return schemaName.replace(/Schema$/, '');
    }

    /**
     * Checks if a TSTypeReference node represents z.infer<typeof SchemaName>
     */
    function isZodInferWithTypeof(node: TSESTree.TSTypeReference): {
      isMatch: boolean;
      schemaName?: string;
    } {
      // Check for z.infer<...> pattern
      if (
        node.typeName.type !== 'TSQualifiedName' ||
        node.typeName.left.type !== 'Identifier' ||
        node.typeName.left.name !== 'z' ||
        node.typeName.right.type !== 'Identifier' ||
        node.typeName.right.name !== 'infer'
      ) {
        return { isMatch: false };
      }

      // Check if type parameter is typeof SchemaName
      if (!node.typeArguments || node.typeArguments.params.length !== 1) {
        return { isMatch: false };
      }

      const typeParam = node.typeArguments.params[0];
      if (!typeParam || typeParam.type !== 'TSTypeQuery') {
        return { isMatch: false };
      }

      // Type guard for TSTypeQuery
      if (typeParam.exprName.type !== 'Identifier') {
        return { isMatch: false };
      }

      const schemaName = typeParam.exprName.name;
      return { isMatch: true, schemaName };
    }

    return {
      ImportDeclaration(node: TSESTree.ImportDeclaration): void {
        const source = node.source.value;
        if (
          typeof source !== 'string' ||
          !(
            source.includes('validation-schemas') ||
            source.includes('table-schemas')
          )
        ) {
          return;
        }

        // Track type-only schema imports
        const isTypeOnly = node.importKind === 'type';

        for (const specifier of node.specifiers) {
          if (
            specifier.type === 'ImportSpecifier' &&
            specifier.imported.type === 'Identifier'
          ) {
            const importedName = specifier.imported.name;

            // Track schemas (names ending in "Schema")
            if (importedName.endsWith('Schema')) {
              schemaImports.set(importedName, {
                schemaName: importedName,
                source,
                isTypeOnly,
              });
            }
          }
        }
      },

      TSTypeReference(node: TSESTree.TSTypeReference): void {
        const { isMatch, schemaName } = isZodInferWithTypeof(node);

        if (!isMatch || !schemaName) {
          return;
        }

        // Check if this schema was imported as type-only
        const importInfo = schemaImports.get(schemaName);

        if (importInfo && importInfo.isTypeOnly) {
          const typeAlias = getTypeAliasName(schemaName);

          context.report({
            node,
            messageId: 'typeOnlyWithTypeof',
            data: {
              schemaName,
              typeAlias,
              source: importInfo.source,
            },
          });
        }
      },
    };
  },
});
