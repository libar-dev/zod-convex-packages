/**
 * Converter Registry - Central initialization and exports
 *
 * This module initializes all built-in Zod-to-Convex type converters
 * and provides the public API for registering custom converters.
 *
 * @packageDocumentation
 */

import { registerZodConverter, _setSuppressOverwriteWarning } from './registry.js';

// Import all converter modules
import {
  stringConverter,
  numberConverter,
  bigintConverter,
  booleanConverter,
  dateConverter,
  nullConverter,
  nanConverter,
  STRING_FORMAT_TYPES,
  stringFormatConverter,
} from './primitives.js';

import {
  arrayConverter,
  objectConverter,
  recordConverter,
} from './collections.js';

import {
  unionConverter,
  discriminatedUnionConverter,
  enumConverter,
} from './unions.js';

import { literalConverter } from './literals.js';

import {
  nullableConverter,
  tupleConverter,
  lazyConverter,
} from './advanced.js';

import { pipeConverter } from './transforms.js';

import {
  anyConverter,
  unknownConverter,
  instanceofConverter,
  unsupportedTypeConverter,
  intersectionConverter,
} from './fallback.js';

/**
 * Initialize all built-in type converters.
 *
 * This function is called automatically when the mapping module loads.
 * It registers all standard Zod type converters in the registry.
 *
 * **Overwrite Behavior:**
 * Re-registering the same type name will overwrite the previous converter.
 * This is intentional and useful for:
 * - Testing: Clear registry and register test-specific converters
 * - Extensibility: Override built-in converters with custom implementations
 *
 * Users can register additional custom converters using `registerZodConverter()`.
 * Check for existing converters with `hasConverter()` before registration if
 * you want to preserve existing converters.
 *
 * @internal
 */
export function initializeConverters(): void {
  _setSuppressOverwriteWarning(true);
  try {
    // Primitives (via .def.type or instanceof fallback)
    registerZodConverter('string', stringConverter);
    registerZodConverter('number', numberConverter);
    registerZodConverter('bigint', bigintConverter);
    registerZodConverter('boolean', booleanConverter);
    registerZodConverter('date', dateConverter);
    registerZodConverter('null', nullConverter);
    registerZodConverter('nan', nanConverter);

    // Zod 4 String Formats (via constructor.name)
    // All string format types map to v.string() - use loop-based registration
    for (const typeName of STRING_FORMAT_TYPES) {
      registerZodConverter(typeName, stringFormatConverter);
    }

    // Collections (via .def.type)
    registerZodConverter('array', arrayConverter);
    registerZodConverter('object', objectConverter);
    registerZodConverter('record', recordConverter);

    // Unions (via .def.type and special case for discriminatedUnion)
    registerZodConverter('union', unionConverter);
    registerZodConverter('discriminatedUnion', discriminatedUnionConverter); // Special: constructor.name check
    registerZodConverter('enum', enumConverter);

    // Literals (via .def.type)
    registerZodConverter('literal', literalConverter);

    // Advanced (via .def.type or instanceof)
    registerZodConverter('nullable', nullableConverter);
    registerZodConverter('tuple', tupleConverter);
    registerZodConverter('lazy', lazyConverter);

    // Transforms (via .def.type='pipe' for both)
    // In Zod v4, z.string().transform(...) also produces def.type='pipe',
    // so pipeConverter handles both transforms and pipes.
    // transformConverter is exported from transforms.ts for direct use but not registered separately.
    registerZodConverter('pipe', pipeConverter);

    // Fallbacks (via .def.type or instanceof)
    registerZodConverter('any', anyConverter);
    registerZodConverter('unknown', unknownConverter);
    registerZodConverter('instanceof', instanceofConverter); // Special: constructor.name + checks
    registerZodConverter('undefined', unsupportedTypeConverter);
    registerZodConverter('void', unsupportedTypeConverter);
    registerZodConverter('never', unsupportedTypeConverter);
    registerZodConverter('intersection', intersectionConverter);
  } finally {
    _setSuppressOverwriteWarning(false);
  }
}

// Re-export public API for custom converter registration
export {
  registerZodConverter,
  getConverter,
  hasConverter,
} from './registry.js';
export type { ZodConverter, ConversionContext } from './registry.js';
