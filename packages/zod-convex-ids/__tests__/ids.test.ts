/**
 * @libar-dev/zod-convex-ids - ID Tests
 *
 * Tests for zid() function and ID validation
 */

import type { Id } from 'convex/values';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { registryHelpers, zid } from '../src/ids';

describe('zid()', () => {
  describe('type safety', () => {
    it('creates branded ID validator', () => {
      const userIdSchema = zid('users');
      const result = userIdSchema.safeParse('user_123');
      expect(result.success).toBe(true);
      if (result.success) {
        // Type assertion to verify Id<'users'> type
        const id: Id<'users'> = result.data;
        expect(id).toBe('user_123');
      }
    });

    it('validates non-empty strings', () => {
      const schema = zid('users');
      expect(schema.safeParse('').success).toBe(false);
      expect(schema.safeParse('valid_id').success).toBe(true);
    });
  });

  describe('metadata', () => {
    it('stores table name in metadata', () => {
      const schema = zid('companies');
      const metadata = registryHelpers.getMetadata(schema);
      expect(metadata).toEqual({
        isConvexId: true,
        tableName: 'companies',
      });
    });

    it('has _tableName property', () => {
      const schema = zid('posts');
      expect(schema._tableName).toBe('posts');
    });

    it('isConvexId returns true for Convex ID validators', () => {
      const userIdSchema = zid('users');
      expect(registryHelpers.isConvexId(userIdSchema)).toBe(true);

      const companyIdSchema = zid('companies');
      expect(registryHelpers.isConvexId(companyIdSchema)).toBe(true);
    });

    it('isConvexId returns false for non-Convex validators', () => {
      const stringSchema = z.string();
      expect(registryHelpers.isConvexId(stringSchema)).toBe(false);

      const numberSchema = z.number();
      expect(registryHelpers.isConvexId(numberSchema)).toBe(false);

      const objectSchema = z.object({ id: z.string() });
      expect(registryHelpers.isConvexId(objectSchema)).toBe(false);
    });

    it('isConvexId returns false for wrapped zid schemas', () => {
      const schema = zid('users');
      // Wrapping creates new schema objects — metadata is on the original only
      expect(registryHelpers.isConvexId(schema.optional())).toBe(false);
      expect(registryHelpers.isConvexId(schema.nullable())).toBe(false);
    });

    it('produces independent instances per call', () => {
      const schema1 = zid('users');
      const schema2 = zid('users');
      expect(schema1).not.toBe(schema2);
      // Both should have their own metadata
      expect(registryHelpers.getMetadata(schema1)).toEqual({
        isConvexId: true,
        tableName: 'users',
      });
      expect(registryHelpers.getMetadata(schema2)).toEqual({
        isConvexId: true,
        tableName: 'users',
      });
    });

    it('sets .describe() annotation with table name', () => {
      const schema = zid('posts');
      expect(schema.description).toBe('convexId:posts');
    });
  });

  describe('runtime validation', () => {
    it('accepts valid ID strings', () => {
      const schema = zid('users');
      expect(schema.safeParse('abc123').success).toBe(true);
      expect(schema.safeParse('user_xyz_789').success).toBe(true);
    });

    it('rejects empty strings', () => {
      const schema = zid('users');
      const result = schema.safeParse('');
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('Invalid ID');
      }
    });

    it('rejects non-string inputs', () => {
      const schema = zid('users');
      expect(schema.safeParse(123).success).toBe(false);
      expect(schema.safeParse(null).success).toBe(false);
      expect(schema.safeParse(undefined).success).toBe(false);
      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse(true).success).toBe(false);
    });

    it('includes table name in error message', () => {
      const schema = zid('orders');
      const result = schema.safeParse('');
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('orders');
      }
    });
  });

  describe('schema composition', () => {
    it('works in object schemas', () => {
      const CommentSchema = z.object({
        text: z.string(),
        authorId: zid('users'),
        postId: zid('posts'),
      });

      type Comment = z.infer<typeof CommentSchema>;
      const comment: Comment = {
        text: 'Hello',
        authorId: 'user_123' as Id<'users'>,
        postId: 'post_456' as Id<'posts'>,
      };

      expect(CommentSchema.safeParse(comment).success).toBe(true);
    });
  });
});
