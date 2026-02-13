/**
 * @libar-dev/zod-convex-codecs - Codec Tests
 *
 * Tests for encoding/decoding between Zod-typed data and Convex-safe JSON
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { convexCodec, fromConvexJS, toConvexJS } from '../src/codec';

describe('convexCodec', () => {
  it('creates codec from Zod schema', () => {
    const schema = z.object({
      name: z.string(),
      age: z.number(),
    });

    const codec = convexCodec(schema);

    expect(codec).toHaveProperty('validator');
    expect(codec).toHaveProperty('encode');
    expect(codec).toHaveProperty('decode');
    expect(codec).toHaveProperty('pick');
  });

  it('encodes and decodes data correctly', () => {
    const schema = z.object({
      name: z.string(),
      age: z.number(),
    });

    const codec = convexCodec(schema);
    const original = { name: 'John', age: 30 };

    const encoded = codec.encode(original);
    const decoded = codec.decode(encoded);

    expect(decoded).toEqual(original);
  });

  it('handles optional fields correctly', () => {
    const schema = z.object({
      name: z.string(),
      nickname: z.string().optional(),
    });

    const codec = convexCodec(schema);

    const withNickname = { name: 'John', nickname: 'Johnny' };
    const withoutNickname = { name: 'Jane' };

    expect(codec.decode(codec.encode(withNickname))).toEqual(withNickname);
    expect(codec.decode(codec.encode(withoutNickname))).toEqual(
      withoutNickname
    );
  });

  it('converts dates to timestamps and back', () => {
    const schema = z.object({
      created: z.date(),
    });

    const codec = convexCodec(schema);
    const original = { created: new Date('2024-01-01T00:00:00Z') };

    const encoded = codec.encode(original);
    expect(encoded.created).toBe(original.created.getTime());

    const decoded = codec.decode(encoded);
    expect(decoded.created).toEqual(original.created);
  });

  it('handles nullable dates', () => {
    const schema = z.object({
      birthday: z.date().nullable(),
    });

    const codec = convexCodec(schema);

    const withDate = { birthday: new Date('1990-01-01') };
    const withNull = { birthday: null };

    const encodedDate = codec.encode(withDate);
    const decodedDate = codec.decode(encodedDate);
    expect(decodedDate.birthday).toEqual(withDate.birthday);

    const encodedNull = codec.encode(withNull);
    const decodedNull = codec.decode(encodedNull);
    expect(decodedNull.birthday).toBe(null);
  });

  it('pick method creates sub-codec', () => {
    const schema = z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      age: z.number(),
    });

    const codec = convexCodec(schema);
    const pickedCodec = codec.pick(['name', 'email']);

    const picked = { name: 'John', email: 'john@example.com' };

    const encoded = pickedCodec.encode(picked);
    const decoded = pickedCodec.decode(encoded);

    expect(decoded).toEqual(picked);
  });
});

describe('toConvexJS', () => {
  it('removes undefined values', () => {
    const input = {
      a: 'test',
      b: undefined,
      c: null,
      d: 0,
    };

    const result = toConvexJS(input);

    expect(result).toEqual({
      a: 'test',
      c: null,
      d: 0,
    });
    expect('b' in result).toBe(false);
  });

  it('converts dates to timestamps', () => {
    const date = new Date('2024-01-01T12:00:00Z');
    const input = {
      created: date,
      updated: null,
    };

    const result = toConvexJS(input);

    expect(result).toEqual({
      created: date.getTime(),
      updated: null,
    });
  });

  it('handles nested objects', () => {
    const input = {
      user: {
        name: 'John',
        metadata: {
          created: new Date('2024-01-01'),
          optional: undefined,
        },
      },
    };

    const result = toConvexJS(input);

    expect(result).toEqual({
      user: {
        name: 'John',
        metadata: {
          created: new Date('2024-01-01').getTime(),
        },
      },
    });
  });

  it('handles arrays', () => {
    const date = new Date();
    const input = {
      items: [1, 'test', date, null, undefined],
    };

    const result = toConvexJS(input);

    expect(result).toEqual({
      items: [1, 'test', date.getTime(), null, undefined],
    });
  });
});

describe('fromConvexJS', () => {
  it('converts timestamps to dates based on schema', () => {
    const schema = z.object({
      created: z.date(),
      count: z.number(),
    });

    const input = {
      created: 1704110400000, // 2024-01-01T12:00:00Z
      count: 42,
    };

    const result = fromConvexJS(input, schema);

    expect(result.created).toBeInstanceOf(Date);
    expect(result.created.getTime()).toBe(1704110400000);
    expect(result.count).toBe(42);
  });

  it('handles nullable dates', () => {
    const schema = z.object({
      birthday: z.date().nullable(),
    });

    const withTimestamp = { birthday: 1704110400000 };
    const withNull = { birthday: null };

    const result1 = fromConvexJS(withTimestamp, schema);
    expect(result1.birthday).toBeInstanceOf(Date);

    const result2 = fromConvexJS(withNull, schema);
    expect(result2.birthday).toBe(null);
  });

  it('handles nested schemas', () => {
    const schema = z.object({
      user: z.object({
        joined: z.date(),
        name: z.string(),
      }),
    });

    const input = {
      user: {
        joined: 1704110400000,
        name: 'John',
      },
    };

    const result = fromConvexJS(input, schema);

    expect(result.user.joined).toBeInstanceOf(Date);
    expect(result.user.name).toBe('John');
  });

  it('handles arrays with dates', () => {
    const schema = z.object({
      events: z.array(z.date()),
    });

    const input = {
      events: [1704110400000, 1704196800000],
    };

    const result = fromConvexJS(input, schema);

    expect(result.events).toHaveLength(2);
    expect(result.events[0]).toBeInstanceOf(Date);
    expect(result.events[1]).toBeInstanceOf(Date);
  });

  it('passes through non-date values unchanged', () => {
    const schema = z.object({
      name: z.string(),
      count: z.number(),
      active: z.boolean(),
    });

    const input = {
      name: 'test',
      count: 123,
      active: true,
    };

    const result = fromConvexJS(input, schema);

    expect(result).toEqual(input);
  });
});

describe('Union types', () => {
  it('handles regular union with object types', () => {
    const schema = z.union([
      z.object({ type: z.literal('text'), content: z.string() }),
      z.object({ type: z.literal('timestamp'), value: z.date() }),
    ]);

    const codec = convexCodec(schema);

    // Test text variant (no date)
    const textVariant = { type: 'text' as const, content: 'hello' };
    const encodedText = codec.encode(textVariant);
    const decodedText = codec.decode(encodedText);
    expect(decodedText).toEqual(textVariant);

    // Test timestamp variant (with date)
    const date = new Date('2024-01-01');
    const timestampVariant = { type: 'timestamp' as const, value: date };
    const encodedTs = codec.encode(timestampVariant);
    expect(encodedTs.value).toBe(date.getTime());
    const decodedTs = codec.decode(encodedTs);
    expect(decodedTs.value).toEqual(date);
  });

  it('handles union of primitives', () => {
    const schema = z.union([z.string(), z.number()]);
    const codec = convexCodec(schema);

    const stringVal = 'hello';
    const numberVal = 42;

    expect(codec.decode(codec.encode(stringVal))).toBe(stringVal);
    expect(codec.decode(codec.encode(numberVal))).toBe(numberVal);
  });
});

describe('Discriminated unions', () => {
  it('handles discriminated union with dates', () => {
    const schema = z.discriminatedUnion('type', [
      z.object({ type: z.literal('event'), date: z.date(), title: z.string() }),
      z.object({ type: z.literal('reminder'), time: z.date(), note: z.string() }),
    ]);

    const codec = convexCodec(schema);

    const eventDate = new Date('2024-06-15');
    const event = { type: 'event' as const, date: eventDate, title: 'Meeting' };
    const encodedEvent = codec.encode(event);
    expect(encodedEvent.date).toBe(eventDate.getTime());
    const decodedEvent = codec.decode(encodedEvent);
    expect(decodedEvent.date).toEqual(eventDate);
    expect(decodedEvent.type).toBe('event');

    const reminderTime = new Date('2024-06-20');
    const reminder = { type: 'reminder' as const, time: reminderTime, note: 'Call back' };
    const encodedReminder = codec.encode(reminder);
    expect(encodedReminder.time).toBe(reminderTime.getTime());
    const decodedReminder = codec.decode(encodedReminder);
    expect(decodedReminder.time).toEqual(reminderTime);
    expect(decodedReminder.type).toBe('reminder');
  });
});

describe('Record types', () => {
  it('handles record with date values', () => {
    const schema = z.record(z.string(), z.date());
    const codec = convexCodec(schema);

    const dates: Record<string, Date> = {
      start: new Date('2024-01-01'),
      end: new Date('2024-12-31'),
    };

    const encoded = codec.encode(dates);
    expect(encoded.start).toBe(dates.start.getTime());
    expect(encoded.end).toBe(dates.end.getTime());

    const decoded = codec.decode(encoded);
    expect(decoded.start).toEqual(dates.start);
    expect(decoded.end).toEqual(dates.end);
  });

  it('handles record with object values containing dates', () => {
    const schema = z.record(z.string(), z.object({
      timestamp: z.date(),
      value: z.number(),
    }));
    const codec = convexCodec(schema);

    const data = {
      metric1: { timestamp: new Date('2024-01-01'), value: 100 },
      metric2: { timestamp: new Date('2024-01-02'), value: 200 },
    };

    const decoded = codec.decode(codec.encode(data));
    expect(decoded.metric1.timestamp).toEqual(data.metric1.timestamp);
    expect(decoded.metric2.timestamp).toEqual(data.metric2.timestamp);
  });
});

describe('Default values', () => {
  it('handles schema with default date', () => {
    const defaultDate = new Date('2024-01-01');
    const schema = z.object({
      name: z.string(),
      created: z.date().default(defaultDate),
    });

    const codec = convexCodec(schema);

    // With explicit date
    const explicitDate = new Date('2024-06-15');
    const withDate = { name: 'test', created: explicitDate };
    const encodedWithDate = codec.encode(withDate);
    expect(encodedWithDate.created).toBe(explicitDate.getTime());

    // Note: default values are Zod's responsibility at parse time,
    // codec just handles the conversion
  });
});

describe('Deeply nested structures', () => {
  it('handles 5+ levels of nesting with dates', () => {
    const schema = z.object({
      level1: z.object({
        level2: z.object({
          level3: z.object({
            level4: z.object({
              level5: z.object({
                deepDate: z.date(),
              }),
            }),
          }),
        }),
      }),
    });

    const codec = convexCodec(schema);
    const deepDate = new Date('2024-12-25');
    const data = {
      level1: {
        level2: {
          level3: {
            level4: {
              level5: {
                deepDate,
              },
            },
          },
        },
      },
    };

    const encoded = codec.encode(data);
    expect(encoded.level1.level2.level3.level4.level5.deepDate).toBe(deepDate.getTime());

    const decoded = codec.decode(encoded);
    expect(decoded.level1.level2.level3.level4.level5.deepDate).toEqual(deepDate);
  });
});

describe('Arrays of arrays', () => {
  it('handles nested arrays with dates', () => {
    const schema = z.array(z.array(z.date()));
    const codec = convexCodec(schema);

    const dates = [
      [new Date('2024-01-01'), new Date('2024-01-02')],
      [new Date('2024-02-01'), new Date('2024-02-02')],
    ];

    const encoded = codec.encode(dates);
    expect(encoded[0][0]).toBe(dates[0][0].getTime());
    expect(encoded[1][1]).toBe(dates[1][1].getTime());

    const decoded = codec.decode(encoded);
    expect(decoded[0][0]).toEqual(dates[0][0]);
    expect(decoded[1][1]).toEqual(dates[1][1]);
  });

  it('handles array of objects containing arrays of dates', () => {
    const schema = z.array(z.object({
      name: z.string(),
      timestamps: z.array(z.date()),
    }));

    const codec = convexCodec(schema);
    const data = [
      { name: 'group1', timestamps: [new Date('2024-01-01'), new Date('2024-01-02')] },
      { name: 'group2', timestamps: [new Date('2024-02-01')] },
    ];

    const decoded = codec.decode(codec.encode(data));
    expect(decoded[0].timestamps[0]).toEqual(data[0].timestamps[0]);
    expect(decoded[1].timestamps[0]).toEqual(data[1].timestamps[0]);
  });
});

describe('Empty objects', () => {
  it('handles empty object schema', () => {
    const schema = z.object({});
    const codec = convexCodec(schema);

    const data = {};
    const decoded = codec.decode(codec.encode(data));
    expect(decoded).toEqual({});
  });

  it('handles object with optional fields all undefined', () => {
    const schema = z.object({
      a: z.string().optional(),
      b: z.number().optional(),
    });

    const codec = convexCodec(schema);
    const data = {};
    const decoded = codec.decode(codec.encode(data));
    expect(decoded).toEqual({});
  });
});

describe('Error cases', () => {
  it('throws when pick() is called on non-object schema', () => {
    const schema = z.string();
    const codec = convexCodec(schema);

    expect(() => codec.pick(['length' as never])).toThrow(
      'pick() can only be called on object schemas'
    );
  });

  it('throws when pick() is called on array schema', () => {
    const schema = z.array(z.string());
    const codec = convexCodec(schema);

    expect(() => codec.pick([0 as never])).toThrow(
      'pick() can only be called on object schemas'
    );
  });
});

describe('Edge cases - timestamps', () => {
  it('handles timestamp 0 (Unix epoch)', () => {
    const schema = z.object({ date: z.date() });
    const codec = convexCodec(schema);

    const epoch = new Date(0);
    const data = { date: epoch };

    const encoded = codec.encode(data);
    expect(encoded.date).toBe(0);

    const decoded = codec.decode(encoded);
    expect(decoded.date.getTime()).toBe(0);
  });

  it('handles negative timestamps (before epoch)', () => {
    const schema = z.object({ date: z.date() });
    const codec = convexCodec(schema);

    const beforeEpoch = new Date(-86400000); // 1969-12-31
    const data = { date: beforeEpoch };

    const encoded = codec.encode(data);
    expect(encoded.date).toBe(-86400000);

    const decoded = codec.decode(encoded);
    expect(decoded.date.getTime()).toBe(-86400000);
  });

  it('handles large timestamps (far future)', () => {
    const schema = z.object({ date: z.date() });
    const codec = convexCodec(schema);

    const farFuture = new Date('2100-12-31');
    const data = { date: farFuture };

    const encoded = codec.encode(data);
    expect(encoded.date).toBe(farFuture.getTime());

    const decoded = codec.decode(encoded);
    expect(decoded.date.getTime()).toBe(farFuture.getTime());
  });
});

describe('Round-trip consistency', () => {
  it('encode→decode returns equivalent value for complex schema', () => {
    const schema = z.object({
      id: z.string(),
      name: z.string(),
      count: z.number(),
      active: z.boolean(),
      created: z.date(),
      updated: z.date().nullable(),
      tags: z.array(z.string()),
      metadata: z.object({
        version: z.number(),
        lastModified: z.date(),
      }).optional(),
    });

    const codec = convexCodec(schema);
    const original = {
      id: 'abc123',
      name: 'Test',
      count: 42,
      active: true,
      created: new Date('2024-01-01'),
      updated: new Date('2024-06-15'),
      tags: ['a', 'b', 'c'],
      metadata: {
        version: 2,
        lastModified: new Date('2024-06-14'),
      },
    };

    const decoded = codec.decode(codec.encode(original));

    expect(decoded.id).toBe(original.id);
    expect(decoded.name).toBe(original.name);
    expect(decoded.count).toBe(original.count);
    expect(decoded.active).toBe(original.active);
    expect(decoded.created.getTime()).toBe(original.created.getTime());
    expect(decoded.updated!.getTime()).toBe(original.updated.getTime());
    expect(decoded.tags).toEqual(original.tags);
    expect(decoded.metadata!.version).toBe(original.metadata.version);
    expect(decoded.metadata!.lastModified.getTime()).toBe(original.metadata.lastModified.getTime());
  });

  it('multiple round trips produce same result', () => {
    const schema = z.object({
      date: z.date(),
      nested: z.object({ date: z.date() }),
    });

    const codec = convexCodec(schema);
    const original = {
      date: new Date('2024-01-01'),
      nested: { date: new Date('2024-02-01') },
    };

    // First round trip
    const first = codec.decode(codec.encode(original));
    // Second round trip
    const second = codec.decode(codec.encode(first));
    // Third round trip
    const third = codec.decode(codec.encode(second));

    expect(third.date.getTime()).toBe(original.date.getTime());
    expect(third.nested.date.getTime()).toBe(original.nested.date.getTime());
  });
});

describe('Schema reuse', () => {
  it('same codec can be used multiple times', () => {
    const schema = z.object({ date: z.date() });
    const codec = convexCodec(schema);

    const dates = [
      new Date('2024-01-01'),
      new Date('2024-02-01'),
      new Date('2024-03-01'),
    ];

    dates.forEach(date => {
      const data = { date };
      const decoded = codec.decode(codec.encode(data));
      expect(decoded.date.getTime()).toBe(date.getTime());
    });
  });

  it('codec created from same schema definition works consistently', () => {
    const createCodec = () => convexCodec(z.object({ date: z.date() }));

    const codec1 = createCodec();
    const codec2 = createCodec();

    const date = new Date('2024-01-01');
    const data = { date };

    const encoded1 = codec1.encode(data);
    const encoded2 = codec2.encode(data);

    expect(encoded1.date).toBe(encoded2.date);

    const decoded1 = codec1.decode(encoded1);
    const decoded2 = codec2.decode(encoded2);

    expect(decoded1.date.getTime()).toBe(decoded2.date.getTime());
  });
});

describe('toConvexJS with schema', () => {
  it('uses schema for type-aware conversion', () => {
    const schema = z.object({
      date: z.date(),
      count: z.number(),
    });

    const date = new Date('2024-01-01');
    const data = { date, count: 42 };

    const result = toConvexJS(schema, data);

    expect(result.date).toBe(date.getTime());
    expect(result.count).toBe(42);
  });
});

describe('pick with Date fields', () => {
  it('converts dates correctly in picked codec', () => {
    const schema = z.object({
      id: z.string(),
      name: z.string(),
      createdAt: z.date(),
      updatedAt: z.date(),
    });

    const codec = convexCodec(schema);
    const dateCodec = codec.pick(['createdAt', 'updatedAt']);

    const created = new Date('2024-01-01');
    const updated = new Date('2024-06-15');
    const data = { createdAt: created, updatedAt: updated };

    const encoded = dateCodec.encode(data);
    expect(encoded.createdAt).toBe(created.getTime());
    expect(encoded.updatedAt).toBe(updated.getTime());

    const decoded = dateCodec.decode(encoded);
    expect(decoded.createdAt).toEqual(created);
    expect(decoded.updatedAt).toEqual(updated);
  });

  it('supports object format for pick', () => {
    const schema = z.object({
      id: z.string(),
      name: z.string(),
      age: z.number(),
    });

    const codec = convexCodec(schema);
    const picked = codec.pick({ name: true, age: true } as Record<'name' | 'age', true>);

    const data = { name: 'Alice', age: 30 };
    const decoded = picked.decode(picked.encode(data));
    expect(decoded).toEqual(data);
  });
});

describe('Error message content', () => {
  it('pick() error includes descriptive message for string schema', () => {
    const codec = convexCodec(z.string());
    expect(() => codec.pick(['length' as never])).toThrow(
      /pick\(\) can only be called on object schemas/
    );
  });

  it('pick() error includes descriptive message for number schema', () => {
    const codec = convexCodec(z.number());
    expect(() => codec.pick(['toFixed' as never])).toThrow(
      /pick\(\) can only be called on object schemas/
    );
  });
});

describe('Encode with extra fields', () => {
  it('schema-aware encoding passes through fields not in schema', () => {
    const schema = z.object({
      name: z.string(),
      date: z.date(),
    });

    const date = new Date('2024-01-01');
    // Pass extra field not in schema
    const data = { name: 'test', date, extra: 'bonus' };

    const result = toConvexJS(schema, data as { name: string; date: Date });
    expect(result.name).toBe('test');
    expect(result.date).toBe(date.getTime());
    // Extra fields should be passed through with basic conversion
    expect((result as Record<string, unknown>)['extra']).toBe('bonus');
  });
});

describe('Tuple encode/decode', () => {
  it('round-trips tuple with Date elements', () => {
    const schema = z.tuple([z.string(), z.date(), z.number()]);
    const codec = convexCodec(schema);

    const date = new Date('2024-03-15');
    const original: [string, Date, number] = ['hello', date, 42];

    const encoded = codec.encode(original);
    // Tuples are encoded as objects with _0, _1, _2 keys
    expect((encoded as Record<string, unknown>)['_0']).toBe('hello');
    expect((encoded as Record<string, unknown>)['_1']).toBe(date.getTime());
    expect((encoded as Record<string, unknown>)['_2']).toBe(42);

    const decoded = codec.decode(encoded);
    expect(decoded[0]).toBe('hello');
    expect(decoded[1]).toEqual(date);
    expect(decoded[2]).toBe(42);
  });
});

describe('Transform and Pipe schemas', () => {
  it('fromConvexJS passes through values for transform schemas', () => {
    const schema = z.string().transform(val => val.toUpperCase());

    const result = fromConvexJS('hello' as never, schema);
    expect(result).toBe('hello');
  });

  it('fromConvexJS passes through values for pipe schemas', () => {
    const schema = z.string().pipe(z.string().min(1));

    const result = fromConvexJS('hello' as never, schema);
    expect(result).toBe('hello');
  });
});
