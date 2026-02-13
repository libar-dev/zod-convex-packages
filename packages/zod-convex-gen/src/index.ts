/**
 * @libar-dev/zod-convex-gen
 *
 * Build-time Zod to Convex validator generator that eliminates Zod from
 * the runtime bundle, solving the 64MB memory limit issue in Convex.
 *
 * Key features:
 * - Two-stage conversion approach for 100% type coverage
 * - Schema-first configuration with Zod validation
 * - Branded types for compile-time safety
 * - Discriminated unions for type-safe validator introspection
 * - Zero configuration with automatic discovery
 * - Watch mode for development
 * - Handles all complex Zod types (z.record, unions, discriminated unions)
 * - Perfect parity with runtime behavior
 *
 * @example Basic CLI Usage
 * ```bash
 * # Generate validators from default locations
 * npx zod-convex-gen
 *
 * # Watch mode for development
 * npx zod-convex-gen --watch
 *
 * # Custom input/output directories
 * npx zod-convex-gen -i src/schemas -o convex/validators
 * ```
 *
 * @example Programmatic Usage
 * ```typescript
 * import { generateValidators, ValidatorGenerator } from '@libar-dev/zod-convex-gen';
 *
 * // Simple usage with defaults
 * await generateValidators();
 *
 * // Custom configuration
 * await generateValidators({
 *   input: ['src/table-schemas', 'src/validation-schemas'],
 *   output: 'convex/generatedValidators',
 *   schemaPattern: '*TableSchema',
 *   watch: false,
 * });
 *
 * // Full control with ValidatorGenerator
 * const generator = new ValidatorGenerator({
 *   input: 'src/schemas',
 *   output: 'convex/validators',
 *   maxInlineDepth: 2,  // TS2589 prevention
 *   extractUnions: true,
 * });
 * await generator.generate();
 * generator.cleanup();
 * ```
 *
 * @example Schema Definition Pattern
 * ```typescript
 * // src/table-schemas/users.ts
 * import { z } from 'zod';
 *
 * // Schema name must end with 'TableSchema' (configurable)
 * export const UsersTableSchema = z.object({
 *   name: z.string(),
 *   email: z.string().email(),
 *   role: z.enum(['admin', 'user']),
 * }).strict();
 *
 * // Export type alias for hybrid pattern
 * export type User = z.infer<typeof UsersTableSchema>;
 * ```
 *
 * @see {@link ValidatorGenerator} - Main generator class
 * @see {@link generateValidators} - Convenience function
 * @see {@link https://github.com/libar-dev/zod-convex/blob/main/packages/zod-convex/gen/docs/architecture.md Architecture}
 */

import { createRequire } from 'module';
import {
  DEFAULT_CONFIG,
  generateSampleConfig,
  loadConfig,
  matchesSchemaPattern,
  transformTableName,
} from './config.js';
import type {
  GeneratorConfig,
  VerbosityLevel,
  TableNameTransform,
  OutputMode,
  LoaderType,
} from './config.js';
import { GeneratorConfigSchema } from './config.js';
import { ValidatorGenerator, generateValidators } from './generator.js';
import type {
  DomainSchemas,
  GeneratorOptions,
  TableSchema,
} from './generator.js';
import {
  serializeValidator,
  serializeValidatorMap,
  serializeWithExtraction,
  serializeExtractedFields,
  serializeValidatorMapWithExtraction,
} from './serializer.js';
import type {
  SerializerOptions,
  ConvexValidator,
  SerializationWithExtractionResult,
  SerializeWithExtractionOptions,
  ValidatorMapWithExtractionResult,
} from './serializer.js';
import type {
  ExtractionContext,
  ExtractedValidator,
  ExtractionOptions,
  ExtractionKind,
} from './types/extraction.js';
import {
  createExtractionContext,
  generateExtractionName,
  shouldExtract,
  getExtractionsSortedByDepth,
  DEFAULT_EXTRACTION_OPTIONS,
} from './types/extraction.js';
import type {
  TableName,
  SchemaName,
  DomainName,
  FilePath,
  AbsolutePath,
  RelativePath,
  ValidatorKind,
} from './types/branded.js';
import {
  asTableName,
  asSchemaName,
  asDomainName,
  asFilePath,
  asAbsolutePath,
  asRelativePath,
  isPrimitiveKind,
  isCompositeKind,
} from './types/branded.js';

// ═══════════════════════════════════════════════════════════════════════════════
// CORE GENERATOR
// Main entry points for validator generation
// ═══════════════════════════════════════════════════════════════════════════════
export { ValidatorGenerator, generateValidators };
export type { GeneratorOptions, TableSchema, DomainSchemas };

// ═══════════════════════════════════════════════════════════════════════════════
// SERIALIZER
// Convert runtime validators to TypeScript code strings
// ═══════════════════════════════════════════════════════════════════════════════
export {
  serializeValidator,
  serializeValidatorMap,
  serializeWithExtraction,
  serializeExtractedFields,
  serializeValidatorMapWithExtraction,
};
export type {
  SerializerOptions,
  ConvexValidator,
  SerializationWithExtractionResult,
  SerializeWithExtractionOptions,
  ValidatorMapWithExtractionResult,
};

// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION (TS2589 PREVENTION)
// Utilities for extracting deeply nested structures to prevent type depth errors
// ═══════════════════════════════════════════════════════════════════════════════
export type {
  ExtractionContext,
  ExtractedValidator,
  ExtractionOptions,
  ExtractionKind,
};
export {
  createExtractionContext,
  generateExtractionName,
  shouldExtract,
  getExtractionsSortedByDepth,
  DEFAULT_EXTRACTION_OPTIONS,
};

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// Schema-first configuration with Zod validation
// ═══════════════════════════════════════════════════════════════════════════════
export {
  loadConfig,
  generateSampleConfig,
  transformTableName,
  matchesSchemaPattern,
  DEFAULT_CONFIG,
  GeneratorConfigSchema,
};
export type {
  GeneratorConfig,
  VerbosityLevel,
  TableNameTransform,
  OutputMode,
  LoaderType,
};

// ═══════════════════════════════════════════════════════════════════════════════
// BRANDED TYPES
// Compile-time type safety for names, paths, and validator kinds
// ═══════════════════════════════════════════════════════════════════════════════
export type {
  TableName,
  SchemaName,
  DomainName,
  FilePath,
  AbsolutePath,
  RelativePath,
  ValidatorKind,
};
export {
  asTableName,
  asSchemaName,
  asDomainName,
  asFilePath,
  asAbsolutePath,
  asRelativePath,
  isPrimitiveKind,
  isCompositeKind,
};

// ═══════════════════════════════════════════════════════════════════════════════
// CLI TYPES
// For programmatic CLI integration
// ═══════════════════════════════════════════════════════════════════════════════
export type { CliOptions } from './cli.js';

// ═══════════════════════════════════════════════════════════════════════════════
// PACKAGE METADATA
// ═══════════════════════════════════════════════════════════════════════════════
// Package metadata - read from package.json
const require = createRequire(import.meta.url);
const packageJson = require('../package.json');
export const VERSION: string = packageJson.version;
