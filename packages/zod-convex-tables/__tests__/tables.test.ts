/**
 * @libar-dev/zod-convex-tables - Table Definition Tests
 *
 * Tests for zodTable, zodDoc, zodDocOrNull
 */

import type { Id } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zodDoc, zodDocOrNull, zodTable } from '../src/tables';

describe('zodDoc', () => {
  it('adds _id and _creationTime to schema', () => {
    const UserSchema = z.object({
      name: z.string(),
      email: z.string().email(),
    });

    const UserDocSchema = zodDoc('users', UserSchema);

    // Test that _id and _creationTime are added
    const result = UserDocSchema.parse({
      name: 'Alice',
      email: 'alice@test.com',
      _id: '12345;users' as Id<'users'>,
      _creationTime: 1234567890,
    });

    expect(result._id).toBe('12345;users');
    expect(result._creationTime).toBe(1234567890);
    expect(result.name).toBe('Alice');
    expect(result.email).toBe('alice@test.com');
  });

  it('preserves original schema fields and validation', () => {
    const ProductSchema = z.object({
      name: z.string().min(3),
      price: z.number().positive(),
    });

    const ProductDocSchema = zodDoc('products', ProductSchema);

    // Valid data should pass
    const validResult = ProductDocSchema.safeParse({
      name: 'Widget',
      price: 9.99,
      _id: '67890;products' as Id<'products'>,
      _creationTime: 1234567890,
    });
    expect(validResult.success).toBe(true);

    // Invalid name (too short) should fail
    const invalidName = ProductDocSchema.safeParse({
      name: 'AB',
      price: 9.99,
      _id: '67890;products' as Id<'products'>,
      _creationTime: 1234567890,
    });
    expect(invalidName.success).toBe(false);

    // Invalid price (negative) should fail
    const invalidPrice = ProductDocSchema.safeParse({
      name: 'Widget',
      price: -5,
      _id: '67890;products' as Id<'products'>,
      _creationTime: 1234567890,
    });
    expect(invalidPrice.success).toBe(false);
  });

  it('works with empty schema', () => {
    const EmptySchema = z.object({});
    const EmptyDocSchema = zodDoc('empty', EmptySchema);

    const result = EmptyDocSchema.parse({
      _id: '12345;empty' as Id<'empty'>,
      _creationTime: 1234567890,
    });

    expect(result._id).toBe('12345;empty');
    expect(result._creationTime).toBe(1234567890);
  });
});

describe('zodDocOrNull', () => {
  it('accepts null as valid input', () => {
    const UserSchema = z.object({ name: z.string() });
    const UserDocOrNull = zodDocOrNull('users', UserSchema);

    // Test null is accepted
    const nullResult = UserDocOrNull.parse(null);
    expect(nullResult).toBe(null);
  });

  it('accepts valid document with system fields', () => {
    const UserSchema = z.object({
      name: z.string(),
      email: z.string().email(),
    });
    const UserDocOrNull = zodDocOrNull('users', UserSchema);

    // Test valid doc is accepted
    const docResult = UserDocOrNull.parse({
      name: 'Bob',
      email: 'bob@test.com',
      _id: '11111;users' as Id<'users'>,
      _creationTime: 123456789,
    });

    if (docResult !== null) {
      expect(docResult.name).toBe('Bob');
      expect(docResult.email).toBe('bob@test.com');
      expect(docResult._id).toBe('11111;users');
      expect(docResult._creationTime).toBe(123456789);
    } else {
      throw new Error('Expected non-null result');
    }
  });

  it('rejects invalid document', () => {
    const UserSchema = z.object({
      name: z.string(),
      email: z.string().email(),
    });
    const UserDocOrNull = zodDocOrNull('users', UserSchema);

    // Invalid email should fail
    const result = UserDocOrNull.safeParse({
      name: 'Bob',
      email: 'not-an-email',
      _id: '11111;users' as Id<'users'>,
      _creationTime: 123456789,
    });
    expect(result.success).toBe(false);
  });
});

describe('zodTable', () => {
  it('creates table definition with shape and zDoc properties', () => {
    const Users = zodTable('users', {
      name: z.string(),
      email: z.string().email(),
      age: z.number().optional(),
    });

    // Test shape is accessible and contains Zod validators
    expect(Users.shape.name).toBeInstanceOf(z.ZodString);
    expect(Users.shape.email).toBeInstanceOf(z.ZodString);
    expect(Users.shape.age).toBeInstanceOf(z.ZodOptional);

    // Test zDoc includes system fields
    const parsed = Users.zDoc.parse({
      name: 'Charlie',
      email: 'charlie@test.com',
      _id: '22222;users' as Id<'users'>,
      _creationTime: 456789123,
    });

    expect(parsed.name).toBe('Charlie');
    expect(parsed.email).toBe('charlie@test.com');
    expect(parsed._id).toBe('22222;users');
    expect(parsed._creationTime).toBe(456789123);
  });

  it('handles optional fields correctly', () => {
    const Posts = zodTable('posts', {
      title: z.string(),
      content: z.string(),
      publishedAt: z.number().optional(),
    });

    // Test with optional field present
    const withOptional = Posts.zDoc.parse({
      title: 'Test Post',
      content: 'Lorem ipsum',
      publishedAt: 1704110400000,
      _id: '33333;posts' as Id<'posts'>,
      _creationTime: 1704110400000,
    });
    expect(withOptional.publishedAt).toBe(1704110400000);

    // Test with optional field omitted
    const withoutOptional = Posts.zDoc.parse({
      title: 'Draft Post',
      content: 'Work in progress',
      _id: '44444;posts' as Id<'posts'>,
      _creationTime: 1704110400000,
    });
    expect(withoutOptional.publishedAt).toBeUndefined();
  });

  it('supports nested objects', () => {
    const Companies = zodTable('companies', {
      name: z.string(),
      address: z.object({
        street: z.string(),
        city: z.string(),
        country: z.string(),
      }),
      metadata: z.object({
        tags: z.array(z.string()),
        verified: z.boolean(),
      }),
    });

    // Test nested validation works
    const company = Companies.zDoc.parse({
      name: 'Acme Corp',
      address: {
        street: '123 Main St',
        city: 'Springfield',
        country: 'USA',
      },
      metadata: {
        tags: ['tech', 'startup'],
        verified: true,
      },
      _id: '55555;companies' as Id<'companies'>,
      _creationTime: 1704110400000,
    });

    expect(company.name).toBe('Acme Corp');
    expect(company.address.city).toBe('Springfield');
    expect(company.metadata.tags).toEqual(['tech', 'startup']);
    expect(company.metadata.verified).toBe(true);
  });

  it('supports nullable fields', () => {
    const Articles = zodTable('articles', {
      title: z.string(),
      publishedAt: z.number().nullable(),
    });

    // Test with null
    const withNull = Articles.zDoc.parse({
      title: 'Draft Article',
      publishedAt: null,
      _id: '10103;articles' as Id<'articles'>,
      _creationTime: 1704110400000,
    });
    expect(withNull.publishedAt).toBe(null);

    // Test with timestamp
    const withTimestamp = Articles.zDoc.parse({
      title: 'Published Article',
      publishedAt: 1704110400000,
      _id: '10104;articles' as Id<'articles'>,
      _creationTime: 1704110400000,
    });
    expect(withTimestamp.publishedAt).toBe(1704110400000);
  });

  it('provides zDoc.nullable() for query return types', () => {
    const Users = zodTable('users', {
      name: z.string(),
    });

    const nullableDoc = Users.zDoc.nullable();

    // Should accept null
    expect(nullableDoc.parse(null)).toBe(null);

    // Should accept valid doc
    const doc = nullableDoc.parse({
      name: 'Test',
      _id: '12345;users' as Id<'users'>,
      _creationTime: 123456789,
    });
    expect(doc).not.toBe(null);
  });

  it('supports array schema via z.array(zDoc)', () => {
    const Users = zodTable('users', {
      name: z.string(),
      email: z.string().email(),
    });

    const userArray = z.array(Users.zDoc);

    const docs = userArray.parse([
      {
        name: 'Eve',
        email: 'eve@test.com',
        _id: '77777;users' as Id<'users'>,
        _creationTime: 1704110400000,
      },
      {
        name: 'Frank',
        email: 'frank@test.com',
        _id: '88888;users' as Id<'users'>,
        _creationTime: 1704110500000,
      },
    ]);
    expect(docs).toHaveLength(2);
    expect(docs[0]?.name).toBe('Eve');
    expect(docs[1]?.name).toBe('Frank');
  });
});
