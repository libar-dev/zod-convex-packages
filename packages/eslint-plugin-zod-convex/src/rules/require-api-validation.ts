/**
 * @file ESLint rule to enforce API route validation at external boundaries
 *
 * Enforces Layer 1 (External Boundary - VALIDATE) of the 3-layer trust
 * boundary validation architecture by ensuring all API route handlers
 * validate external input with .safeParse() or .parse() before processing.
 *
 * This prevents security vulnerabilities from trusting unvalidated external data.
 *
 */
import type { TSESTree } from '@typescript-eslint/types';
import { ESLintUtils, type TSESLint } from '@typescript-eslint/utils';

const createRule = ESLintUtils.RuleCreator(
  name => `https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#${name}`
);

/**
 * HTTP method names that indicate API route handlers
 */
const HTTP_METHODS = [
  'GET',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
  'HEAD',
  'OPTIONS',
];

/**
 * Request data extraction methods that require validation
 */
const REQUEST_DATA_METHODS = [
  'json',
  'formData',
  'text',
  'arrayBuffer',
  'blob',
];

/**
 * Zod validation methods that satisfy the validation requirement
 */
const VALIDATION_METHODS = ['safeParse', 'parse'];

/**
 * Checks if filename matches API route patterns
 */
function isApiRouteFile(filename: string): boolean {
  const fn = filename.replace(/\\/g, '/');

  // Next.js App Router pattern: app/api/**/route.ts
  if (fn.includes('/app/api/') && fn.endsWith('/route.ts')) {
    return true;
  }

  // Next.js Pages Router pattern: pages/api/**/*.ts
  if (fn.includes('/pages/api/') && /\.ts$/.test(fn)) {
    return true;
  }

  // Webhook handlers: any file with "webhook" in the name
  if (fn.includes('webhook')) {
    return true;
  }

  return false;
}

/**
 * Checks if a function name is an HTTP method handler
 */
function isHttpMethodHandler(name: string): boolean {
  return HTTP_METHODS.includes(name);
}

/**
 * Checks if a call expression is a request data extraction
 * (request.json(), formData(), etc.)
 */
function isRequestDataCall(node: TSESTree.CallExpression): boolean {
  if (node.callee.type !== 'MemberExpression') {
    return false;
  }

  const { object, property } = node.callee;

  // Check if it's request.method() or req.method()
  if (
    object.type === 'Identifier' &&
    (object.name === 'request' || object.name === 'req') &&
    property.type === 'Identifier' &&
    REQUEST_DATA_METHODS.includes(property.name)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if a member expression is accessing request data properties
 * (req.body, req.query, etc.) - Pages Router pattern
 */
function isRequestDataAccess(node: TSESTree.MemberExpression): boolean {
  const { object, property } = node;

  // Check for req.body or req.query (Pages Router)
  if (
    object.type === 'Identifier' &&
    (object.name === 'req' || object.name === 'request') &&
    property.type === 'Identifier' &&
    (property.name === 'body' || property.name === 'query')
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if a call expression is a Zod validation (.safeParse or .parse)
 */
function isValidationCall(node: TSESTree.CallExpression): boolean {
  if (node.callee.type !== 'MemberExpression') {
    return false;
  }

  const { property } = node.callee;

  return (
    property.type === 'Identifier' && VALIDATION_METHODS.includes(property.name)
  );
}

/**
 * Information about an API handler function
 */
interface HandlerInfo {
  name: string;
  node:
    | TSESTree.FunctionDeclaration
    | TSESTree.FunctionExpression
    | TSESTree.ArrowFunctionExpression;
  hasRequestData: boolean;
  hasValidation: boolean;
}

export default createRule({
  name: 'require-api-validation',
  meta: {
    type: 'problem',
    docs: {
      description:
        'Enforce Zod validation for all API route handlers that read request data',
    },
    fixable: undefined, // Manual fixes required
    schema: [],
    messages: {
      missingValidation:
        'API route handler missing input validation.\n\n' +
        'External data cannot be trusted. All API routes MUST validate input with Zod schemas.\n\n' +
        'Current handler: {{handlerName}}\n' +
        'Missing validation for request data.\n\n' +
        'Fix: Add Zod validation:\n' +
        "1. Import schema: import { MySchema } from '@/src/validation-schemas/...'\n" +
        '2. Get request data: const body = await request.json()\n' +
        '3. Validate:\n' +
        '   const result = MySchema.safeParse(body);\n' +
        '   if (!result.success) {\n' +
        '     return NextResponse.json({ error: result.error }, { status: 400 });\n' +
        '   }\n' +
        '4. Use validated data: const data = result.data\n\n' +
        'Reference: https://github.com/libar-dev/zod-convex-packages/tree/main/packages/eslint-plugin-zod-convex#require-api-validation',
    },
  },
  defaultOptions: [],

  create(context): TSESLint.RuleListener {
    const filename = context.filename || context.getFilename();

    // Only check API route files
    if (!isApiRouteFile(filename)) {
      return {};
    }

    // Track handlers and their validation state
    const handlers = new Map<TSESTree.Node, HandlerInfo>();
    let currentHandler: HandlerInfo | null = null;

    return {
      // Detect exported HTTP method handlers
      ExportNamedDeclaration(node: TSESTree.ExportNamedDeclaration): void {
        if (!node.declaration) {
          return;
        }

        // Handle: export async function POST(request: Request) { ... }
        if (
          node.declaration.type === 'FunctionDeclaration' &&
          node.declaration.id &&
          node.declaration.async
        ) {
          const funcName = node.declaration.id.name;

          if (isHttpMethodHandler(funcName)) {
            const handlerInfo: HandlerInfo = {
              name: funcName,
              node: node.declaration,
              hasRequestData: false,
              hasValidation: false,
            };

            handlers.set(node.declaration, handlerInfo);
          }
        }

        // Handle: export const POST = async (request: Request) => { ... }
        if (node.declaration.type === 'VariableDeclaration') {
          for (const declarator of node.declaration.declarations) {
            if (
              declarator.id.type === 'Identifier' &&
              isHttpMethodHandler(declarator.id.name) &&
              declarator.init &&
              (declarator.init.type === 'ArrowFunctionExpression' ||
                declarator.init.type === 'FunctionExpression')
            ) {
              const handlerInfo: HandlerInfo = {
                name: declarator.id.name,
                node: declarator.init,
                hasRequestData: false,
                hasValidation: false,
              };

              handlers.set(declarator.init, handlerInfo);
            }
          }
        }
      },

      // Detect default-exported handlers (Pages Router pattern)
      ExportDefaultDeclaration(node: TSESTree.ExportDefaultDeclaration): void {
        // Handle: export default function handler(req, res) { ... }
        if (node.declaration.type === 'FunctionDeclaration') {
          const funcName = node.declaration.id?.name || 'handler';

          const handlerInfo: HandlerInfo = {
            name: funcName,
            node: node.declaration,
            hasRequestData: false,
            hasValidation: false,
          };

          handlers.set(node.declaration, handlerInfo);
        }

        // Handle: export default async (req, res) => { ... }
        if (
          node.declaration.type === 'ArrowFunctionExpression' ||
          node.declaration.type === 'FunctionExpression'
        ) {
          const handlerInfo: HandlerInfo = {
            name: 'handler',
            node: node.declaration,
            hasRequestData: false,
            hasValidation: false,
          };

          handlers.set(node.declaration, handlerInfo);
        }
      },

      // Track when we enter a handler function
      ':function'(node: TSESTree.Node): void {
        if (
          node.type === 'FunctionDeclaration' ||
          node.type === 'FunctionExpression' ||
          node.type === 'ArrowFunctionExpression'
        ) {
          const handlerInfo = handlers.get(node);
          if (handlerInfo) {
            currentHandler = handlerInfo;
          }
        }
      },

      // Track when we exit a handler function
      ':function:exit'(node: TSESTree.Node): void {
        if (currentHandler && currentHandler.node === node) {
          currentHandler = null;
        }
      },

      // Detect request data calls and validation calls
      CallExpression(node: TSESTree.CallExpression): void {
        if (!currentHandler) {
          return;
        }

        // Check for request data extraction
        if (isRequestDataCall(node)) {
          currentHandler.hasRequestData = true;
        }

        // Check for validation
        if (isValidationCall(node)) {
          currentHandler.hasValidation = true;
        }
      },

      // Detect request data property access (Pages Router pattern: req.body, req.query)
      MemberExpression(node: TSESTree.MemberExpression): void {
        if (!currentHandler) {
          return;
        }

        // Check for req.body or req.query access
        if (isRequestDataAccess(node)) {
          currentHandler.hasRequestData = true;
        }
      },

      // Report at end of file if handlers have issues
      'Program:exit'(): void {
        for (const handlerInfo of handlers.values()) {
          // Only report if handler reads request data but doesn't validate
          if (handlerInfo.hasRequestData && !handlerInfo.hasValidation) {
            context.report({
              node: handlerInfo.node,
              messageId: 'missingValidation',
              data: {
                handlerName: handlerInfo.name,
              },
            });
          }
        }
      },
    };
  },
});
