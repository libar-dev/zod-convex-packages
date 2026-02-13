/**
 * @fileoverview Prevent runtime Zod imports in Convex directory (Layer 2 enforcement)
 *
 * Enforces Layer 2 (Internal Boundary) of the 3-layer trust boundary model.
 * Convex runtime has 64MB memory limit - including Zod adds 20-30MB to bundle.
 *
 * DETECTS:
 *   - import { z } from 'zod' (non-type-only imports)
 *   - import { zodToConvex } from '@libar-dev/zod-convex-core'
 *   - Mixed imports combining runtime and type-only
 *
 * ALLOWS:
 *   - import type { z } from 'zod' (type-only imports - erased at compile time)
 *   - Generated validators from convex/generatedValidators/
 *   - Test files (*.test.ts, *.spec.ts)
 *   - _generated/ directory
 *   - Files with recognized @architectural-directive comments
 *
 * MIGRATION PATH:
 *   1. Extract schema to src/validation-schemas/domain/mySchema.ts
 *   2. Generate validators: npx zod-convex-gen
 *   3. Import generated: import { mySchemaFields } from '../generatedValidators/mySchema'
 *   4. Import types: import type { MySchema } from '../../src/validation-schemas/domain/mySchema'
 *   5. Use hybrid pattern: args: mySchemaFields, handler: (ctx, args: MySchemaType) => {...}
 */
import type { TSESTree } from '@typescript-eslint/types';
import { ESLintUtils, type TSESLint } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
  name => `https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#${name}`
);

/**
 * Detects if an import specifier is a runtime (non-type-only) import
 */
function isRuntimeImport(
  node: TSESTree.ImportDeclaration,
  specifier: TSESTree.ImportClause
): boolean {
  // Check if entire import is type-only
  if (node.importKind === 'type') {
    return false;
  }

  // Check if individual specifier is type-only
  if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') {
    return false;
  }

  return true;
}

/**
 * Checks if code has an architectural directive that allows runtime Zod usage
 *
 * Scans the preceding 1000 characters of code for architectural directive comments.
 * This matches the proven pattern from the main codebase's prevent-unsafe-patterns rule.
 * Increased from 500 to 1000 to accommodate file-level directives with multiple imports.
 *
 * @param text - Full source code text
 * @param node - AST node to check
 * @param allowedDirectives - Array of directive type names (without @architectural-directive: prefix)
 * @returns true if any allowed directive is found in preceding context
 */
function hasArchitecturalDirective(
  text: string,
  node: TSESTree.Node,
  allowedDirectives: string[]
): boolean {
  const nodeStart = node.range?.[0] ?? 0;
  const precedingText = text.substring(
    Math.max(0, nodeStart - 1000),
    nodeStart
  );

  return allowedDirectives.some(directive =>
    precedingText.includes(`@architectural-directive: ${directive}`)
  );
}

export default createRule({
  name: 'no-runtime-zod-in-convex',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Prevent runtime Zod imports in Convex directory to avoid memory limit issues',
    },
    fixable: undefined, // Manual fixes required
    schema: [],
    messages: {
      runtimeZodImport:
        'Runtime Zod import detected in Convex directory.\n\n' +
        'Convex runtime has a 64MB memory limit. Including Zod adds 20-30MB to the bundle.\n\n' +
        'Fix: Use hybrid validation pattern OR document with architectural directive:\n' +
        "1. Import validators: import { {{validatorName}} } from '../generatedValidators/...'\n" +
        "2. Import types: import type { {{typeName}} } from '../../src/validation-schemas/...'\n" +
        '3. Use in function: args: {{validatorName}}, handler: (ctx, args: {{typeName}}) => {...}\n\n' +
        'OR if intentional (e.g., validating external component responses):\n' +
        '/**\n' +
        ' * @architectural-directive: workflow-step-validation\n' +
        ' * Reason: [Why runtime Zod is required]\n' +
        ' * Impact: [What this enables]\n' +
        ' */\n\n' +
        'Reference: https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#no-runtime-zod-in-convex',

      runtimeConversionImport:
        'Runtime Zod conversion function detected in Convex directory.\n\n' +
        'Importing {{importedName}} adds Zod to the runtime bundle (20-30MB overhead).\n\n' +
        'Fix: Use generated validators instead:\n' +
        '1. Extract schema to src/validation-schemas/: export const {{schemaName}} = z.object({...}).strict();\n' +
        '2. Generate validators: npm run generate:validators\n' +
        "3. Import generated: import { {{validatorName}} } from '../generatedValidators/...'\n" +
        '4. Use directly: args: {{validatorName}}\n\n' +
        'OR if intentional: Add @architectural-directive comment (see README)\n\n' +
        'Reference: https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#no-runtime-zod-in-convex',

      mixedZodImport:
        'Mixed runtime and type-only Zod imports detected.\n\n' +
        'This import combines runtime imports ({{runtimeImports}}) with type-only imports.\n' +
        'Runtime Zod imports add 20-30MB to the Convex bundle.\n\n' +
        'Fix: Use type-only imports only:\n' +
        "  - import { z } from 'zod'\n" +
        "  + import type { z } from 'zod'\n\n" +
        'OR if intentional: Add @architectural-directive comment (see README)\n\n' +
        'Reference: https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#no-runtime-zod-in-convex',
    },
  },
  defaultOptions: [],

  create(context): TSESLint.RuleListener {
    const filename = context.filename || context.getFilename();
    const fn = filename.replace(/\\/g, '/');

    // Only check files in convex/ directory
    if (!fn.includes('/convex/')) {
      return {};
    }

    // Exclude _generated/ directory and test files
    if (fn.includes('/_generated/') || /\.(test|spec)\.ts$/.test(fn)) {
      return {};
    }

    // context.sourceCode is the modern API (ESLint 8.40+/9+); getSourceCode() is the fallback
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    const text = sourceCode.getText();

    // Architectural directives that allow runtime Zod usage
    const allowedDirectives = [
      'workflow-step-validation', // Validating external component responses
      'validation-at-boundary', // Hybrid pattern with generated validators
      'schema-composition-utility', // Zod composition utilities
      'test-enforcement-safe', // Test mocks requiring runtime Zod
      'schema-infrastructure', // Schema factory utilities
      'workflow-validation-infrastructure', // Workflow validation helpers
      'projection-validation-infrastructure', // CQRS projection helpers
      'ai-response-normalization', // AI response validation
      'test-infrastructure', // Testing utilities
    ];

    return {
      ImportDeclaration(node: TSESTree.ImportDeclaration): void {
        const source = node.source.value;

        if (typeof source !== 'string') {
          return;
        }

        // Check for runtime Zod imports
        if (source === 'zod' || source.startsWith('zod/')) {
          const runtimeImports: string[] = [];

          for (const specifier of node.specifiers) {
            if (isRuntimeImport(node, specifier)) {
              if (specifier.type === 'ImportSpecifier') {
                const importedName =
                  specifier.imported.type === 'Identifier'
                    ? specifier.imported.name
                    : specifier.imported.value;
                runtimeImports.push(importedName);
              } else if (specifier.type === 'ImportDefaultSpecifier') {
                runtimeImports.push('default');
              } else if (specifier.type === 'ImportNamespaceSpecifier') {
                runtimeImports.push('*');
              }
            }
          }

          if (runtimeImports.length > 0) {
            // Check for architectural directive
            if (hasArchitecturalDirective(text, node, allowedDirectives)) {
              return; // Directive found - allow runtime Zod
            }

            // Derive names for fix suggestion
            const validatorName = 'schemaFields';
            const typeName = 'SchemaType';

            context.report({
              node,
              messageId:
                runtimeImports.length === node.specifiers.length
                  ? 'runtimeZodImport'
                  : 'mixedZodImport',
              data: {
                validatorName,
                typeName,
                runtimeImports: runtimeImports.join(', '),
              },
            });
          }
        }

        // Check for runtime Zod conversion function imports
        if (source === '@libar-dev/zod-convex-core') {
          const conversionFunctions = ['zodToConvex', 'zodToConvexFields'];
          const runtimeConversions: string[] = [];

          for (const specifier of node.specifiers) {
            if (
              specifier.type === 'ImportSpecifier' &&
              isRuntimeImport(node, specifier)
            ) {
              const importedName =
                specifier.imported.type === 'Identifier'
                  ? specifier.imported.name
                  : specifier.imported.value;
              if (conversionFunctions.includes(importedName)) {
                runtimeConversions.push(importedName);
              }
            }
          }

          if (runtimeConversions.length > 0) {
            // Check for architectural directive
            if (hasArchitecturalDirective(text, node, allowedDirectives)) {
              return; // Directive found - allow runtime conversion functions
            }

            // Try to derive meaningful names from context
            const schemaName = 'MyArgsSchema';
            const validatorName = 'myArgsFields';

            for (const funcName of runtimeConversions) {
              context.report({
                node,
                messageId: 'runtimeConversionImport',
                data: {
                  importedName: funcName,
                  schemaName,
                  validatorName,
                },
              });
            }
          }
        }
      },
    };
  },
});
