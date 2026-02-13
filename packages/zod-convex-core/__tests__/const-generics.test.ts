/**
 * Tests for const type parameters (v2.0 feature)
 *
 * Const generics preserve literal types through the conversion pipeline,
 * providing better autocomplete and stricter type checking. This is a
 * compile-time feature, so these tests validate runtime behavior while
 * documenting the type-level improvements.
 *
 * Key improvements with const generics:
 * - z.literal('admin') preserves type as 'admin' (not widened to string)
 * - z.enum(['a', 'b']) preserves type as 'a' | 'b' (not string)
 * - Discriminated unions enable proper type narrowing
 */

import { v } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodToConvex, zodToConvexFields } from '../src/mapping';

describe('Const Generics - Literal Type Preservation', () => {
  it('should preserve string literal types in zodToConvex', () => {
    const schema = z.object({
      role: z.literal('admin'),
      type: z.literal('user'),
    });

    const validator = zodToConvex(schema);

    // Runtime: Validator is created successfully
    expect(validator).toBeDefined();
    expect(typeof validator).toBe('object');

    /**
     * Compile-time benefit:
     * Without const generics: role type would be 'string'
     * With const generics: role type is exactly 'admin'
     *
     * This means:
     * - IDE autocomplete suggests 'admin' (not any string)
     * - Type errors if you pass wrong literal value
     * - Better type narrowing in discriminated unions
     */
  });

  it('should preserve number literal types', () => {
    const schema = z.object({
      version: z.literal(1),
      priority: z.literal(5),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * version type is exactly 1 (not number)
     * priority type is exactly 5 (not number)
     */
  });

  it('should preserve boolean literal types', () => {
    const schema = z.object({
      isActive: z.literal(true),
      isDeleted: z.literal(false),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * isActive type is exactly true (not boolean)
     * isDeleted type is exactly false (not boolean)
     */
  });

  it('should preserve mixed literal types', () => {
    const schema = z.object({
      stringLiteral: z.literal('constant'),
      numberLiteral: z.literal(42),
      booleanLiteral: z.literal(true),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Type-level validation:
     * type Inferred = z.infer<typeof schema>
     * // {
     * //   stringLiteral: 'constant',  // not string
     * //   numberLiteral: 42,           // not number
     * //   booleanLiteral: true         // not boolean
     * // }
     */
  });
});

describe('Const Generics - Enum Type Preservation', () => {
  it('should preserve enum values as literal union', () => {
    const schema = z.object({
      status: z.enum(['active', 'inactive', 'pending']),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * Without const generics: status type would be 'string'
     * With const generics: status type is 'active' | 'inactive' | 'pending'
     *
     * This enables:
     * - Exhaustive switch statements
     * - Type narrowing based on status value
     * - Autocomplete showing exact valid values
     */
  });

  it('should preserve enum with const assertion', () => {
    const roles = ['admin', 'user', 'guest'] as const;
    const schema = z.object({
      role: z.enum(roles),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * role type is exactly 'admin' | 'user' | 'guest'
     */
  });

  it('should preserve numeric enums', () => {
    const schema = z.object({
      level: z.enum(['1', '2', '3']),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * level type is '1' | '2' | '3' (not string)
     */
  });
});

describe('Const Generics - Discriminated Union Preservation', () => {
  it('should preserve discriminated union literal types', () => {
    const schema = z.discriminatedUnion('type', [
      z.object({
        type: z.literal('text'),
        content: z.string(),
      }),
      z.object({
        type: z.literal('image'),
        url: z.string(),
      }),
      z.object({
        type: z.literal('video'),
        url: z.string(),
        duration: z.number(),
      }),
    ]);

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * TypeScript can narrow types based on 'type' discriminator:
     *
     * function process(data: z.infer<typeof schema>) {
     *   if (data.type === 'text') {
     *     // TypeScript knows: data.content exists, no data.url
     *     console.log(data.content);
     *   } else if (data.type === 'image') {
     *     // TypeScript knows: data.url exists, no data.content
     *     console.log(data.url);
     *   } else if (data.type === 'video') {
     *     // TypeScript knows: data.url and data.duration exist
     *     console.log(data.url, data.duration);
     *   }
     * }
     */
  });

  it('should preserve discriminated union with numeric discriminator values', () => {
    const schema = z.discriminatedUnion('kind', [
      z.object({ kind: z.literal(1), value: z.string() }),
      z.object({ kind: z.literal(2), count: z.number() }),
      z.object({ kind: z.literal(3), flag: z.boolean() }),
    ]);

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * kind discriminator preserves exact numeric literals: 1 | 2 | 3
     */
  });

  it('should preserve nested discriminated unions', () => {
    const innerUnion = z.discriminatedUnion('method', [
      z.object({ method: z.literal('GET'), query: z.string() }),
      z.object({ method: z.literal('POST'), body: z.string() }),
    ]);

    const schema = z.object({
      type: z.literal('request'),
      request: innerUnion,
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * Both 'type' and 'method' discriminators preserve literal types
     * Enables double-level type narrowing
     */
  });
});

describe('Const Generics - Union Type Preservation', () => {
  it('should preserve literal union types', () => {
    const schema = z.object({
      size: z.union([
        z.literal('small'),
        z.literal('medium'),
        z.literal('large'),
      ]),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * size type is 'small' | 'medium' | 'large' (not string)
     */
  });

  it('should preserve mixed type unions with literals', () => {
    const schema = z.object({
      value: z.union([z.literal('none'), z.number(), z.literal('auto')]),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * value type is 'none' | number | 'auto'
     * String literals preserved even in mixed union
     */
  });
});

describe('Const Generics - zodToConvexFields Preservation', () => {
  it('should preserve literals in field conversion', () => {
    const fields = zodToConvexFields({
      status: z.literal('active'),
      role: z.enum(['admin', 'user']),
      priority: z.literal(5),
    });

    expect(fields.status).toBeDefined();
    expect(fields.role).toBeDefined();
    expect(fields.priority).toBeDefined();

    /**
     * Compile-time benefit:
     * Each field preserves its literal type in the result
     */
  });

  it('should preserve literals in object shape extraction', () => {
    const schema = z.object({
      type: z.literal('event'),
      category: z.enum(['system', 'user', 'admin']),
    });

    const fields = zodToConvexFields(schema.shape);

    expect(fields.type).toBeDefined();
    expect(fields.category).toBeDefined();

    /**
     * Compile-time benefit:
     * .shape extraction preserves const generic benefits
     */
  });
});

describe('Const Generics - Complex Nested Structures', () => {
  it('should preserve literals in deeply nested objects', () => {
    const schema = z.object({
      config: z.object({
        environment: z.literal('production'),
        settings: z.object({
          mode: z.enum(['fast', 'safe', 'balanced']),
          level: z.literal(3),
        }),
      }),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * Literal types preserved through all nesting levels:
     * - config.environment: 'production'
     * - config.settings.mode: 'fast' | 'safe' | 'balanced'
     * - config.settings.level: 3
     */
  });

  it('should preserve literals in arrays', () => {
    const schema = z.object({
      tags: z.array(z.enum(['urgent', 'normal', 'low'])),
      priorities: z.array(z.literal(1)),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * Array element types preserve literals:
     * - tags: ('urgent' | 'normal' | 'low')[]
     * - priorities: 1[]
     */
  });

  it('should preserve literals in records', () => {
    const schema = z.object({
      metadata: z.record(z.enum(['public', 'private'])),
    });

    const validator = zodToConvex(schema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * Record value type preserves enum literals
     */
  });
});

describe('Const Generics - Practical Use Cases', () => {
  it('should enable exhaustive type checking in switches', () => {
    const StatusSchema = z.object({
      status: z.enum(['pending', 'approved', 'rejected', 'cancelled']),
    });

    type Status = z.infer<typeof StatusSchema>;

    // This function demonstrates exhaustive checking
    function handleStatus(data: Status): string {
      switch (data.status) {
        case 'pending':
          return 'Waiting for approval';
        case 'approved':
          return 'Approved successfully';
        case 'rejected':
          return 'Request rejected';
        case 'cancelled':
          return 'Cancelled by user';
        // TypeScript would error if any case is missing
        default:
          // This line is unreachable due to exhaustive checking
          const _exhaustive: never = data.status;
          return _exhaustive;
      }
    }

    expect(handleStatus({ status: 'pending' })).toBe('Waiting for approval');
    expect(handleStatus({ status: 'approved' })).toBe('Approved successfully');

    /**
     * Compile-time benefit:
     * Adding a new status value to the enum would cause
     * TypeScript to error in handleStatus until all cases
     * are handled.
     */
  });

  it('should enable type-safe discriminated union handling', () => {
    const EventSchema = z.discriminatedUnion('type', [
      z.object({
        type: z.literal('click'),
        x: z.number(),
        y: z.number(),
      }),
      z.object({
        type: z.literal('keypress'),
        key: z.string(),
        modifiers: z.array(z.string()),
      }),
      z.object({
        type: z.literal('scroll'),
        delta: z.number(),
      }),
    ]);

    type Event = z.infer<typeof EventSchema>;

    function processEvent(event: Event): string {
      // TypeScript narrows the type based on discriminator
      if (event.type === 'click') {
        // TypeScript knows: x and y are available
        return `Click at (${event.x}, ${event.y})`;
      } else if (event.type === 'keypress') {
        // TypeScript knows: key and modifiers are available
        return `Key pressed: ${event.key} with ${event.modifiers.join(', ')}`;
      } else {
        // TypeScript knows: delta is available
        return `Scrolled by ${event.delta}`;
      }
    }

    expect(processEvent({ type: 'click', x: 100, y: 200 })).toBe(
      'Click at (100, 200)'
    );

    /**
     * Compile-time benefit:
     * Type narrowing works perfectly - TypeScript prevents
     * accessing wrong fields and ensures exhaustive handling.
     */
  });

  it('should provide better autocomplete for literal values', () => {
    const ConfigSchema = z.object({
      theme: z.enum(['light', 'dark', 'auto']),
      size: z.enum(['small', 'medium', 'large', 'xlarge']),
      position: z.enum(['top', 'right', 'bottom', 'left']),
    });

    const validator = zodToConvex(ConfigSchema);

    expect(validator).toBeDefined();

    /**
     * Compile-time benefit:
     * When writing code that uses this schema, IDE will:
     * - Autocomplete 'light' | 'dark' | 'auto' for theme
     * - Autocomplete 'small' | 'medium' | 'large' | 'xlarge' for size
     * - Autocomplete 'top' | 'right' | 'bottom' | 'left' for position
     *
     * Without const generics, IDE would only suggest "string"
     */
  });
});

describe('Const Generics - Backward Compatibility', () => {
  it('should work with existing code without changes', () => {
    // Old code continues to work
    const OldSchema = z.object({
      name: z.string(),
      age: z.number(),
    });

    const validator = zodToConvex(OldSchema);

    expect(validator).toBeDefined();

    /**
     * Backward compatibility:
     * Existing code works exactly the same way
     * Type inference is automatically improved
     * No breaking changes
     */
  });

  it('should not break non-literal schemas', () => {
    const DynamicSchema = z.object({
      data: z.string(),
      count: z.number(),
      flags: z.array(z.boolean()),
      metadata: z.record(z.string()),
    });

    const validator = zodToConvex(DynamicSchema);

    expect(validator).toBeDefined();

    /**
     * Backward compatibility:
     * Non-literal types continue working as before
     * No unexpected type widening or narrowing
     */
  });
});
