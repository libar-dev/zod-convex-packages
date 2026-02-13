/**
 * Extraction Types for Nested Structure Extraction
 *
 * These types support automatic extraction of deeply nested objects/unions
 * into named validators to prevent TS2589 type depth errors.
 *
 * The extraction pattern mirrors the existing composition pattern:
 * - Top-level schemas get: Fields, Object, Array, Record, OrNull variants
 * - Nested structures (when extracted) get: Fields, Object variants
 *
 * This prevents TypeScript from recursively instantiating deeply nested
 * generic types, which causes TS2589 "Type instantiation is excessively deep"
 */

import type { TableName } from './branded.js';

// ═══════════════════════════════════════════════════════════════════════════
// EXTRACTION OPTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Configuration options for nested structure extraction
 *
 * These control when and how deeply nested objects/unions are extracted
 * into separate named validators.
 */
export interface ExtractionOptions {
  /**
   * Maximum nesting depth before extraction (default: 2)
   *
   * Objects/unions at depth > maxInlineDepth become extracted validators.
   * - Depth 0: Top-level (always named, e.g., `mySchemaFields`)
   * - Depth 1: First nested level (inline by default)
   * - Depth 2: Second nested level (inline by default)
   * - Depth 3+: Extracted into named validators
   */
  readonly maxInlineDepth: number;

  /**
   * Whether to extract deeply nested unions (default: true)
   *
   * When true, complex unions (especially those containing objects)
   * are extracted following the same depth rules as objects.
   */
  readonly extractUnions: boolean;

  /**
   * Minimum field count to trigger extraction (default: 3)
   *
   * Simple 1-2 field objects stay inline even if they exceed maxInlineDepth.
   * This prevents over-extraction of trivial nested objects.
   */
  readonly minFieldsForExtraction: number;
}

/**
 * Default extraction options
 *
 * These values are chosen to balance type safety (preventing TS2589)
 * with code readability (avoiding excessive extraction).
 */
export const DEFAULT_EXTRACTION_OPTIONS: ExtractionOptions = {
  maxInlineDepth: 2,
  extractUnions: true,
  minFieldsForExtraction: 3,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// EXTRACTED VALIDATOR
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kind of extracted structure
 *
 * Determines how the extraction is serialized:
 * - 'object': Generates Fields and Object exports
 * - 'union': Generates a named union validator
 */
export type ExtractionKind = 'object' | 'union';

/**
 * Represents an extracted nested validator
 *
 * Each extraction becomes a separate named export in the generated file.
 * Extractions are output in depth order (deepest first) to ensure
 * dependencies are defined before they are referenced.
 */
export interface ExtractedValidator {
  /**
   * Unique identifier for this extraction within the schema
   * Format: `{schemaName}_{counter}`
   */
  readonly id: string;

  /**
   * Dot-separated path to this structure in the parent schema
   * e.g., "config.dateRange" or "data.items.0.metadata"
   */
  readonly path: string;

  /**
   * Type of extracted structure (object or union)
   */
  readonly kind: ExtractionKind;

  /**
   * Nesting depth where extraction occurred
   * Used for sorting (deepest extractions output first)
   */
  readonly depth: number;

  /**
   * The runtime validator object to serialize
   * This is the actual Convex validator (e.g., VObject, VUnion)
   */
  readonly validator: unknown;

  /**
   * Size metric for extraction decision:
   * - For objects: number of fields
   * - For unions: number of members
   */
  readonly size: number;

  /**
   * Generated name for the Fields export
   * e.g., "mySchemaConfigDateRangeFields"
   */
  readonly fieldsName: string;

  /**
   * Generated name for the Object export
   * e.g., "mySchemaConfigDateRangeObject"
   */
  readonly objectName: string;

  /**
   * Parent extraction ID (null if extracted from root schema)
   * Used for nested extraction chains
   */
  readonly parentId: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// EXTRACTION CONTEXT
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Context for tracking extractions during serialization
 *
 * This context flows through the serialization process, collecting
 * nested structures that need to be extracted into named validators.
 *
 * The context uses a mutable pattern for:
 * - pathStack: tracks current nesting path
 * - extractions: collects extracted validators
 * - idCounter: generates unique IDs
 */
export interface ExtractionContext {
  /**
   * Name of the schema being serialized
   * Used as prefix for extracted validator names
   */
  readonly schemaName: TableName;

  /**
   * Current path stack (mutable for push/pop during traversal)
   * e.g., ['config', 'dateRange', 'preset']
   */
  readonly pathStack: string[];

  /**
   * Map of extraction ID → ExtractedValidator
   * Collected during serialization, output in depth order
   */
  readonly extractions: Map<string, ExtractedValidator>;

  /**
   * Extraction configuration options
   */
  readonly options: ExtractionOptions;

  /**
   * Counter for generating unique extraction IDs
   */
  idCounter: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Create a new extraction context for a schema
 *
 * @param schemaName - Name of the schema being serialized
 * @param options - Optional extraction options (defaults applied)
 * @returns Fresh extraction context
 */
export function createExtractionContext(
  schemaName: TableName,
  options?: Partial<ExtractionOptions>
): ExtractionContext {
  return {
    schemaName,
    pathStack: [],
    extractions: new Map(),
    options: {
      maxInlineDepth:
        options?.maxInlineDepth ?? DEFAULT_EXTRACTION_OPTIONS.maxInlineDepth,
      extractUnions:
        options?.extractUnions ?? DEFAULT_EXTRACTION_OPTIONS.extractUnions,
      minFieldsForExtraction:
        options?.minFieldsForExtraction ??
        DEFAULT_EXTRACTION_OPTIONS.minFieldsForExtraction,
    },
    idCounter: 0,
  };
}

/**
 * Generate a unique extraction name from the schema name and path
 *
 * Converts path segments to PascalCase and concatenates them:
 * - schemaName: "bankTransaction"
 * - path: ["config", "dateRange"]
 * - result: "bankTransactionConfigDateRange"
 *
 * Numeric path segments (array indices) are prefixed with "Item":
 * - path: ["items", "0", "metadata"]
 * - result: "schemaItemsItem0Metadata"
 *
 * @param schemaName - Base schema name
 * @param path - Path segments to the nested structure
 * @returns Generated name for the extracted validator
 */
export function generateExtractionName(
  schemaName: string,
  path: readonly string[]
): string {
  if (path.length === 0) {
    return schemaName;
  }

  const pathPart = path
    .map(segment => {
      // Handle numeric segments (array indices)
      if (/^\d+$/.test(segment)) {
        return `Item${segment}`;
      }
      // Capitalize first letter of each segment
      return segment.charAt(0).toUpperCase() + segment.slice(1);
    })
    .join('');

  return `${schemaName}${pathPart}`;
}

/**
 * Check if a structure should be extracted based on context and options
 *
 * @param context - Current extraction context
 * @param kind - Type of structure ('object' or 'union')
 * @param size - Number of fields (object) or members (union)
 * @param currentDepth - Current nesting depth
 * @returns true if the structure should be extracted
 */
export function shouldExtract(
  context: ExtractionContext,
  kind: ExtractionKind,
  size: number,
  currentDepth: number
): boolean {
  const { options } = context;

  // Check depth threshold
  if (currentDepth < options.maxInlineDepth) {
    return false;
  }

  // Check union extraction flag
  if (kind === 'union' && !options.extractUnions) {
    return false;
  }

  // Check minimum size threshold (only for objects)
  if (kind === 'object' && size < options.minFieldsForExtraction) {
    return false;
  }

  return true;
}

/**
 * Get extractions sorted by depth (deepest first)
 *
 * This ordering ensures that nested extractions are defined before
 * they are referenced by their parent extractions.
 *
 * @param context - Extraction context with collected extractions
 * @returns Array of extractions sorted by depth (descending)
 */
export function getExtractionsSortedByDepth(
  context: ExtractionContext
): ExtractedValidator[] {
  return Array.from(context.extractions.values()).sort(
    (a, b) => b.depth - a.depth
  );
}
