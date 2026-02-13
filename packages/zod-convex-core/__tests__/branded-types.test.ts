/**
 * Tests for branded type system (v2.0 feature)
 *
 * Branded types provide compile-time safety without runtime cost.
 * They prevent accidental mixing of semantically different strings/numbers.
 *
 * Note on Type Demonstrations:
 * Some tests use variables prefixed with _ (like _typeCheck) to demonstrate
 * compile-time type behavior. These do NOT have runtime assertions - the value
 * is that TypeScript validates the assignment during type checking. If the
 * assignment compiles, the branded type system is working correctly.
 */

import { describe, expect, it } from 'vitest';
import {
  type CodecId,
  type SchemaDepth,
  type ValidatorPath,
  asCodecId,
  asSchemaDepth,
  asValidatorPath,
  unwrapCodecId,
  unwrapSchemaDepth,
  unwrapValidatorPath,
  brand,
  unbrand,
  type ConversionError,
  createConversionError,
  isConversionError,
  serializeConversionError,
} from '../src/index.js';

describe('Branded Types - CodecId', () => {
  it('should create branded CodecId from string', () => {
    const id = asCodecId('date-codec');

    // Runtime value is a string
    expect(typeof id).toBe('string');
    expect(id).toBe('date-codec');

    // Compile-time demonstration: Branded type assignment validates at compile time
    const _typeCheck: CodecId = id;
    // No runtime assertion - TypeScript validates the type assignment during type checking
  });

  it('should unwrap CodecId to string', () => {
    const id = asCodecId('bigint-codec');
    const unwrapped = unwrapCodecId(id);

    expect(unwrapped).toBe('bigint-codec');
    expect(typeof unwrapped).toBe('string');
  });

  it('should handle multiple codec IDs', () => {
    const id1 = asCodecId('codec-1');
    const id2 = asCodecId('codec-2');
    const id3 = asCodecId('codec-3');

    expect(id1).toBe('codec-1');
    expect(id2).toBe('codec-2');
    expect(id3).toBe('codec-3');

    // IDs should be different
    expect(id1).not.toBe(id2);
    expect(id2).not.toBe(id3);
  });

  it('should work in Map as keys', () => {
    const codecMap = new Map<CodecId, string>();
    const id1 = asCodecId('test-codec-1');
    const id2 = asCodecId('test-codec-2');

    codecMap.set(id1, 'Codec 1');
    codecMap.set(id2, 'Codec 2');

    expect(codecMap.get(id1)).toBe('Codec 1');
    expect(codecMap.get(id2)).toBe('Codec 2');
    expect(codecMap.size).toBe(2);
  });

  it('should work in arrays', () => {
    const ids: CodecId[] = [
      asCodecId('codec-a'),
      asCodecId('codec-b'),
      asCodecId('codec-c'),
    ];

    expect(ids.length).toBe(3);
    expect(unwrapCodecId(ids[0]!)).toBe('codec-a');
    expect(unwrapCodecId(ids[1]!)).toBe('codec-b');
    expect(unwrapCodecId(ids[2]!)).toBe('codec-c');
  });
});

describe('Branded Types - ValidatorPath', () => {
  it('should create branded ValidatorPath from string', () => {
    const path = asValidatorPath('user.email');

    expect(typeof path).toBe('string');
    expect(path).toBe('user.email');

    // Compile-time demonstration: Branded type assignment validates at compile time
    const _typeCheck: ValidatorPath = path;
    // No runtime assertion - TypeScript validates the type assignment during type checking
  });

  it('should unwrap ValidatorPath to string', () => {
    const path = asValidatorPath('config.nested.value');
    const unwrapped = unwrapValidatorPath(path);

    expect(unwrapped).toBe('config.nested.value');
    expect(typeof unwrapped).toBe('string');
  });

  it('should handle various path formats', () => {
    const paths = [
      asValidatorPath('simple'),
      asValidatorPath('user.profile'),
      asValidatorPath('deeply.nested.object.field'),
      asValidatorPath('array[0]'),
      asValidatorPath('union[type:0]'),
      asValidatorPath('record[key]'),
    ];

    expect(paths[0]).toBe('simple');
    expect(paths[1]).toBe('user.profile');
    expect(paths[2]).toBe('deeply.nested.object.field');
    expect(paths[3]).toBe('array[0]');
    expect(paths[4]).toBe('union[type:0]');
    expect(paths[5]).toBe('record[key]');
  });

  it('should handle empty path', () => {
    const path = asValidatorPath('');
    expect(path).toBe('');
    expect(unwrapValidatorPath(path)).toBe('');
  });
});

describe('Branded Types - SchemaDepth', () => {
  it('should create branded SchemaDepth from number', () => {
    const depth = asSchemaDepth(5);

    expect(typeof depth).toBe('number');
    expect(depth).toBe(5);

    // Compile-time demonstration: Branded type assignment validates at compile time
    const _typeCheck: SchemaDepth = depth;
    // No runtime assertion - TypeScript validates the type assignment during type checking
  });

  it('should unwrap SchemaDepth to number', () => {
    const depth = asSchemaDepth(10);
    const unwrapped = unwrapSchemaDepth(depth);

    expect(unwrapped).toBe(10);
    expect(typeof unwrapped).toBe('number');
  });

  it('should handle depth increments', () => {
    let depth = asSchemaDepth(0);
    expect(depth).toBe(0);

    // Simulate depth tracking
    depth = asSchemaDepth(unwrapSchemaDepth(depth) + 1);
    expect(depth).toBe(1);

    depth = asSchemaDepth(unwrapSchemaDepth(depth) + 1);
    expect(depth).toBe(2);
  });

  it('should handle maximum depth scenarios', () => {
    const maxDepth = asSchemaDepth(16);
    const threshold = asSchemaDepth(
      Math.floor(unwrapSchemaDepth(maxDepth) * 0.8)
    );

    expect(unwrapSchemaDepth(maxDepth)).toBe(16);
    expect(unwrapSchemaDepth(threshold)).toBe(12); // 80% of 16
  });

  it('should work with negative depths (edge case)', () => {
    const negativeDepth = asSchemaDepth(-1);
    expect(negativeDepth).toBe(-1);
    expect(unwrapSchemaDepth(negativeDepth)).toBe(-1);
  });
});

describe('ConversionError - Branded Error Type', () => {
  it('should create branded ConversionError', () => {
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: 'z.refine() has no Convex equivalent',
      zodType: 'refine',
    });

    expect(error).toHaveProperty('__brand', 'ConversionError');
    expect(error).toHaveProperty('code', 'UNSUPPORTED_TYPE');
    expect(error).toHaveProperty(
      'message',
      'z.refine() has no Convex equivalent'
    );
    expect(error).toHaveProperty('zodType', 'refine');
  });

  it('should create error with optional location', () => {
    const error = createConversionError('DEPTH_LIMIT_EXCEEDED', {
      message: 'Maximum depth exceeded',
      zodType: 'object',
      location: asValidatorPath('user.nested.deep'),
    });

    expect(error.location).toBe('user.nested.deep');
  });

  it('should create error with depth information', () => {
    const error = createConversionError('DEPTH_LIMIT_WARNING', {
      message: 'Approaching depth limit',
      zodType: 'object',
      depth: 13,
    });

    expect(error.depth).toBe(13);
  });

  it('should create error with both location and depth', () => {
    const error = createConversionError('FALLBACK_TO_ANY', {
      message: 'Unrecognized type',
      zodType: 'unknown',
      location: asValidatorPath('config.settings'),
      depth: 5,
    });

    expect(error.location).toBe('config.settings');
    expect(error.depth).toBe(5);
  });

  it('should handle all error codes', () => {
    const codes = [
      'UNSUPPORTED_TYPE',
      'FALLBACK_TO_ANY',
      'INTERNAL_API_ACCESS',
      'DEPTH_LIMIT_WARNING',
      'DEPTH_LIMIT_EXCEEDED',
    ] as const;

    codes.forEach(code => {
      const error = createConversionError(code, {
        message: `Test error for ${code}`,
        zodType: 'test',
      });

      expect(error.code).toBe(code);
      expect(error.__brand).toBe('ConversionError');
    });
  });
});

describe('ConversionError - Type Guard', () => {
  it('should identify valid ConversionError', () => {
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: 'Test error',
      zodType: 'test',
    });

    expect(isConversionError(error)).toBe(true);
  });

  it('should reject plain objects', () => {
    const plainObj = {
      code: 'UNSUPPORTED_TYPE',
      message: 'Test error',
      zodType: 'test',
    };

    expect(isConversionError(plainObj)).toBe(false);
  });

  it('should reject objects with wrong brand', () => {
    const wrongBrand = {
      __brand: 'SomeOtherBrand',
      code: 'UNSUPPORTED_TYPE',
      message: 'Test error',
      zodType: 'test',
    };

    expect(isConversionError(wrongBrand)).toBe(false);
  });

  it('should reject primitive values', () => {
    expect(isConversionError('string')).toBe(false);
    expect(isConversionError(42)).toBe(false);
    expect(isConversionError(true)).toBe(false);
    expect(isConversionError(null)).toBe(false);
    expect(isConversionError(undefined)).toBe(false);
  });

  it('should reject objects missing required fields', () => {
    const missingCode = {
      __brand: 'ConversionError',
      message: 'Test error',
      zodType: 'test',
    };

    const missingMessage = {
      __brand: 'ConversionError',
      code: 'UNSUPPORTED_TYPE',
      zodType: 'test',
    };

    const missingZodType = {
      __brand: 'ConversionError',
      code: 'UNSUPPORTED_TYPE',
      message: 'Test error',
    };

    expect(isConversionError(missingCode)).toBe(false);
    expect(isConversionError(missingMessage)).toBe(false);
    expect(isConversionError(missingZodType)).toBe(false);
  });
});

describe('ConversionError - Serialization', () => {
  it('should serialize error to plain object', () => {
    const error = createConversionError('UNSUPPORTED_TYPE', {
      message: 'Test error',
      zodType: 'test',
      location: asValidatorPath('user.field'),
      depth: 5,
    });

    const serialized = serializeConversionError(error);

    // Should not have __brand in serialized form
    expect(serialized).not.toHaveProperty('__brand');

    // Should have all other properties
    expect(serialized).toHaveProperty('code', 'UNSUPPORTED_TYPE');
    expect(serialized).toHaveProperty('message', 'Test error');
    expect(serialized).toHaveProperty('zodType', 'test');
    expect(serialized).toHaveProperty('location', 'user.field');
    expect(serialized).toHaveProperty('depth', 5);
  });

  it('should be JSON serializable', () => {
    const error = createConversionError('FALLBACK_TO_ANY', {
      message: 'Fallback to any',
      zodType: 'custom',
      location: asValidatorPath('nested.path'),
    });

    const serialized = serializeConversionError(error);
    const json = JSON.stringify(serialized);
    const parsed = JSON.parse(json);

    expect(parsed.code).toBe('FALLBACK_TO_ANY');
    expect(parsed.message).toBe('Fallback to any');
    expect(parsed.zodType).toBe('custom');
    expect(parsed.location).toBe('nested.path');
  });
});

describe('Branded Types - Type Safety (Compile-Time)', () => {
  /**
   * These tests validate compile-time type safety.
   * The following code would NOT compile if uncommented:
   */

  it('should demonstrate type safety at compile time', () => {
    const codecId = asCodecId('test-codec');
    const path = asValidatorPath('test.path');
    const depth = asSchemaDepth(5);

    // These work (same type)
    const id2: CodecId = codecId;
    const path2: ValidatorPath = path;
    const depth2: SchemaDepth = depth;

    expect(id2).toBe(codecId);
    expect(path2).toBe(path);
    expect(depth2).toBe(depth);

    // ❌ The following would NOT compile (uncomment to test):
    // const wrongMix1: CodecId = path;  // ValidatorPath not assignable to CodecId
    // const wrongMix2: ValidatorPath = codecId;  // CodecId not assignable to ValidatorPath
    // const wrongMix3: SchemaDepth = codecId;  // CodecId not assignable to SchemaDepth

    // ✅ But unwrapping allows conversion:
    const plainString1 = unwrapCodecId(codecId);
    const plainString2 = unwrapValidatorPath(path);
    const plainNumber = unwrapSchemaDepth(depth);

    expect(typeof plainString1).toBe('string');
    expect(typeof plainString2).toBe('string');
    expect(typeof plainNumber).toBe('number');
  });

  it('should work with function signatures', () => {
    function acceptCodecId(id: CodecId): string {
      return `Codec: ${unwrapCodecId(id)}`;
    }

    function acceptValidatorPath(path: ValidatorPath): string {
      return `Path: ${unwrapValidatorPath(path)}`;
    }

    const codecId = asCodecId('my-codec');
    const path = asValidatorPath('my.path');

    expect(acceptCodecId(codecId)).toBe('Codec: my-codec');
    expect(acceptValidatorPath(path)).toBe('Path: my.path');

    // ❌ Would not compile:
    // acceptCodecId(path);  // Type error
    // acceptValidatorPath(codecId);  // Type error
  });

  it('should prevent mixing branded types (negative cases with @ts-expect-error)', () => {
    const codecId = asCodecId('test-codec');
    const path = asValidatorPath('test.path');
    const depth = asSchemaDepth(5);

    // These should all fail type checking - @ts-expect-error ensures they do
    // @ts-expect-error - CodecId not assignable to ValidatorPath
    const _wrongMix1: ValidatorPath = codecId;

    // @ts-expect-error - ValidatorPath not assignable to CodecId
    const _wrongMix2: CodecId = path;

    // @ts-expect-error - CodecId not assignable to SchemaDepth
    const _wrongMix3: SchemaDepth = codecId;

    // @ts-expect-error - ValidatorPath not assignable to SchemaDepth
    const _wrongMix4: SchemaDepth = path;

    // @ts-expect-error - SchemaDepth not assignable to CodecId
    const _wrongMix5: CodecId = depth;

    // @ts-expect-error - SchemaDepth not assignable to ValidatorPath
    const _wrongMix6: ValidatorPath = depth;

    // Verify runtime values still exist (prevents unused variable warnings)
    expect(_wrongMix1).toBeDefined();
    expect(_wrongMix2).toBeDefined();
    expect(_wrongMix3).toBeDefined();
    expect(_wrongMix4).toBeDefined();
    expect(_wrongMix5).toBeDefined();
    expect(_wrongMix6).toBeDefined();
  });
});

describe('Generic brand() Function', () => {
  it('should create branded string types', () => {
    type UserId = string & { __brand: 'UserId' };
    type SessionId = string & { __brand: 'SessionId' };

    const userId = brand<string, 'UserId'>('user_12345');
    const sessionId = brand<string, 'SessionId'>('session_abc');

    // Runtime values are plain strings
    expect(typeof userId).toBe('string');
    expect(typeof sessionId).toBe('string');
    expect(userId).toBe('user_12345');
    expect(sessionId).toBe('session_abc');

    // Compile-time type checking works
    const _userIdCheck: UserId = userId;
    const _sessionIdCheck: SessionId = sessionId;

    // Runtime verification
    expect(_userIdCheck).toBe('user_12345');
    expect(_sessionIdCheck).toBe('session_abc');
  });

  it('should create branded number types', () => {
    type Timestamp = number & { __brand: 'Timestamp' };
    type Duration = number & { __brand: 'Duration' };
    type Price = number & { __brand: 'Price' };

    const timestamp = brand<number, 'Timestamp'>(1234567890);
    const duration = brand<number, 'Duration'>(5000);
    const price = brand<number, 'Price'>(29.99);

    // Runtime values are plain numbers
    expect(typeof timestamp).toBe('number');
    expect(typeof duration).toBe('number');
    expect(typeof price).toBe('number');
    expect(timestamp).toBe(1234567890);
    expect(duration).toBe(5000);
    expect(price).toBe(29.99);

    // Compile-time type checking
    const _timestampCheck: Timestamp = timestamp;
    const _durationCheck: Duration = duration;
    const _priceCheck: Price = price;

    expect(_timestampCheck).toBe(1234567890);
    expect(_durationCheck).toBe(5000);
    expect(_priceCheck).toBe(29.99);
  });

  it('should create branded object types', () => {
    type UserData = { name: string; age: number };
    type ValidatedUser = UserData & { __brand: 'ValidatedUser' };
    type SanitizedUser = UserData & { __brand: 'SanitizedUser' };

    const userData: UserData = { name: 'Alice', age: 30 };
    const validatedUser = brand<UserData, 'ValidatedUser'>(userData);
    const sanitizedUser = brand<UserData, 'SanitizedUser'>({ ...userData });

    // Runtime values are plain objects
    expect(validatedUser).toEqual({ name: 'Alice', age: 30 });
    expect(sanitizedUser).toEqual({ name: 'Alice', age: 30 });
    expect(validatedUser.name).toBe('Alice');
    expect(validatedUser.age).toBe(30);

    // Compile-time type checking
    const _validatedCheck: ValidatedUser = validatedUser;
    const _sanitizedCheck: SanitizedUser = sanitizedUser;

    expect(_validatedCheck).toEqual({ name: 'Alice', age: 30 });
    expect(_sanitizedCheck).toEqual({ name: 'Alice', age: 30 });
  });

  it('should create branded array types', () => {
    type ItemId = string;
    type ValidatedItemIds = ItemId[] & { __brand: 'ValidatedItemIds' };

    const itemIds: ItemId[] = ['item1', 'item2', 'item3'];
    const validatedIds = brand<ItemId[], 'ValidatedItemIds'>(itemIds);

    // Runtime value is plain array
    expect(Array.isArray(validatedIds)).toBe(true);
    expect(validatedIds).toEqual(['item1', 'item2', 'item3']);
    expect(validatedIds.length).toBe(3);

    // Compile-time type checking
    const _validatedCheck: ValidatedItemIds = validatedIds;
    expect(_validatedCheck).toEqual(['item1', 'item2', 'item3']);
  });

  it('should work with type aliases and helper functions', () => {
    type Email = string & { __brand: 'Email' };
    type PhoneNumber = string & { __brand: 'PhoneNumber' };

    // Create helper functions (recommended pattern)
    const asEmail = (value: string): Email => brand<string, 'Email'>(value);
    const asPhoneNumber = (value: string): PhoneNumber =>
      brand<string, 'PhoneNumber'>(value);

    const email = asEmail('user@example.com');
    const phone = asPhoneNumber('+1-555-1234');

    expect(email).toBe('user@example.com');
    expect(phone).toBe('+1-555-1234');

    // Type-safe function signatures
    function sendEmail(to: Email): string {
      return `Sending to ${to}`;
    }

    function callPhone(number: PhoneNumber): string {
      return `Calling ${number}`;
    }

    expect(sendEmail(email)).toBe('Sending to user@example.com');
    expect(callPhone(phone)).toBe('Calling +1-555-1234');
  });

  it('should prevent mixing different branded types (negative cases)', () => {
    type UserId = string & { __brand: 'UserId' };
    type SessionId = string & { __brand: 'SessionId' };
    type Timestamp = number & { __brand: 'Timestamp' };
    type Duration = number & { __brand: 'Duration' };

    const userId = brand<string, 'UserId'>('user_123');
    const sessionId = brand<string, 'SessionId'>('session_abc');
    const timestamp = brand<number, 'Timestamp'>(Date.now());
    const duration = brand<number, 'Duration'>(5000);

    // These should all fail type checking - @ts-expect-error ensures they do
    // @ts-expect-error - UserId not assignable to SessionId
    const _wrongString1: SessionId = userId;

    // @ts-expect-error - SessionId not assignable to UserId
    const _wrongString2: UserId = sessionId;

    // @ts-expect-error - Timestamp not assignable to Duration
    const _wrongNumber1: Duration = timestamp;

    // @ts-expect-error - Duration not assignable to Timestamp
    const _wrongNumber2: Timestamp = duration;

    // @ts-expect-error - Number brand not assignable to string brand
    const _wrongType1: UserId = timestamp;

    // @ts-expect-error - String brand not assignable to number brand
    const _wrongType2: Timestamp = userId;

    // Verify runtime values still exist
    expect(_wrongString1).toBeDefined();
    expect(_wrongString2).toBeDefined();
    expect(_wrongNumber1).toBeDefined();
    expect(_wrongNumber2).toBeDefined();
    expect(_wrongType1).toBeDefined();
    expect(_wrongType2).toBeDefined();
  });

  it('should work with function parameters and return types', () => {
    type SafeHtml = string & { __brand: 'SafeHtml' };
    type RawHtml = string & { __brand: 'RawHtml' };

    function sanitize(html: RawHtml): SafeHtml {
      // Simulate sanitization
      const cleaned = html.replace(/<script>/g, '');
      return brand<string, 'SafeHtml'>(cleaned);
    }

    function render(html: SafeHtml): string {
      return `Rendered: ${html}`;
    }

    const rawHtml = brand<string, 'RawHtml'>('<div>Content</div>');
    const safeHtml = sanitize(rawHtml);

    expect(safeHtml).toBe('<div>Content</div>');
    expect(render(safeHtml)).toBe('Rendered: <div>Content</div>');
  });

  it('should work with complex nested types', () => {
    type Config = {
      apiKey: string;
      timeout: number;
    };
    type ValidatedConfig = Config & { __brand: 'ValidatedConfig' };

    function validateConfig(config: Config): ValidatedConfig {
      if (!config.apiKey || config.timeout <= 0) {
        throw new Error('Invalid config');
      }
      return brand<Config, 'ValidatedConfig'>(config);
    }

    const config: Config = { apiKey: 'secret', timeout: 5000 };
    const validated = validateConfig(config);

    expect(validated.apiKey).toBe('secret');
    expect(validated.timeout).toBe(5000);

    // Compile-time type checking
    const _validatedCheck: ValidatedConfig = validated;
    expect(_validatedCheck).toEqual({ apiKey: 'secret', timeout: 5000 });
  });

  it('should preserve value identity (zero runtime cost)', () => {
    type TestBrand = string & { __brand: 'TestBrand' };

    const original = 'test-value';
    const branded = brand<string, 'TestBrand'>(original);

    // Same reference (no copy made)
    expect(branded).toBe(original);

    // Brand is type-only - runtime value is still a primitive string
    expect(typeof branded).toBe('string');

    // Works with objects too
    const obj = { x: 1, y: 2 };
    const brandedObj = brand<typeof obj, 'Point2D'>(obj);

    expect(brandedObj).toBe(obj); // Same reference
    expect('__brand' in brandedObj).toBe(false);
  });
});

describe('Generic unbrand() Function', () => {
  it('should unwrap branded string types', () => {
    type UserId = string & { __brand: 'UserId' };
    type Email = string & { __brand: 'Email' };

    const userId = brand<string, 'UserId'>('user_123');
    const email = brand<string, 'Email'>('user@example.com');

    const plainUserId = unbrand(userId);
    const plainEmail = unbrand(email);

    expect(plainUserId).toBe('user_123');
    expect(plainEmail).toBe('user@example.com');
    expect(typeof plainUserId).toBe('string');
    expect(typeof plainEmail).toBe('string');
  });

  it('should unwrap branded number types', () => {
    type Timestamp = number & { __brand: 'Timestamp' };
    type Price = number & { __brand: 'Price' };

    const timestamp = brand<number, 'Timestamp'>(1234567890);
    const price = brand<number, 'Price'>(99.99);

    const plainTimestamp = unbrand(timestamp);
    const plainPrice = unbrand(price);

    expect(plainTimestamp).toBe(1234567890);
    expect(plainPrice).toBe(99.99);
    expect(typeof plainTimestamp).toBe('number');
    expect(typeof plainPrice).toBe('number');
  });

  it('should unwrap branded object types', () => {
    type UserData = { name: string; age: number };
    type ValidatedUser = UserData & { __brand: 'ValidatedUser' };

    const userData: UserData = { name: 'Bob', age: 25 };
    const validatedUser = brand<UserData, 'ValidatedUser'>(userData);

    const plainUser = unbrand(validatedUser);

    expect(plainUser).toEqual({ name: 'Bob', age: 25 });
    expect(plainUser.name).toBe('Bob');
    expect(plainUser.age).toBe(25);
  });

  it('should work with API boundary scenarios', () => {
    type Email = string & { __brand: 'Email' };

    const email = brand<string, 'Email'>('api@example.com');

    // Simulate API call requiring plain string
    function sendToApi(data: { email: string }) {
      return `Sent: ${data.email}`;
    }

    const result = sendToApi({ email: unbrand(email) });
    expect(result).toBe('Sent: api@example.com');
  });

  it('should work for logging scenarios', () => {
    type UserId = string & { __brand: 'UserId' };
    type SessionId = string & { __brand: 'SessionId' };

    const userId = brand<string, 'UserId'>('user_789');
    const sessionId = brand<string, 'SessionId'>('session_xyz');

    const logMessage = `User ${unbrand(userId)} started session ${unbrand(sessionId)}`;
    expect(logMessage).toBe('User user_789 started session session_xyz');
  });

  it('should preserve value identity (zero runtime cost)', () => {
    type TestBrand = string & { __brand: 'TestBrand' };

    const original = 'test-value';
    const branded = brand<string, 'TestBrand'>(original);
    const unbranded = unbrand(branded);

    // All same reference
    expect(branded).toBe(original);
    expect(unbranded).toBe(original);
    expect(unbranded).toBe(branded);
  });

  it('should work with package-specific branded types', () => {
    // Test that generic unbrand works with package-specific types
    const codecId = asCodecId('test-codec');
    const path = asValidatorPath('test.path');
    const depth = asSchemaDepth(5);

    const plainCodecId = unbrand(codecId);
    const plainPath = unbrand(path);
    const plainDepth = unbrand(depth);

    expect(plainCodecId).toBe('test-codec');
    expect(plainPath).toBe('test.path');
    expect(plainDepth).toBe(5);

    expect(typeof plainCodecId).toBe('string');
    expect(typeof plainPath).toBe('string');
    expect(typeof plainDepth).toBe('number');
  });

  it('should handle roundtrip brand/unbrand', () => {
    type TestId = string & { __brand: 'TestId' };

    const original = 'test-123';
    const branded = brand<string, 'TestId'>(original);
    const unbranded = unbrand(branded);
    const rebranded = brand<string, 'TestId'>(unbranded);

    expect(unbranded).toBe(original);
    expect(rebranded).toBe(original);

    // All same reference (zero cost)
    expect(branded).toBe(original);
    expect(unbranded).toBe(original);
    expect(rebranded).toBe(original);
  });
});

describe('Generic brand()/unbrand() - Integration', () => {
  it('should work together in type-safe workflows', () => {
    type RawInput = string & { __brand: 'RawInput' };
    type ValidatedInput = string & { __brand: 'ValidatedInput' };
    type SanitizedInput = string & { __brand: 'SanitizedInput' };

    function validate(raw: RawInput): ValidatedInput {
      const plainRaw = unbrand(raw);
      if (plainRaw.length === 0) throw new Error('Empty input');
      return brand<string, 'ValidatedInput'>(plainRaw);
    }

    function sanitize(validated: ValidatedInput): SanitizedInput {
      const plainValidated = unbrand(validated);
      const cleaned = plainValidated.trim().toLowerCase();
      return brand<string, 'SanitizedInput'>(cleaned);
    }

    function process(sanitized: SanitizedInput): string {
      return `Processed: ${unbrand(sanitized)}`;
    }

    const rawInput = brand<string, 'RawInput'>('  Test Input  ');
    const validated = validate(rawInput);
    const sanitized = sanitize(validated);
    const result = process(sanitized);

    expect(result).toBe('Processed: test input');
  });

  it('should enable state machine patterns', () => {
    type Draft = { text: string } & { __brand: 'Draft' };
    type Published = { text: string; publishedAt: number } & {
      __brand: 'Published';
    };
    type Archived = { text: string; archivedAt: number } & {
      __brand: 'Archived';
    };

    function publish(draft: Draft): Published {
      return brand<{ text: string; publishedAt: number }, 'Published'>({
        ...unbrand(draft),
        publishedAt: Date.now(),
      });
    }

    function archive(published: Published): Archived {
      return brand<{ text: string; archivedAt: number }, 'Archived'>({
        text: unbrand(published).text,
        archivedAt: Date.now(),
      });
    }

    const draft = brand<{ text: string }, 'Draft'>({ text: 'Article' });
    const published = publish(draft);
    const archived = archive(published);

    expect(unbrand(draft).text).toBe('Article');
    expect(unbrand(published).text).toBe('Article');
    expect(unbrand(published).publishedAt).toBeDefined();
    expect(unbrand(archived).text).toBe('Article');
    expect(unbrand(archived).archivedAt).toBeDefined();
  });

  it('should work with Map and Set collections', () => {
    type UserId = string & { __brand: 'UserId' };
    type UserData = { name: string; email: string };

    const userMap = new Map<UserId, UserData>();
    const userSet = new Set<UserId>();

    const user1Id = brand<string, 'UserId'>('user1');
    const user2Id = brand<string, 'UserId'>('user2');

    userMap.set(user1Id, { name: 'Alice', email: 'alice@example.com' });
    userMap.set(user2Id, { name: 'Bob', email: 'bob@example.com' });

    userSet.add(user1Id);
    userSet.add(user2Id);

    expect(userMap.size).toBe(2);
    expect(userSet.size).toBe(2);
    expect(userMap.get(user1Id)).toEqual({
      name: 'Alice',
      email: 'alice@example.com',
    });
    expect(userSet.has(user1Id)).toBe(true);
  });
});
