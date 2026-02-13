/**
 * @libar-dev/zod-convex-tables - Pick Utilities Tests
 *
 * Tests for pickShape, safePick, and safeOmit utilities
 */

import { zodToConvexFields } from '@libar-dev/zod-convex-core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { pickShape, safeOmit, safePick } from '../src/pick';

describe('pickShape', () => {
  const User = z.object({
    id: z.string(),
    email: z.string().email(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    createdAt: z.date().nullable(),
  });

  it('returns subset shape with specified keys', () => {
    const shape = pickShape(User, ['email', 'firstName', 'createdAt']);
    expect(Object.keys(shape).sort()).toEqual([
      'createdAt',
      'email',
      'firstName',
    ]);
  });

  it('preserves Zod types', () => {
    const shape = pickShape(User, ['email', 'firstName']);
    expect(shape.email).toBeInstanceOf(z.ZodString);
    expect(shape.firstName).toBeInstanceOf(z.ZodOptional);
  });

  it('works with raw shape input', () => {
    const rawShape = {
      name: z.string(),
      age: z.number(),
    };
    const picked = pickShape(rawShape, ['name']);
    expect(Object.keys(picked)).toEqual(['name']);
    expect(picked.name).toBeInstanceOf(z.ZodString);
  });

  it('ignores non-existent keys', () => {
    // TypeScript would catch this at compile time, but runtime handles gracefully
    const shape = pickShape(User, ['email', 'nonexistent' as keyof typeof User.shape]);
    expect(Object.keys(shape)).toEqual(['email']);
  });
});

describe('safePick', () => {
  const User = z.object({
    id: z.string(),
    email: z.string().email(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    createdAt: z.date().nullable(),
  });

  it('builds a new ZodObject without using .pick()', () => {
    const Clerk = safePick(User, ['email', 'firstName', 'lastName']);
    const parsed = Clerk.parse({
      email: 'a@b.com',
      firstName: undefined,
      lastName: 'L',
    });
    expect(parsed.lastName).toBe('L');
    expect(parsed.email).toBe('a@b.com');
  });

  it('returns schema with only specified keys', () => {
    const NameOnly = safePick(User, ['firstName', 'lastName']);
    const shape = NameOnly.shape;
    expect('firstName' in shape).toBe(true);
    expect('lastName' in shape).toBe(true);
    expect('email' in shape).toBe(false);
    expect('id' in shape).toBe(false);
  });

  it('preserves Zod types in picked schema', () => {
    const Picked = safePick(User, ['email', 'firstName']);
    expect(Picked.shape.email).toBeInstanceOf(z.ZodString);
    expect(Picked.shape.firstName).toBeInstanceOf(z.ZodOptional);
  });

  it('returns schema that can parse valid data', () => {
    const EmailSchema = safePick(User, ['email']);
    const result = EmailSchema.safeParse({ email: 'test@example.com' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe('test@example.com');
    }
  });

  it('validates picked fields according to original constraints', () => {
    const EmailSchema = safePick(User, ['email']);
    const invalidResult = EmailSchema.safeParse({ email: 'not-an-email' });
    expect(invalidResult.success).toBe(false);
  });

  it('picked shape maps correctly to Convex validators', () => {
    const shape = pickShape(User, ['firstName', 'createdAt']);
    const validators = zodToConvexFields(shape);
    // Optional string → v.optional(v.string())
    expect((validators.firstName as { isOptional: string }).isOptional).toBe(
      'optional'
    );
    // Date nullable → v.union(v.float64(), v.null())
    expect((validators.createdAt as { kind: string }).kind).toBe('union');
  });
});

describe('safeOmit', () => {
  const User = z.object({
    id: z.string(),
    email: z.string().email(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    password: z.string(),
    createdAt: z.date().nullable(),
  });

  it('omits specified field', () => {
    const PublicUser = safeOmit(User, ['password']);
    const shape = PublicUser.shape;

    expect('id' in shape).toBe(true);
    expect('email' in shape).toBe(true);
    expect('firstName' in shape).toBe(true);
    expect('lastName' in shape).toBe(true);
    expect('createdAt' in shape).toBe(true);
    expect('password' in shape).toBe(false);
  });

  it('omits multiple fields', () => {
    const PublicUser = safeOmit(User, ['password', 'id']);
    const shape = PublicUser.shape;

    expect('email' in shape).toBe(true);
    expect('firstName' in shape).toBe(true);
    expect('lastName' in shape).toBe(true);
    expect('password' in shape).toBe(false);
    expect('id' in shape).toBe(false);
  });

  it('preserves Zod types for remaining fields', () => {
    const PublicUser = safeOmit(User, ['password']);

    expect(PublicUser.shape.email).toBeInstanceOf(z.ZodString);
    expect(PublicUser.shape.firstName).toBeInstanceOf(z.ZodOptional);
    expect(PublicUser.shape.createdAt).toBeInstanceOf(z.ZodNullable);
  });

  it('returns valid Zod schema that can parse data', () => {
    const PublicUser = safeOmit(User, ['password', 'createdAt']);

    const parsed = PublicUser.parse({
      id: '123',
      email: 'test@example.com',
      firstName: 'Test',
    });

    expect(parsed.id).toBe('123');
    expect(parsed.email).toBe('test@example.com');
    expect(parsed.firstName).toBe('Test');
  });

  it('validates remaining fields according to original constraints', () => {
    const PublicUser = safeOmit(User, ['password']);

    const invalidResult = PublicUser.safeParse({
      id: '123',
      email: 'not-an-email',
    });
    expect(invalidResult.success).toBe(false);
  });

  it('maps correctly to Convex validators after omit', () => {
    const PublicUser = safeOmit(User, ['password', 'createdAt']);
    const validators = zodToConvexFields(PublicUser.shape);

    expect(validators.id).toBeDefined();
    expect(validators.email).toBeDefined();
    expect(validators.firstName).toBeDefined();
    expect(validators.password).toBeUndefined();
    expect(validators.createdAt).toBeUndefined();
  });

  it('handles omitting all optional fields', () => {
    const RequiredOnly = safeOmit(User, ['firstName', 'lastName', 'createdAt']);
    const shape = RequiredOnly.shape;

    expect(Object.keys(shape).sort()).toEqual(['email', 'id', 'password']);
  });

  it('returns empty schema when omitting all fields', () => {
    const Simple = z.object({ a: z.string(), b: z.number() });
    const Empty = safeOmit(Simple, ['a', 'b']);

    expect(Object.keys(Empty.shape)).toEqual([]);
    const parsed = Empty.parse({});
    expect(parsed).toEqual({});
  });
});
