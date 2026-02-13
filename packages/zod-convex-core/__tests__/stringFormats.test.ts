import { z } from 'zod';
import { describe, it, expect } from 'vitest';
import { zodToConvex } from '../src/mapping';
import { v } from 'convex/values';

describe('Zod 4 String Formats - Constructor Name Discovery', () => {
  it('discovers email', () => {
    const schema = z.email();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'Email:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodEmail/);
  });

  it('discovers uuid', () => {
    const schema = z.uuid();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'UUID:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodUUID/);
  });

  it('discovers guid', () => {
    const schema = z.guid();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'GUID:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodGUID/);
  });

  it('discovers url', () => {
    const schema = z.url();
    if (process.env.DEBUG_TESTS) {
      console.log('URL:', schema.constructor.name, (schema as any).def?.format);
    }
    expect(schema.constructor.name).toMatch(/^ZodURL/);
  });

  it('discovers ipv4', () => {
    const schema = z.ipv4();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'IPv4:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodIPv4/);
  });

  it('discovers ipv6', () => {
    const schema = z.ipv6();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'IPv6:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodIPv6/);
  });

  it('discovers cidrv4', () => {
    const schema = z.cidrv4();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'CIDRv4:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodCIDRv4/);
  });

  it('discovers cidrv6', () => {
    const schema = z.cidrv6();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'CIDRv6:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodCIDRv6/);
  });

  it('discovers base64', () => {
    const schema = z.base64();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'Base64:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodBase64/);
  });

  it('discovers base64url', () => {
    const schema = z.base64url();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'Base64URL:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodBase64URL/);
  });

  it('discovers e164', () => {
    const schema = z.e164();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'E164:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodE164/);
  });

  it('discovers jwt', () => {
    const schema = z.jwt();
    if (process.env.DEBUG_TESTS) {
      console.log('JWT:', schema.constructor.name, (schema as any).def?.format);
    }
    expect(schema.constructor.name).toMatch(/^ZodJWT/);
  });

  it('discovers iso.date', () => {
    const schema = z.iso.date();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'ISO Date:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodISODate/);
  });

  it('discovers iso.time', () => {
    const schema = z.iso.time();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'ISO Time:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodISOTime/);
  });

  it('discovers iso.datetime', () => {
    const schema = z.iso.datetime();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'ISO Datetime:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodISODateTime/);
  });

  it('discovers iso.duration', () => {
    const schema = z.iso.duration();
    if (process.env.DEBUG_TESTS) {
      console.log(
        'ISO Duration:',
        schema.constructor.name,
        (schema as any).def?.format
      );
    }
    expect(schema.constructor.name).toMatch(/^ZodISODuration/);
  });
});

describe('Zod 4 String Format Conversions', () => {
  it('converts z.email() to v.string()', () => {
    const schema = z.email();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.uuid() to v.string()', () => {
    const schema = z.uuid();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.guid() to v.string()', () => {
    const schema = z.guid();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.url() to v.string()', () => {
    const schema = z.url();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.ipv4() to v.string()', () => {
    const schema = z.ipv4();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.ipv6() to v.string()', () => {
    const schema = z.ipv6();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.cidrv4() to v.string()', () => {
    const schema = z.cidrv4();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.cidrv6() to v.string()', () => {
    const schema = z.cidrv6();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.base64() to v.string()', () => {
    const schema = z.base64();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.base64url() to v.string()', () => {
    const schema = z.base64url();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.e164() to v.string()', () => {
    const schema = z.e164();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.jwt() to v.string()', () => {
    const schema = z.jwt();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.iso.date() to v.string()', () => {
    const schema = z.iso.date();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.iso.time() to v.string()', () => {
    const schema = z.iso.time();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.iso.datetime() to v.string()', () => {
    const schema = z.iso.datetime();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts z.iso.duration() to v.string()', () => {
    const schema = z.iso.duration();
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.string());
  });

  it('converts schema with optional string formats', () => {
    const schema = z.object({
      email: z.email(),
      website: z.url().optional(),
      userId: z.uuid(),
    });
    const validator = zodToConvex(schema);
    expect(validator).toEqual(
      v.object({
        email: v.string(),
        website: v.optional(v.string()),
        userId: v.string(),
      })
    );
  });

  it('converts array of string formats', () => {
    const schema = z.array(z.email());
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.array(v.string()));
  });

  it('converts union of string formats', () => {
    const schema = z.union([z.email(), z.url()]);
    const validator = zodToConvex(schema);
    expect(validator).toEqual(v.union(v.string(), v.string()));
  });
});
