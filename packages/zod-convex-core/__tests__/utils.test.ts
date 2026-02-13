/**
 * @libar-dev/zod-convex-bridge - Utility Function Tests
 *
 * Tests for formatZodIssues and returnsAs utilities
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { formatZodIssues, omit, pick, returnsAs } from '../src/utils';

describe('formatZodIssues', () => {
  it('formats simple validation error', () => {
    const schema = z.object({
      age: z.number().min(0),
    });

    const result = schema.safeParse({ age: -5 });
    if (!result.success) {
      const formatted = formatZodIssues(result.error, 'args');

      expect(formatted.error).toBe('ZodValidationError');
      expect(formatted.context).toBe('args');
      expect(formatted.issues).toHaveLength(1);
      expect(formatted.issues[0].path).toBe('age');
      expect(formatted.issues[0].code).toBe('too_small');
      expect(formatted.issues[0].message).toContain(
        'expected number to be >=0'
      );
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  it('formats nested object validation errors with dot notation', () => {
    const schema = z.object({
      user: z.object({
        profile: z.object({
          email: z.string().email(),
        }),
      }),
    });

    const result = schema.safeParse({
      user: { profile: { email: 'invalid-email' } },
    });

    if (!result.success) {
      const formatted = formatZodIssues(result.error);
      expect(formatted.issues).toHaveLength(1);
      expect(formatted.issues[0].path).toBe('user.profile.email');
      expect(formatted.issues[0].code).toBe('invalid_format');
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  it('formats multiple simultaneous validation errors', () => {
    const schema = z.object({
      name: z.string().min(3),
      email: z.string().email(),
      age: z.number().positive(),
    });

    const result = schema.safeParse({
      name: 'ab', // Too short
      email: 'invalid', // Not an email
      age: -1, // Not positive
    });

    if (!result.success) {
      const formatted = formatZodIssues(result.error, 'input');
      expect(formatted.context).toBe('input');
      expect(formatted.issues).toHaveLength(3);

      // Check all three errors are captured
      const paths = formatted.issues.map(issue => issue.path);
      expect(paths).toContain('name');
      expect(paths).toContain('email');
      expect(paths).toContain('age');
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  it('includes flattened error structure for debugging', () => {
    const schema = z.object({
      name: z.string().min(3),
      email: z.string().email(),
    });

    const result = schema.safeParse({
      name: 'ab',
      email: 'invalid',
    });

    if (!result.success) {
      const formatted = formatZodIssues(result.error);
      expect(formatted.flatten).toBeDefined();
      expect(formatted.flatten.fieldErrors).toBeDefined();
      expect(formatted.flatten.formErrors).toBeDefined();

      // Flatten structure should contain field-specific errors
      expect(Object.keys(formatted.flatten.fieldErrors).length).toBeGreaterThan(
        0
      );
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  it('handles different context values', () => {
    const schema = z.number();
    const contexts = ['args', 'returns', 'input', 'output', 'codec'] as const;

    contexts.forEach(context => {
      const result = schema.safeParse('not-a-number');
      if (!result.success) {
        const formatted = formatZodIssues(result.error, context);
        expect(formatted.context).toBe(context);
        expect(formatted.error).toBe('ZodValidationError');
      }
    });
  });

  it('handles array validation errors with indices', () => {
    const schema = z.object({
      items: z.array(
        z.object({
          name: z.string().min(1),
          quantity: z.number().positive(),
        })
      ),
    });

    const result = schema.safeParse({
      items: [
        { name: 'Valid', quantity: 5 },
        { name: '', quantity: -1 }, // Invalid: empty name, negative quantity
      ],
    });

    if (!result.success) {
      const formatted = formatZodIssues(result.error, 'codec');
      expect(formatted.context).toBe('codec');

      // Should have errors for items[1].name and items[1].quantity
      const paths = formatted.issues.map(issue => issue.path);
      expect(paths.some(path => path.includes('items.1'))).toBe(true);
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  it('handles validation errors without context parameter', () => {
    const schema = z.string().email();
    const result = schema.safeParse('not-an-email');

    if (!result.success) {
      const formatted = formatZodIssues(result.error);
      expect(formatted.error).toBe('ZodValidationError');
      expect(formatted.context).toBeUndefined();
      expect(formatted.issues).toHaveLength(1);
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  it('formats discriminated union errors correctly', () => {
    const schema = z.discriminatedUnion('type', [
      z.object({ type: z.literal('user'), userId: z.string() }),
      z.object({ type: z.literal('admin'), adminId: z.string() }),
    ]);

    const result = schema.safeParse({ type: 'user', adminId: 'wrong-field' });

    if (!result.success) {
      const formatted = formatZodIssues(result.error, 'returns');
      expect(formatted.context).toBe('returns');
      expect(formatted.issues.length).toBeGreaterThan(0);
    } else {
      throw new Error('Expected validation to fail');
    }
  });

  describe('configurable flatten behavior', () => {
    const createErrorSchema = () =>
      z.object({
        name: z.string().min(3),
        email: z.string().email(),
      });

    it('includes flatten by default for backward compatibility', () => {
      const schema = createErrorSchema();
      const result = schema.safeParse({ name: 'ab', email: 'invalid' });

      if (!result.success) {
        const formatted = formatZodIssues(result.error);
        expect(formatted.flatten).toBeDefined();
        expect(formatted.flatten?.fieldErrors).toBeDefined();
        expect(formatted.flatten?.formErrors).toBeDefined();
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('includes flatten when options.flatten is true', () => {
      const schema = createErrorSchema();
      const result = schema.safeParse({ name: 'ab', email: 'invalid' });

      if (!result.success) {
        const formatted = formatZodIssues(result.error, 'args', {
          flatten: true,
        });
        expect(formatted.flatten).toBeDefined();
        expect(formatted.flatten?.fieldErrors).toBeDefined();
        expect(formatted.flatten?.formErrors).toBeDefined();
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('excludes flatten when options.flatten is false', () => {
      const schema = createErrorSchema();
      const result = schema.safeParse({ name: 'ab', email: 'invalid' });

      if (!result.success) {
        const formatted = formatZodIssues(result.error, 'args', {
          flatten: false,
        });
        expect(formatted.flatten).toBeUndefined();
        expect(formatted.issues).toBeDefined();
        expect(formatted.issues).toHaveLength(2);
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('maintains all other properties when flatten is disabled', () => {
      const schema = createErrorSchema();
      const result = schema.safeParse({ name: 'ab', email: 'invalid' });

      if (!result.success) {
        const formatted = formatZodIssues(result.error, 'input', {
          flatten: false,
        });

        expect(formatted.error).toBe('ZodValidationError');
        expect(formatted.context).toBe('input');
        expect(formatted.issues).toHaveLength(2);

        const paths = formatted.issues.map(issue => issue.path);
        expect(paths).toContain('name');
        expect(paths).toContain('email');
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('works with empty options object (defaults to flatten: true)', () => {
      const schema = createErrorSchema();
      const result = schema.safeParse({ name: 'ab', email: 'invalid' });

      if (!result.success) {
        const formatted = formatZodIssues(result.error, undefined, {});
        expect(formatted.flatten).toBeDefined();
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('backward compatibility: existing calls without options work unchanged', () => {
      const schema = z.object({ age: z.number().min(0) });
      const result = schema.safeParse({ age: -5 });

      if (!result.success) {
        // Old API: no options parameter
        const formatted1 = formatZodIssues(result.error);
        expect(formatted1.flatten).toBeDefined();

        // Old API: with context, no options
        const formatted2 = formatZodIssues(result.error, 'args');
        expect(formatted2.flatten).toBeDefined();
        expect(formatted2.context).toBe('args');
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('return type reflects optional flatten property', () => {
      const schema = createErrorSchema();
      const result = schema.safeParse({ name: 'ab', email: 'invalid' });

      if (!result.success) {
        const withFlatten = formatZodIssues(result.error, 'args', {
          flatten: true,
        });
        const withoutFlatten = formatZodIssues(result.error, 'args', {
          flatten: false,
        });

        // TypeScript should understand flatten is optional
        if (withFlatten.flatten) {
          expect(withFlatten.flatten.fieldErrors).toBeDefined();
        }

        // This should be undefined at runtime
        expect(withoutFlatten.flatten).toBeUndefined();
      } else {
        throw new Error('Expected validation to fail');
      }
    });

    it('performance optimization: flatten=false avoids JSON serialization', () => {
      const schema = z.object({
        items: z.array(
          z.object({
            name: z.string().min(1),
            value: z.number(),
          })
        ),
      });

      const invalidData = {
        items: Array.from({ length: 100 }, (_, i) => ({
          name: '',
          value: -1,
        })),
      };

      const result = schema.safeParse(invalidData);

      if (!result.success) {
        // Both should produce valid results
        const withFlatten = formatZodIssues(result.error);
        const withoutFlatten = formatZodIssues(result.error, undefined, {
          flatten: false,
        });

        // Both should have the same issues
        expect(withFlatten.issues.length).toBe(withoutFlatten.issues.length);

        // But only one has flatten
        expect(withFlatten.flatten).toBeDefined();
        expect(withoutFlatten.flatten).toBeUndefined();
      } else {
        throw new Error('Expected validation to fail');
      }
    });
  });
});

describe('pick', () => {
  it('picks specified keys from object', () => {
    const user = {
      id: '123',
      name: 'Alice',
      email: 'alice@example.com',
      password: 'secret',
    };

    const result = pick(user, ['id', 'name']);

    expect(result).toEqual({ id: '123', name: 'Alice' });
    expect('password' in result).toBe(false);
    expect('email' in result).toBe(false);
  });

  it('picks single key', () => {
    const data = { a: 1, b: 2, c: 3 };
    const result = pick(data, ['b']);

    expect(result).toEqual({ b: 2 });
  });

  it('picks all keys when all are specified', () => {
    const data = { x: 10, y: 20 };
    const result = pick(data, ['x', 'y']);

    expect(result).toEqual({ x: 10, y: 20 });
  });

  it('ignores non-existent keys', () => {
    const data = { a: 1, b: 2 };
    // TypeScript would catch this, but testing runtime behavior
    const result = pick(data, ['a', 'c' as keyof typeof data]);

    expect(result).toEqual({ a: 1 });
    expect('c' in result).toBe(false);
  });

  it('returns empty object when no keys specified', () => {
    const data = { a: 1, b: 2, c: 3 };
    const result = pick(data, []);

    expect(result).toEqual({});
  });

  it('does not mutate source object', () => {
    const original = { a: 1, b: 2, c: 3 };
    const result = pick(original, ['a']);

    result.a = 999;

    expect(original.a).toBe(1); // Original unchanged
    expect(result.a).toBe(999);
  });

  it('works with readonly array (as const)', () => {
    const user = { id: '123', name: 'Alice', email: 'alice@test.com' };
    const keys = ['id', 'name'] as const;

    const result = pick(user, keys);

    expect(result).toEqual({ id: '123', name: 'Alice' });
  });
});

describe('omit', () => {
  it('omits single key from object', () => {
    const user = {
      id: '123',
      name: 'Alice',
      email: 'alice@example.com',
      password: 'secret',
    };

    const result = omit(user, ['password']);

    expect(result).toEqual({
      id: '123',
      name: 'Alice',
      email: 'alice@example.com',
    });
    expect('password' in result).toBe(false);
  });

  it('omits multiple keys', () => {
    const user = {
      id: '123',
      name: 'Alice',
      email: 'alice@example.com',
      password: 'secret',
      internalNotes: 'VIP customer',
    };

    const result = omit(user, ['password', 'internalNotes']);

    expect(result).toEqual({
      id: '123',
      name: 'Alice',
      email: 'alice@example.com',
    });
    expect('password' in result).toBe(false);
    expect('internalNotes' in result).toBe(false);
  });

  it('handles non-existent keys gracefully', () => {
    const data = { a: 1, b: 2, c: 3 };
    // TypeScript would catch this, but testing runtime behavior
    const result = omit(data, ['b', 'd' as keyof typeof data]);

    expect(result).toEqual({ a: 1, c: 3 });
  });

  it('returns copy when no keys omitted', () => {
    const data = { a: 1, b: 2, c: 3 };
    const result = omit(data, []);

    expect(result).toEqual({ a: 1, b: 2, c: 3 });
    expect(result).not.toBe(data); // Different reference
  });

  it('omits all keys when all are specified', () => {
    const data = { x: 10, y: 20 };
    const result = omit(data, ['x', 'y']);

    expect(result).toEqual({});
  });

  it('does not mutate source object', () => {
    const original = { a: 1, b: 2, c: 3 };
    const result = omit(original, ['b']);

    result.a = 999;
    // @ts-expect-error - TypeScript knows b is omitted, but we're testing runtime
    result.b = 888;

    expect(original.a).toBe(1); // Original unchanged
    expect(original.b).toBe(2); // Original unchanged
    expect(result.a).toBe(999);
  });

  it('preserves nested objects and arrays', () => {
    const data = {
      id: '123',
      nested: { value: 42 },
      array: [1, 2, 3],
      remove: 'this',
    };

    const result = omit(data, ['remove']);

    expect(result).toEqual({
      id: '123',
      nested: { value: 42 },
      array: [1, 2, 3],
    });
    expect(result.nested).toBe(data.nested); // Same reference (shallow copy)
    expect(result.array).toBe(data.array); // Same reference (shallow copy)
  });

  it('works as counterpart to pick()', () => {
    const user = {
      id: '123',
      name: 'Alice',
      email: 'alice@example.com',
      password: 'secret',
    };

    // pick() includes specified keys
    const picked = pick(user, ['id', 'name']);

    // omit() excludes specified keys
    const omitted = omit(user, ['email', 'password']);

    // Both should produce the same result
    expect(picked).toEqual(omitted);
    expect(picked).toEqual({ id: '123', name: 'Alice' });
  });

  it('type safety: result type is Omit<T, K>', () => {
    // This test validates TypeScript types (compile-time)
    // Runtime behavior is tested in other tests
    type User = {
      id: string;
      name: string;
      email: string;
      password: string;
    };

    const user: User = {
      id: '1',
      name: 'Bob',
      email: 'bob@test.com',
      password: 'secret123',
    };

    const result = omit(user, ['password']);

    // TypeScript knows result doesn't have 'password'
    expect(result.id).toBe('1');
    expect(result.name).toBe('Bob');
    expect(result.email).toBe('bob@test.com');

    // This line would cause TypeScript error (as expected):
    // const pwd = result.password; // Error: Property 'password' does not exist
  });

  it('works with readonly array (as const)', () => {
    const user = {
      id: '123',
      name: 'Alice',
      email: 'alice@test.com',
      password: 'secret',
    };
    const keys = ['email', 'password'] as const;

    const result = omit(user, keys);

    expect(result).toEqual({ id: '123', name: 'Alice' });
  });
});

describe('returnsAs', () => {
  it('returns value unchanged (identity function)', () => {
    type SchemaType = ReturnType<
      typeof z.object<{
        id: ReturnType<typeof z.string>;
        count: ReturnType<typeof z.number>;
      }>
    >;

    const returns = returnsAs<SchemaType>();
    const value = { id: 'test-123', count: 42 };

    const result = returns(value);

    // Identity function: returns exact same reference
    expect(result).toBe(value);
    expect(result).toEqual({ id: 'test-123', count: 42 });
  });

  it('provides compile-time type checking only (runtime is identity)', () => {
    // This is primarily a TypeScript type helper
    // Runtime behavior is identity function
    type SchemaType = ReturnType<typeof z.string>;
    const returns = returnsAs<SchemaType>();

    const result = returns('hello');
    expect(result).toBe('hello');

    // Type checking happens at compile time, not runtime
    // This test validates the runtime behavior (pass-through)
  });

  it('works with complex nested types', () => {
    type SchemaType = ReturnType<
      typeof z.object<{
        user: ReturnType<
          typeof z.object<{
            profile: ReturnType<
              typeof z.object<{
                name: ReturnType<typeof z.string>;
                settings: ReturnType<
                  typeof z.array<
                    ReturnType<
                      typeof z.object<{
                        key: ReturnType<typeof z.string>;
                        value: ReturnType<typeof z.string>;
                      }>
                    >
                  >
                >;
              }>
            >;
          }>
        >;
      }>
    >;

    const returns = returnsAs<SchemaType>();
    const complexValue = {
      user: {
        profile: {
          name: 'Alice',
          settings: [
            { key: 'theme', value: 'dark' },
            { key: 'language', value: 'en' },
          ],
        },
      },
    };

    const result = returns(complexValue);

    // Should return unchanged
    expect(result).toBe(complexValue);
    expect(result.user.profile.name).toBe('Alice');
    expect(result.user.profile.settings).toHaveLength(2);
  });

  it('preserves array types correctly', () => {
    type SchemaType = ReturnType<
      typeof z.array<
        ReturnType<
          typeof z.object<{
            id: ReturnType<typeof z.string>;
            value: ReturnType<typeof z.number>;
          }>
        >
      >
    >;
    const returns = returnsAs<SchemaType>();

    const arrayValue = [
      { id: 'a', value: 1 },
      { id: 'b', value: 2 },
    ];

    const result = returns(arrayValue);
    expect(result).toBe(arrayValue);
    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(2);
  });
});
