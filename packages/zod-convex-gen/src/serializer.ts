/**
 * Validator Serializer
 *
 * Converts runtime Convex validators to TypeScript code strings.
 * This is the core innovation that enables the two-stage conversion approach:
 * 1. Use @libar-dev/zod-convex-core to convert Zod → runtime Convex validator
 * 2. Serialize the runtime validator to TypeScript code
 *
 * TIER 3 File (Low-Level Utilities): This file performs deep introspection
 * of runtime validator objects, requiring flexible `any` usage for dynamic
 * property access. Discriminated unions provide type safety at the boundary.
 *
 * EXTRACTION SUPPORT (TS2589 Prevention):
 * This serializer supports automatic extraction of deeply nested objects/unions
 * into named validators. When extraction is enabled via ExtractionContext,
 * structures exceeding the depth threshold are collected for separate output.
 */

import type { ValidatorKind, TableName } from './types/branded.js';
import {
  type ExtractionContext,
  type ExtractedValidator,
  createExtractionContext,
  generateExtractionName,
  shouldExtract,
  getExtractionsSortedByDepth,
  DEFAULT_EXTRACTION_OPTIONS,
} from './types/extraction.js';

/**
 * Discriminated Union for Convex Validators
 *
 * Provides type-safe representation of runtime validator structure.
 * Each variant corresponds to a Convex validator type.
 */
export type ConvexValidator =
  | StringValidator
  | NumberValidator
  | BooleanValidator
  | NullValidator
  | BytesValidator
  | LiteralValidator
  | IdValidator
  | ArrayValidator
  | ObjectValidator
  | UnionValidator
  | RecordValidator
  | AnyValidator
  | OptionalValidator;

interface BaseValidator {
  readonly isOptional: 'required' | 'optional';
}

interface StringValidator extends BaseValidator {
  readonly kind: 'string';
}

interface NumberValidator extends BaseValidator {
  readonly kind: 'number' | 'float64' | 'int64' | 'bigint';
}

interface BooleanValidator extends BaseValidator {
  readonly kind: 'boolean';
}

interface NullValidator extends BaseValidator {
  readonly kind: 'null';
}

interface BytesValidator extends BaseValidator {
  readonly kind: 'bytes';
}

interface LiteralValidator extends BaseValidator {
  readonly kind: 'literal';
  readonly value: string | number | boolean;
}

interface IdValidator extends BaseValidator {
  readonly kind: 'id';
  readonly tableName: string;
}

interface ArrayValidator extends BaseValidator {
  readonly kind: 'array';
  readonly element: any; // Nested validator (recursive)
}

interface ObjectValidator extends BaseValidator {
  readonly kind: 'object';
  readonly fields: Record<string, any>; // Map of field validators
}

interface UnionValidator extends BaseValidator {
  readonly kind: 'union';
  readonly members: any[]; // Array of validators
}

interface RecordValidator extends BaseValidator {
  readonly kind: 'record';
  readonly key: any; // Key validator
  readonly value: any; // Value validator
}

interface AnyValidator extends BaseValidator {
  readonly kind: 'any';
}

interface OptionalValidator {
  readonly isOptional: 'optional';
  readonly innerValidator: any; // The wrapped validator
}

/**
 * Type guards for validator discrimination
 */
export const isStringValidator = (v: any): v is StringValidator =>
  v?.kind === 'string';

export const isNumberValidator = (v: any): v is NumberValidator =>
  v?.kind === 'number' ||
  v?.kind === 'float64' ||
  v?.kind === 'int64' ||
  v?.kind === 'bigint';

export const isBooleanValidator = (v: any): v is BooleanValidator =>
  v?.kind === 'boolean';

export const isNullValidator = (v: any): v is NullValidator =>
  v?.kind === 'null';

export const isBytesValidator = (v: any): v is BytesValidator =>
  v?.kind === 'bytes';

export const isLiteralValidator = (v: any): v is LiteralValidator =>
  v?.kind === 'literal';

export const isIdValidator = (v: any): v is IdValidator => v?.kind === 'id';

export const isArrayValidator = (v: any): v is ArrayValidator =>
  v?.kind === 'array';

export const isObjectValidator = (v: any): v is ObjectValidator =>
  v?.kind === 'object';

export const isUnionValidator = (v: any): v is UnionValidator =>
  v?.kind === 'union';

export const isRecordValidator = (v: any): v is RecordValidator =>
  v?.kind === 'record';

export const isAnyValidator = (v: any): v is AnyValidator => v?.kind === 'any';

export const isOptionalValidator = (v: any): v is OptionalValidator =>
  v?.isOptional === 'optional';

export interface SerializerOptions {
  /**
   * Indentation level for nested structures
   */
  indent?: number;

  /**
   * Whether to add 'as const' to the output
   */
  asConst?: boolean;

  /**
   * Maximum depth to prevent infinite recursion
   */
  maxDepth?: number;

  // ═══════════════════════════════════════════════════════════════════════════
  // EXTRACTION OPTIONS (TS2589 Prevention)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Extraction context for collecting nested structures
   * When provided, deeply nested objects/unions are extracted for separate output
   */
  extractionContext?: ExtractionContext;

  /**
   * Current nesting depth (relative to extraction context)
   * Used to determine when extraction threshold is exceeded
   */
  currentDepth?: number;

  /**
   * Whether we're currently inside an extraction (serializing extracted content)
   * When true, prevents recursive extraction of the same structure
   */
  insideExtraction?: boolean;
}

/**
 * Serializes a runtime Convex validator to TypeScript code string
 */
export function serializeValidator(
  validator: any,
  options: SerializerOptions = {}
): string {
  const { indent = 0, maxDepth = 20 } = options;

  if (indent > maxDepth) {
    return 'v.any()';
  }

  // Access the internal structure of the validator
  // Convex validators have these properties for introspection
  const v = validator as any;

  // Check if it's optional
  const isOptional = v.isOptional === 'optional';

  // Get the base validator (unwrap optional if needed)
  let baseValidator = v;
  if (isOptional && v.innerValidator) {
    baseValidator = v.innerValidator;
  }

  // Generate the base validator code
  let code = serializeBaseValidator(baseValidator, {
    ...options,
    indent: indent + 1,
  });

  // Wrap with v.optional() if needed
  if (isOptional) {
    code = `v.optional(${code})`;
  }

  return code;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION-AWARE SERIALIZATION (TS2589 Prevention)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Result of serialization with extraction
 */
export interface SerializationWithExtractionResult {
  /**
   * The serialized code (main schema with references to extracted validators)
   */
  code: string;

  /**
   * Extracted nested validators, sorted by depth (deepest first)
   * These should be output before the main schema
   */
  extractions: ExtractedValidator[];
}

/**
 * Options for serializeWithExtraction
 */
export interface SerializeWithExtractionOptions {
  /**
   * Maximum nesting depth before extraction (default: 2)
   */
  maxInlineDepth?: number;

  /**
   * Whether to extract deeply nested unions (default: true)
   */
  extractUnions?: boolean;

  /**
   * Minimum field count to trigger extraction (default: 3)
   */
  minFieldsForExtraction?: number;

  /**
   * Base serializer options
   */
  serializerOptions?: SerializerOptions;
}

/**
 * Serializes a validator with automatic extraction of deeply nested structures
 *
 * This is the primary entry point for TS2589-safe code generation.
 * Nested objects/unions exceeding the depth threshold are extracted into
 * separate named validators and returned alongside the main code.
 *
 * @param validator - Runtime Convex validator to serialize
 * @param schemaName - Name of the schema (used for extraction naming)
 * @param options - Extraction and serialization options
 * @returns Code and extracted validators
 *
 * @example
 * ```typescript
 * const { code, extractions } = serializeWithExtraction(
 *   myValidator,
 *   'bankTransaction' as TableName,
 *   { maxInlineDepth: 2 }
 * );
 *
 * // Output extracted validators first (deepest first)
 * for (const extraction of extractions) {
 *   output += `export const ${extraction.fieldsName} = ...;\n`;
 *   output += `export const ${extraction.objectName} = v.object(${extraction.fieldsName});\n`;
 * }
 *
 * // Then main schema with references
 * output += `export const bankTransactionFields = ${code};\n`;
 * ```
 */
export function serializeWithExtraction(
  validator: any,
  schemaName: TableName,
  options: SerializeWithExtractionOptions = {}
): SerializationWithExtractionResult {
  const {
    maxInlineDepth = DEFAULT_EXTRACTION_OPTIONS.maxInlineDepth,
    extractUnions = DEFAULT_EXTRACTION_OPTIONS.extractUnions,
    minFieldsForExtraction = DEFAULT_EXTRACTION_OPTIONS.minFieldsForExtraction,
    serializerOptions = {},
  } = options;

  // Create extraction context
  const context = createExtractionContext(schemaName, {
    maxInlineDepth,
    extractUnions,
    minFieldsForExtraction,
  });

  // Serialize with extraction context
  const code = serializeValidator(validator, {
    ...serializerOptions,
    extractionContext: context,
    currentDepth: 0,
    insideExtraction: false,
  });

  // Return code and sorted extractions
  return {
    code,
    extractions: getExtractionsSortedByDepth(context),
  };
}

/**
 * Serialize an extracted validator's fields (for output generation)
 *
 * This serializes the internal fields/members of an extracted structure
 * WITHOUT the outer v.object() or v.union() wrapper.
 *
 * @param extraction - The extracted validator to serialize
 * @param options - Serializer options
 * @returns Serialized fields code
 */
export function serializeExtractedFields(
  extraction: ExtractedValidator,
  options: SerializerOptions = {}
): string {
  const validator = extraction.validator as any;

  if (extraction.kind === 'object') {
    // For objects, serialize just the fields object
    const fields = validator.fields || validator._fields || {};
    return serializeValidatorMap(fields, {
      ...options,
      insideExtraction: true,
    });
  } else {
    // For unions, serialize the full union (no separate fields)
    return serializeValidator(validator, {
      ...options,
      insideExtraction: true,
    });
  }
}

/**
 * Serializes the base validator without optional wrapper
 *
 * Uses type guards for exhaustive checking and type safety
 */
function serializeBaseValidator(
  validator: any,
  options: SerializerOptions
): string {
  const { indent = 0 } = options;

  // Use type guards for type-safe discrimination
  if (isStringValidator(validator)) {
    return 'v.string()';
  }

  if (isNumberValidator(validator)) {
    // Handle all number variants
    if (validator.kind === 'int64' || validator.kind === 'bigint') {
      return 'v.int64()';
    }
    return 'v.float64()';
  }

  if (isBooleanValidator(validator)) {
    return 'v.boolean()';
  }

  if (isNullValidator(validator)) {
    return 'v.null()';
  }

  if (isBytesValidator(validator)) {
    return 'v.bytes()';
  }

  if (isIdValidator(validator)) {
    // IdValidator has tableName property (not _tableName)
    const tableName = validator.tableName || getTableName(validator);
    if (tableName) {
      return `v.id('${tableName}')`;
    }
    return 'v.any()';
  }

  if (isLiteralValidator(validator)) {
    // LiteralValidator has value property (not _literal)
    const literalValue = validator.value;
    if (literalValue !== undefined) {
      const valueStr =
        typeof literalValue === 'string'
          ? `'${escapeString(literalValue)}'`
          : String(literalValue);
      return `v.literal(${valueStr})`;
    }
    return 'v.any()';
  }

  if (isArrayValidator(validator)) {
    // ArrayValidator has element property (not _element)
    const element = validator.element;
    if (element) {
      const elementCode = serializeValidator(element, {
        ...options,
        indent: indent + 1,
      });
      return `v.array(${elementCode})`;
    }
    return 'v.array(v.any())';
  }

  if (isObjectValidator(validator)) {
    return serializeObjectValidator(validator, options);
  }

  if (isUnionValidator(validator)) {
    return serializeUnionValidator(validator, options);
  }

  if (isRecordValidator(validator)) {
    return serializeRecordValidator(validator, options);
  }

  if (isAnyValidator(validator)) {
    return 'v.any()';
  }

  // Fallback for unknown validator types (with fallback detection)
  // Access the kind property to attempt detection
  const kind: ValidatorKind =
    validator.kind || validator.type || getValidatorKind(validator);

  // Log warning for debugging (should not happen in production)
  if (process.env.DEBUG || process.env.VERBOSE) {
    console.warn(
      `Unknown validator kind: ${kind}. Falling back to v.any(). ` +
        `This might indicate an unsupported Convex validator type.`
    );
  }

  // Exhaustive check: if we reach here, we have an unknown validator
  // Return v.any() as safe fallback
  return 'v.any()';
}

/**
 * Serializes an object validator with its fields
 *
 * With extraction support: when ExtractionContext is provided and depth exceeds
 * threshold, the object is extracted and a reference is returned instead.
 */
function serializeObjectValidator(
  validator: any,
  options: SerializerOptions
): string {
  const {
    indent = 0,
    extractionContext,
    currentDepth = 0,
    insideExtraction = false,
  } = options;
  const fields = validator.fields || validator._fields || {};
  const fieldEntries = Object.entries(fields);

  // ═══════════════════════════════════════════════════════════════════════════
  // EXTRACTION CHECK
  // ═══════════════════════════════════════════════════════════════════════════
  // Check if this object should be extracted into a named validator
  if (extractionContext && !insideExtraction) {
    const shouldExtractThis = shouldExtract(
      extractionContext,
      'object',
      fieldEntries.length,
      currentDepth
    );

    if (shouldExtractThis) {
      return extractAndReference(
        validator,
        'object',
        extractionContext,
        options
      );
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STANDARD SERIALIZATION
  // ═══════════════════════════════════════════════════════════════════════════
  if (fieldEntries.length === 0) {
    return 'v.object({})';
  }

  const indentStr = '  '.repeat(indent + 1);
  const fieldLines = fieldEntries.map(([key, fieldValidator]) => {
    // Track path for extraction naming
    extractionContext?.pathStack.push(key);

    const fieldCode = serializeValidator(fieldValidator, {
      ...options,
      indent: indent + 1,
      currentDepth: currentDepth + 1, // Increment depth for nested validators
    });

    // Pop path after processing
    extractionContext?.pathStack.pop();

    return `${indentStr}${key}: ${fieldCode}`;
  });

  return `v.object({\n${fieldLines.join(',\n')}\n${'  '.repeat(indent)}})`;
}

/**
 * Extract a nested structure and return a reference to it
 *
 * This is called when a nested object/union exceeds the depth threshold.
 * The structure is stored in the extraction context for later output.
 *
 * @param validator - The validator to extract
 * @param kind - Type of structure ('object' or 'union')
 * @param context - Extraction context for collecting extractions
 * @param options - Serializer options
 * @returns Reference to the extracted validator (e.g., "bankTransactionConfigDateRangeObject")
 */
function extractAndReference(
  validator: any,
  kind: 'object' | 'union',
  context: ExtractionContext,
  options: SerializerOptions
): string {
  const { currentDepth = 0 } = options;
  const path = [...context.pathStack];
  const baseName = generateExtractionName(context.schemaName, path);

  // Calculate size for the extraction record
  let size: number;
  if (kind === 'object') {
    const fields = validator.fields || validator._fields || {};
    size = Object.keys(fields).length;
  } else {
    const members =
      validator.members || validator._members || validator.options || [];
    size = Array.isArray(members) ? members.length : 0;
  }

  // Create extraction record with kind-aware naming
  // Objects: *Fields + *Object (fields can be composed with v.object())
  // Unions: *Members + *Union (semantically correct for union members)
  const extraction: ExtractedValidator = {
    id: `${context.schemaName}_${context.idCounter++}`,
    path: path.join('.'),
    kind,
    depth: currentDepth,
    validator,
    size,
    fieldsName: kind === 'union' ? `${baseName}Members` : `${baseName}Fields`,
    objectName: kind === 'union' ? `${baseName}Union` : `${baseName}Object`,
    parentId: null,
  };

  // Store in context
  context.extractions.set(extraction.id, extraction);

  // Return reference to the extracted object
  return extraction.objectName;
}

/**
 * Serializes a union validator with its members
 *
 * With extraction support: when ExtractionContext is provided and depth exceeds
 * threshold (and extractUnions is enabled), the union is extracted.
 */
function serializeUnionValidator(
  validator: any,
  options: SerializerOptions
): string {
  const {
    extractionContext,
    currentDepth = 0,
    insideExtraction = false,
  } = options;

  // Try multiple ways to access members - different validator versions may use different properties
  const members =
    validator.members ||
    validator._members ||
    validator.options ||
    validator._options ||
    [];

  // Get member count for extraction decision
  const memberCount = Array.isArray(members) ? members.length : 0;

  // ═══════════════════════════════════════════════════════════════════════════
  // EXTRACTION CHECK
  // ═══════════════════════════════════════════════════════════════════════════
  // Check if this union should be extracted into a named validator
  // Unions are extracted if they have object members (complex unions)
  if (
    extractionContext &&
    !insideExtraction &&
    extractionContext.options.extractUnions
  ) {
    // Only extract unions that contain objects (complex unions)
    const hasObjectMembers =
      Array.isArray(members) &&
      members.some((m: any) => {
        const kind = m.kind || getValidatorKind(m);
        return kind === 'object';
      });

    if (hasObjectMembers) {
      const shouldExtractThis = shouldExtract(
        extractionContext,
        'union',
        memberCount,
        currentDepth
      );

      if (shouldExtractThis) {
        return extractAndReference(
          validator,
          'union',
          extractionContext,
          options
        );
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STANDARD SERIALIZATION
  // ═══════════════════════════════════════════════════════════════════════════
  if (!Array.isArray(members)) {
    // If members is not an array, it might be an iterable
    try {
      const membersArray = Array.from(members);
      if (membersArray.length >= 2) {
        return serializeUnionMembers(membersArray, options);
      }
    } catch {
      // Not iterable, fall back to v.any()
    }
    return 'v.any()';
  }

  if (members.length < 2) {
    // Union requires at least 2 members
    if (members.length === 1) {
      // Single member - return it directly
      return serializeValidator(members[0], options);
    }
    return 'v.any()';
  }

  return serializeUnionMembers(members, options);
}

/**
 * Helper to serialize union members with proper formatting
 */
function serializeUnionMembers(
  members: any[],
  options: SerializerOptions
): string {
  const { currentDepth = 0, extractionContext } = options;

  const memberCodes = members.map((member: any, index: number) => {
    // Track union member index in path for extraction naming
    extractionContext?.pathStack.push(String(index));

    const code = serializeValidator(member, {
      ...options,
      indent: (options.indent || 0) + 1,
      currentDepth: currentDepth + 1, // Increment depth for nested validators
    });

    extractionContext?.pathStack.pop();
    return code;
  });

  // Format for readability
  const { indent = 0 } = options;
  const indentStr = '  '.repeat(indent + 1);

  // Check if all members are simple literals
  const allLiterals = memberCodes.every((code: string) =>
    code.startsWith('v.literal(')
  );

  // Check if we have complex objects in the union
  const hasObjects = memberCodes.some((code: string) =>
    code.includes('v.object')
  );

  if (allLiterals) {
    // For enum-like unions, format on separate lines
    return `v.union(\n${memberCodes.map(code => `${indentStr}${code}`).join(',\n')}\n${'  '.repeat(indent)})`;
  } else if (hasObjects && memberCodes.length > 2) {
    // For complex unions with objects, use multi-line format for readability
    return `v.union(\n${memberCodes
      .map(code => {
        // Add proper indentation for multi-line objects
        const indentedCode = code
          .split('\n')
          .map((line, i) =>
            i === 0 ? `${indentStr}${line}` : `${indentStr}${line}`
          )
          .join('\n');
        return indentedCode;
      })
      .join(',\n')}\n${'  '.repeat(indent)})`;
  }

  // For other unions, inline format
  return `v.union(${memberCodes.join(', ')})`;
}

/**
 * Serializes a record validator
 */
function serializeRecordValidator(
  validator: any,
  options: SerializerOptions
): string {
  // Convex records have key and value properties (not plural!)
  const keys = validator.key || validator.keys || validator._keys;
  const values =
    validator.value ||
    validator.values ||
    validator._values ||
    validator.valueType ||
    validator._valueType;

  // Keys are usually v.string()
  const keyCode = keys ? serializeValidator(keys, options) : 'v.string()';

  // Serialize the value validator - ensure we handle all cases
  let valueCode = 'v.any()';
  if (values) {
    // Pass through to serializeValidator which will handle unions, objects, etc.
    valueCode = serializeValidator(values, options);
  }

  return `v.record(${keyCode}, ${valueCode})`;
}

/**
 * Helper to determine validator kind from its structure
 *
 * Returns ValidatorKind for type safety
 */
function getValidatorKind(validator: any): ValidatorKind {
  // Try to determine kind from validator structure
  if (validator._isConvexValidator === false) return 'any';

  // Check for kind property first (most reliable)
  if (validator.kind && typeof validator.kind === 'string') {
    return validator.kind as ValidatorKind;
  }

  // Check for type property (some validators use this)
  if (validator.type && typeof validator.type === 'string') {
    return validator.type as ValidatorKind;
  }

  // Check for specific validator patterns
  if (validator.tableName || validator._tableName) return 'id';
  // Be careful: 'value' can mean literal value OR record's value validator
  if (validator.value !== undefined && !validator.key) {
    // It's a literal if there's a value but no key property
    return 'literal';
  }
  if (validator._literal !== undefined) return 'literal';
  if (validator.element || validator._element) return 'array';
  if (validator.fields || validator._fields) return 'object';
  if (
    validator.members ||
    validator._members ||
    validator.options ||
    validator._options
  )
    return 'union';
  if (
    validator.key ||
    validator.keys ||
    validator._keys ||
    (validator.value && validator.key)
  )
    return 'record';

  // Check constructor name as fallback
  const constructorName = validator.constructor?.name;
  if (constructorName) {
    const typeMap: Record<string, ValidatorKind> = {
      VString: 'string',
      VFloat64: 'float64',
      VInt64: 'int64',
      VBoolean: 'boolean',
      VNull: 'null',
      VId: 'id',
      VLiteral: 'literal',
      VArray: 'array',
      VObject: 'object',
      VUnion: 'union',
      VRecord: 'record',
      VAny: 'any',
      // Additional patterns that might exist
      String: 'string',
      Number: 'float64',
      Boolean: 'boolean',
    };
    return typeMap[constructorName] || 'any';
  }

  // Last resort - check for validator methods/properties
  if (typeof validator.validate === 'function') {
    // It's a validator but we can't determine the type
    return 'any';
  }

  return 'any';
}

/**
 * Helper to extract table name from ID validator
 */
function getTableName(validator: any): string | undefined {
  // Try various properties where table name might be stored
  return (
    validator.tableName ||
    validator._tableName ||
    validator.table ||
    validator._table
  );
}

/**
 * Helper to escape strings for code generation
 */
function escapeString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

/**
 * Serializes a map of validators (for table fields)
 *
 * Supports extraction when ExtractionContext is provided in options.
 */
export function serializeValidatorMap(
  validators: Record<string, any>,
  options: SerializerOptions = {}
): string {
  const { extractionContext, currentDepth = 0 } = options;
  const entries = Object.entries(validators);

  if (entries.length === 0) {
    // Empty object - apply 'as const' if requested
    return options.asConst ? '{} as const' : '{}';
  }

  const fieldLines = entries.map(([key, validator]) => {
    // Track path for extraction naming
    extractionContext?.pathStack.push(key);

    const code = serializeValidator(validator, {
      ...options,
      indent: 1,
      currentDepth: currentDepth + 1, // Fields are at depth 1
    });

    extractionContext?.pathStack.pop();
    return `  ${key}: ${code}`;
  });

  const result = `{\n${fieldLines.join(',\n')}\n}`;

  return options.asConst ? `${result} as const` : result;
}

/**
 * Result of validator map serialization with extraction
 */
export interface ValidatorMapWithExtractionResult {
  /**
   * The serialized fields object code
   */
  code: string;

  /**
   * Extracted nested validators, sorted by depth (deepest first)
   */
  extractions: ExtractedValidator[];
}

/**
 * Serializes a map of validators with automatic extraction support
 *
 * This is the primary entry point for generating schema fields with TS2589 prevention.
 * Deeply nested objects/unions are extracted and returned separately.
 *
 * @param validators - Map of field name → validator
 * @param schemaName - Name of the schema (used for extraction naming)
 * @param options - Extraction and serialization options
 * @returns Code and extracted validators
 */
export function serializeValidatorMapWithExtraction(
  validators: Record<string, any>,
  schemaName: TableName,
  options: SerializeWithExtractionOptions = {}
): ValidatorMapWithExtractionResult {
  const {
    maxInlineDepth = DEFAULT_EXTRACTION_OPTIONS.maxInlineDepth,
    extractUnions = DEFAULT_EXTRACTION_OPTIONS.extractUnions,
    minFieldsForExtraction = DEFAULT_EXTRACTION_OPTIONS.minFieldsForExtraction,
    serializerOptions = {},
  } = options;

  // Create extraction context
  const context = createExtractionContext(schemaName, {
    maxInlineDepth,
    extractUnions,
    minFieldsForExtraction,
  });

  // Serialize with extraction context
  const code = serializeValidatorMap(validators, {
    ...serializerOptions,
    extractionContext: context,
    currentDepth: 0, // Start at depth 0 for top-level fields
    insideExtraction: false,
  });

  // Return code and sorted extractions
  return {
    code,
    extractions: getExtractionsSortedByDepth(context),
  };
}
