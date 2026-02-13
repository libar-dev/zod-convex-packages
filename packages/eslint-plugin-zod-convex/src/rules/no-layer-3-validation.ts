/**
 * @fileoverview Prevent redundant validation in trusted zones (Layer 3 enforcement)
 *
 * Enforces Layer 3 (Trusted Zone) of the 3-layer trust boundary model.
 * Data in components/utilities should already be validated by API routes (Layer 1)
 * or Convex functions (Layer 2).
 *
 * DETECTS:
 *   - .safeParse() or .parse() calls in components/, app/, lib/, hooks/
 *   - Runtime validation on data that should already be validated
 *
 * ALLOWS:
 *   - Form validation (progressive enhancement for UX)
 *     Detected via: react-hook-form imports, zodResolver usage, *Form.tsx filenames
 *   - Validation utility files (lib/validation.ts, utils/validation.ts)
 *   - Test files (*.test.ts, *.spec.ts)
 *
 * EXCEPTION: Client-Side Forms
 *   Form validation for UX is acceptable, but triggers informational message:
 *   - Reminder that server MUST still validate (security)
 *   - Bundle size consideration
 *   - Progressive enhancement best practice
 *
 * FIX PATTERN:
 *   ❌ WRONG: Runtime validation in component
 *      function UserCard({ user }: { user: unknown }) {
 *        const result = UserSchema.safeParse(user);
 *        // ...
 *      }
 *
 *   ✅ RIGHT: Type-only imports
 *      import type { User } from '@/src/validation-schemas/users';
 *      function UserCard({ user }: { user: User }) {
 *        // Trust validated data from API/Convex
 *      }
 *
 */
import type { TSESTree } from '@typescript-eslint/types';
import { ESLintUtils, type TSESLint } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
  name => `https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#${name}`
);

/**
 * Directories that constitute the trusted zone (Layer 3)
 * Data in these locations should already be validated by external or internal boundaries
 */
const TRUSTED_ZONE_DIRECTORIES = [
  '/components/', // React components
  '/hooks/', // React hooks
  '/src/utils/', // Utility functions
  '/src/lib/', // Library functions
  '/lib/', // Alternative library location
];

/**
 * Zod validation methods that indicate runtime validation
 */
const VALIDATION_METHODS = ['safeParse', 'parse'];

/**
 * Form-related import identifiers (react-hook-form)
 */
const FORM_RELATED_IMPORTS = [
  'useForm',
  'FormProvider',
  'useFormContext',
  'Controller',
  'zodResolver',
];

/**
 * Checks if filename is in a trusted zone directory
 */
function isTrustedZoneFile(filename: string): boolean {
  const fn = filename.replace(/\\/g, '/');

  // Check if in app/ directory but NOT in app/api/ (which is Layer 1)
  if (fn.includes('/app/') && !fn.includes('/app/api/')) {
    return true;
  }

  // Check if in any trusted zone directory
  return TRUSTED_ZONE_DIRECTORIES.some(dir => fn.includes(dir));
}

/**
 * Checks if filename or content suggests form-related code
 */
function isFormRelatedFile(filename: string): boolean {
  const fn = filename.replace(/\\/g, '/').toLowerCase();
  const parts = fn.split('/');
  const lastPart = parts[parts.length - 1] || '';

  // Check for "form" in filename itself (not just in path)
  // This prevents false positives like "components/forms/DataDisplay.tsx"
  // where "forms" is just a directory but file isn't actually a form
  return (
    lastPart.includes('form.') || // ReportForm.tsx, userForm.ts
    lastPart.startsWith('form') || // formUtils.ts
    (parts.includes('forms') &&
      (lastPart.includes('form') ||
        lastPart.includes('create') ||
        lastPart.includes('edit')))
  );
}

/**
 * Checks if file is a validation utility library
 * These files provide validation infrastructure (type guards, helpers)
 * rather than performing business validation
 */
function isValidationUtilityFile(filename: string): boolean {
  const normalized = filename.toLowerCase().replace(/\\/g, '/');

  // Exclude validation utility libraries in common locations
  if (
    normalized.includes('/lib/validation.') ||
    normalized.includes('/utils/validation.') ||
    normalized.includes('/helpers/validation.')
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if a call expression is a Zod validation (.safeParse or .parse)
 * Excludes built-in JavaScript methods like JSON.parse() and Date.parse()
 */
function isValidationCall(node: TSESTree.CallExpression): boolean {
  if (node.callee.type !== 'MemberExpression') {
    return false;
  }

  const { object, property } = node.callee;

  // Exclude built-in JavaScript parse methods
  if (
    object.type === 'Identifier' &&
    (object.name === 'JSON' || object.name === 'Date') &&
    property.type === 'Identifier' &&
    property.name === 'parse'
  ) {
    return false; // Not Zod validation
  }

  return (
    property.type === 'Identifier' && VALIDATION_METHODS.includes(property.name)
  );
}

/**
 * Checks if a node is within a zodResolver call
 * zodResolver(Schema) triggers Schema validation, so we need to detect this pattern
 */
function isWithinZodResolver(
  node: TSESTree.Node,
  ancestors: TSESTree.Node[]
): boolean {
  // Walk up the AST to find if we're inside a zodResolver call
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const ancestor = ancestors[i];

    // Check if this is a CallExpression with zodResolver
    if (ancestor && ancestor.type === 'CallExpression') {
      const callExpr = ancestor as TSESTree.CallExpression;

      if (
        callExpr.callee.type === 'Identifier' &&
        callExpr.callee.name === 'zodResolver'
      ) {
        return true;
      }
    }
  }

  return false;
}

export default createRule({
  name: 'no-layer-3-validation',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Prevent redundant runtime validation in trusted zone (Layer 3) where data is already validated',
    },
    fixable: undefined, // Manual fixes required
    schema: [],
    messages: {
      redundantValidation:
        'Runtime validation detected in trusted zone.\n\n' +
        'Data in components and utilities should already be validated by API routes or Convex functions.\n\n' +
        'Location: {{location}}\n' +
        'Validation call: {{methodName}}\n\n' +
        'Fix:\n' +
        '1. Remove runtime validation\n' +
        '2. Use type-only imports instead:\n' +
        "   import type { MyData } from '@/src/validation-schemas/...'\n" +
        '3. Trust that data came from validated source (API/Convex)\n\n' +
        'Reference: https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#no-layer-3-validation',

      formValidationInfo:
        'Client-side validation detected in form component.\n\n' +
        'This is acceptable for progressive enhancement (UX), but remember:\n' +
        '- Server MUST still validate (never trust client-side validation for security)\n' +
        '- This adds to bundle size - consider if UX benefit justifies the cost\n\n' +
        'Current usage appears to be form-related, which is an acceptable exception.\n\n' +
        'Reference: https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#no-layer-3-validation',
    },
  },
  defaultOptions: [],

  create(context): TSESLint.RuleListener {
    const filename = context.filename || context.getFilename();

    // Only check files in trusted zone
    if (!isTrustedZoneFile(filename)) {
      return {};
    }

    // Skip validation utility files
    if (isValidationUtilityFile(filename)) {
      return {};
    }

    // Exclude test files
    if (/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filename)) {
      return {};
    }

    // Track form-related imports
    const formImports = new Set<string>();
    const isFormFile = isFormRelatedFile(filename);

    return {
      ImportDeclaration(node: TSESTree.ImportDeclaration): void {
        const source = node.source.value;

        // Track react-hook-form imports
        if (
          typeof source === 'string' &&
          (source === 'react-hook-form' || source === '@hookform/resolvers/zod')
        ) {
          for (const specifier of node.specifiers) {
            if (specifier.type === 'ImportSpecifier') {
              const importedName =
                specifier.imported.type === 'Identifier'
                  ? specifier.imported.name
                  : specifier.imported.value;
              formImports.add(importedName);
            } else if (specifier.type === 'ImportDefaultSpecifier') {
              formImports.add('default');
            } else if (specifier.type === 'ImportNamespaceSpecifier') {
              formImports.add(specifier.local.name);
            }
          }
        }
      },

      CallExpression(node: TSESTree.CallExpression): void {
        // Get ancestors for context checking
        const ancestors = context.sourceCode.getAncestors(node);

        // Check if this is zodResolver call (form validation pattern)
        if (
          node.callee.type === 'Identifier' &&
          node.callee.name === 'zodResolver'
        ) {
          // zodResolver usage is acceptable form validation
          context.report({
            node,
            messageId: 'formValidationInfo',
            data: {},
          });
          return;
        }

        // Check if this is a validation call
        if (!isValidationCall(node)) {
          return;
        }

        // Check if we're within a zodResolver call
        const withinZodResolver = isWithinZodResolver(node, ancestors);

        // Determine if this is form-related context
        const isFormContext =
          withinZodResolver ||
          isFormFile ||
          formImports.size > 0 ||
          FORM_RELATED_IMPORTS.some(name => formImports.has(name));

        // Get method name for error message
        const methodName =
          node.callee.type === 'MemberExpression' &&
          node.callee.property.type === 'Identifier'
            ? node.callee.property.name
            : 'validation';

        // Get location description
        const location =
          filename.replace(/\\/g, '/').split('/').pop() || filename;

        // Report based on context
        if (isFormContext) {
          // Form validation: Informational message only
          context.report({
            node,
            messageId: 'formValidationInfo',
            data: {},
          });
        } else {
          // Regular validation: Warning about redundancy
          context.report({
            node,
            messageId: 'redundantValidation',
            data: {
              location,
              methodName,
            },
          });
        }
      },
    };
  },
});
