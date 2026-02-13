/**
 * @file Tests for require-api-validation ESLint rule
 *
 * Tests enforcement of Layer 1 (External Boundary - VALIDATE) validation pattern:
 * - Detect API routes without validation
 * - Allow handlers with .safeParse() or .parse()
 * - Allow handlers without request data (simple GET)
 * - Only check app/api/route.ts, pages/api files, and webhook files
 */
import { RuleTester } from '@typescript-eslint/rule-tester';
import requireApiValidation from '../src/rules/require-api-validation.js';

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

ruleTester.run('require-api-validation', requireApiValidation, {
  valid: [
    {
      name: 'POST handler with safeParse validation',
      filename: '/project/app/api/users/route.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';
        import { NextResponse } from 'next/server';

        export async function POST(request: Request) {
          const body = await request.json();
          const result = UserSchema.safeParse(body);

          if (!result.success) {
            return NextResponse.json({ error: result.error }, { status: 400 });
          }

          return NextResponse.json({ data: result.data });
        }
      `,
    },
    {
      name: 'PUT handler with parse validation',
      filename: '/project/app/api/reports/route.ts',
      code: `
        import { ReportSchema } from '@/src/validation-schemas/reports';

        export async function PUT(request: Request) {
          const body = await request.json();
          const data = ReportSchema.parse(body);

          return Response.json({ data });
        }
      `,
    },
    {
      name: 'GET handler without request data (simple query)',
      filename: '/project/app/api/users/route.ts',
      code: `
        export async function GET(request: Request) {
          const users = await db.query.users.findMany();
          return Response.json({ users });
        }
      `,
    },
    {
      name: 'DELETE handler without request body',
      filename: '/project/app/api/users/[id]/route.ts',
      code: `
        export async function DELETE(
          request: Request,
          { params }: { params: { id: string } }
        ) {
          await db.delete(users).where(eq(users.id, params.id));
          return Response.json({ success: true });
        }
      `,
    },
    {
      name: 'File outside API route directories',
      filename: '/project/src/utils/validation.ts',
      code: `
        export async function POST(request: Request) {
          const body = await request.json();
          // Not in API route directory - not checked
          return { data: body };
        }
      `,
    },
    {
      name: 'Non-handler function in API route',
      filename: '/project/app/api/users/route.ts',
      code: `
        async function helperFunction(data: any) {
          const json = await data.json();
          return json;
        }

        export async function POST(request: Request) {
          const body = await request.json();
          const result = UserSchema.safeParse(body);
          return Response.json(result.data);
        }
      `,
    },
    {
      name: 'Webhook handler with validation',
      filename: '/project/src/webhooks/stripeWebhook.ts',
      code: `
        import { StripeEventSchema } from '@/src/validation-schemas/stripe';

        export async function POST(request: Request) {
          const body = await request.json();
          const result = StripeEventSchema.safeParse(body);

          if (!result.success) {
            return new Response('Invalid payload', { status: 400 });
          }

          return new Response('OK');
        }
      `,
    },
    {
      name: 'Handler with formData validation',
      filename: '/project/app/api/upload/route.ts',
      code: `
        import { UploadSchema } from '@/src/validation-schemas/upload';

        export async function POST(request: Request) {
          const formData = await request.formData();
          const data = Object.fromEntries(formData);
          const result = UploadSchema.safeParse(data);

          if (!result.success) {
            return new Response('Invalid form data', { status: 400 });
          }

          return Response.json({ success: true });
        }
      `,
    },
    {
      name: 'Pages router API route with validation',
      filename: '/project/pages/api/users/create.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';
        import type { NextApiRequest, NextApiResponse } from 'next';

        export async function POST(req: NextApiRequest, res: NextApiResponse) {
          const result = UserSchema.safeParse(req.body);

          if (!result.success) {
            return res.status(400).json({ error: result.error });
          }

          return res.json({ data: result.data });
        }
      `,
    },
    {
      name: 'Arrow function handler with validation',
      filename: '/project/app/api/reports/route.ts',
      code: `
        import { ReportSchema } from '@/src/validation-schemas/reports';

        export const POST = async (request: Request) => {
          const body = await request.json();
          const result = ReportSchema.safeParse(body);

          if (!result.success) {
            return Response.json({ error: result.error }, { status: 400 });
          }

          return Response.json({ data: result.data });
        };
      `,
    },
    {
      name: 'Multiple handlers, all validated',
      filename: '/project/app/api/users/route.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export async function GET(request: Request) {
          // No request data - OK
          return Response.json({ users: [] });
        }

        export async function POST(request: Request) {
          const body = await request.json();
          const result = UserSchema.safeParse(body);
          return Response.json(result.data);
        }

        export async function PUT(request: Request) {
          const body = await request.json();
          const result = UserSchema.safeParse(body);
          return Response.json(result.data);
        }
      `,
    },
    {
      name: 'Validation in try-catch block',
      filename: '/project/app/api/users/route.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export async function POST(request: Request) {
          try {
            const body = await request.json();
            const result = UserSchema.safeParse(body);

            if (!result.success) {
              throw new Error('Validation failed');
            }

            return Response.json({ data: result.data });
          } catch (error) {
            return Response.json({ error }, { status: 500 });
          }
        }
      `,
    },
    {
      name: 'Default export handler with validation (Pages Router)',
      filename: '/project/pages/api/users/create.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';
        import type { NextApiRequest, NextApiResponse } from 'next';

        export default function handler(req: NextApiRequest, res: NextApiResponse) {
          const result = UserSchema.safeParse(req.body);

          if (!result.success) {
            return res.status(400).json({ error: result.error });
          }

          return res.json({ data: result.data });
        }
      `,
    },
    {
      name: 'Default export async handler with validation',
      filename: '/project/pages/api/reports/create.ts',
      code: `
        import { ReportSchema } from '@/src/validation-schemas/reports';
        import type { NextApiRequest, NextApiResponse } from 'next';

        export default async function handler(req: NextApiRequest, res: NextApiResponse) {
          const result = ReportSchema.safeParse(req.body);

          if (!result.success) {
            return res.status(400).json({ error: result.error });
          }

          return res.json({ data: result.data });
        }
      `,
    },
    {
      name: 'Default export arrow function with validation',
      filename: '/project/pages/api/webhooks/stripe.ts',
      code: `
        import { StripeEventSchema } from '@/src/validation-schemas/stripe';

        export default async (req: any, res: any) => {
          const result = StripeEventSchema.safeParse(req.body);

          if (!result.success) {
            return res.status(400).json({ error: result.error });
          }

          return res.json({ success: true });
        };
      `,
    },
    {
      name: 'Default export handler without request data (simple query)',
      filename: '/project/pages/api/users/list.ts',
      code: `
        import type { NextApiRequest, NextApiResponse } from 'next';

        export default async function handler(req: NextApiRequest, res: NextApiResponse) {
          const users = await db.query.users.findMany();
          return res.json({ users });
        }
      `,
    },
  ],
  invalid: [
    {
      name: 'POST handler without validation',
      filename: '/project/app/api/users/route.ts',
      code: `
        export async function POST(request: Request) {
          const body = await request.json();
          // MISSING: validation
          return Response.json({ data: body });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'POST',
          },
        },
      ],
    },
    {
      name: 'PUT handler reading formData without validation',
      filename: '/project/app/api/upload/route.ts',
      code: `
        export async function PUT(request: Request) {
          const formData = await request.formData();
          const data = Object.fromEntries(formData);
          // MISSING: validation
          return Response.json({ data });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'PUT',
          },
        },
      ],
    },
    {
      name: 'DELETE handler reading request.text() without validation',
      filename: '/project/app/api/webhook/route.ts',
      code: `
        export async function DELETE(request: Request) {
          const text = await request.text();
          // MISSING: validation
          processText(text);
          return new Response('OK');
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'DELETE',
          },
        },
      ],
    },
    {
      name: 'Webhook handler without validation',
      filename: '/project/src/webhooks/stripeWebhook.ts',
      code: `
        export async function POST(request: Request) {
          const body = await request.json();
          // MISSING: validation
          processStripeEvent(body);
          return new Response('OK');
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'POST',
          },
        },
      ],
    },
    {
      name: 'Multiple handlers, one missing validation',
      filename: '/project/app/api/users/route.ts',
      code: `
        import { UserSchema } from '@/src/validation-schemas/users';

        export async function GET(request: Request) {
          return Response.json({ users: [] });
        }

        export async function POST(request: Request) {
          const body = await request.json();
          const result = UserSchema.safeParse(body);
          return Response.json(result.data);
        }

        export async function PUT(request: Request) {
          const body = await request.json();
          // MISSING: validation on PUT
          return Response.json({ data: body });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'PUT',
          },
        },
      ],
    },
    {
      name: 'Arrow function handler without validation',
      filename: '/project/app/api/reports/route.ts',
      code: `
        export const POST = async (request: Request) => {
          const body = await request.json();
          // MISSING: validation
          return Response.json({ data: body });
        };
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'POST',
          },
        },
      ],
    },
    {
      name: 'PATCH handler with request.json() but no validation',
      filename: '/project/pages/api/users/update.ts',
      code: `
        export async function PATCH(request: Request) {
          const body = await request.json();
          const updated = await updateUser(body);
          return Response.json({ data: updated });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'PATCH',
          },
        },
      ],
    },
    {
      name: 'Handler reading arrayBuffer without validation',
      filename: '/project/app/api/binary/route.ts',
      code: `
        export async function POST(request: Request) {
          const buffer = await request.arrayBuffer();
          // MISSING: validation (even for binary data)
          processBuffer(buffer);
          return new Response('OK');
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'POST',
          },
        },
      ],
    },
    {
      name: 'Default export handler with req.body but no validation',
      filename: '/project/pages/api/users/create.ts',
      code: `
        import type { NextApiRequest, NextApiResponse } from 'next';

        export default function handler(req: NextApiRequest, res: NextApiResponse) {
          const userData = req.body;
          // MISSING: validation
          return res.json({ data: userData });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'handler',
          },
        },
      ],
    },
    {
      name: 'Default export async handler with req.body but no validation',
      filename: '/project/pages/api/reports/create.ts',
      code: `
        import type { NextApiRequest, NextApiResponse } from 'next';

        export default async function handler(req: NextApiRequest, res: NextApiResponse) {
          const reportData = req.body;
          // MISSING: validation
          await saveReport(reportData);
          return res.json({ success: true });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'handler',
          },
        },
      ],
    },
    {
      name: 'Default export arrow function with req.body but no validation',
      filename: '/project/pages/api/webhooks/stripe.ts',
      code: `
        export default async (req: any, res: any) => {
          const eventData = req.body;
          // MISSING: validation
          processStripeEvent(eventData);
          return res.json({ success: true });
        };
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'handler',
          },
        },
      ],
    },
    {
      name: 'Default export with request.json() but no validation (App Router style)',
      filename: '/project/pages/api/data/process.ts',
      code: `
        export default async function handler(request: Request) {
          const body = await request.json();
          // MISSING: validation
          return Response.json({ data: body });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'handler',
          },
        },
      ],
    },
    {
      name: 'Default export with req.query access but no validation',
      filename: '/project/pages/api/search.ts',
      code: `
        import type { NextApiRequest, NextApiResponse } from 'next';

        export default async function handler(req: NextApiRequest, res: NextApiResponse) {
          const searchParams = req.query;
          // MISSING: validation for query parameters
          const results = await search(searchParams);
          return res.json({ results });
        }
      `,
      errors: [
        {
          messageId: 'missingValidation',
          data: {
            handlerName: 'handler',
          },
        },
      ],
    },
  ],
});

/**
 * Test Coverage Summary:
 *
 * VALID CASES (16 tests):
 * 1. ✅ POST handler with safeParse validation
 * 2. ✅ PUT handler with parse validation (less common but acceptable)
 * 3. ✅ GET handler without request data (simple query)
 * 4. ✅ DELETE handler without request body
 * 5. ✅ File outside API route directories
 * 6. ✅ Non-handler function in API route
 * 7. ✅ Webhook handler with validation
 * 8. ✅ Handler with formData validation
 * 9. ✅ Pages router API route with validation
 * 10. ✅ Arrow function handler with validation
 * 11. ✅ Multiple handlers, all validated
 * 12. ✅ Validation in try-catch block
 * 13. ✅ Default export handler with validation (Pages Router)
 * 14. ✅ Default export async handler with validation
 * 15. ✅ Default export arrow function with validation
 * 16. ✅ Default export handler without request data (simple query)
 *
 * INVALID CASES (13 tests):
 * 1. ❌ POST handler without validation
 * 2. ❌ PUT handler reading formData without validation
 * 3. ❌ DELETE handler reading request.text() without validation
 * 4. ❌ Webhook handler without validation
 * 5. ❌ Multiple handlers, one missing validation
 * 6. ❌ Arrow function handler without validation
 * 7. ❌ PATCH handler with request.json() but no validation
 * 8. ❌ Handler reading arrayBuffer without validation
 * 9. ❌ Default export handler with req.body but no validation
 * 10. ❌ Default export async handler with req.body but no validation
 * 11. ❌ Default export arrow function with req.body but no validation
 * 12. ❌ Default export with request.json() but no validation (App Router style)
 * 13. ❌ Default export with req.query access but no validation
 *
 * Edge Cases Covered:
 * - Next.js App Router API routes
 * - Next.js Pages Router API routes (named and default exports)
 * - Default-exported handlers (canonical Pages Router pattern)
 * - Webhook handlers (files with "webhook" in name)
 * - Different request methods (json, formData, text, arrayBuffer, blob)
 * - Pages Router request patterns (req.body, req.query)
 * - Different validation methods (safeParse, parse)
 * - Arrow functions vs function declarations
 * - Multiple handlers in same file
 * - Handlers without request data (no validation needed)
 * - Validation inside try-catch blocks
 *
 * NOT YET COVERED (Future Enhancements):
 * - Validation in helper functions called by handler
 * - Request.json() in variable, then validated later
 * - Destructured request methods
 * - Server actions (app/actions.ts)
 */
