/**
 * Configuration Management for @libar-dev/zod-convex-gen
 *
 * Schema-first approach using Zod for validation and type inference.
 * Single source of truth for configuration types and runtime validation.
 */

import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';

/**
 * Verbosity levels for output control
 *
 * Schema enforces valid values at runtime and compile-time
 */
export const VerbosityLevelSchema = z.enum([
  'silent',
  'quiet',
  'normal',
  'verbose',
]);

export type VerbosityLevel = z.infer<typeof VerbosityLevelSchema>;

/**
 * Table name transformation strategies
 *
 * Note: Function type uses manual type definition because Zod's z.function()
 * type inference is limited (infers (...args: never[]) => unknown)
 */
export const TableNameTransformSchema = z.union([
  z.literal('camelCase'),
  z.literal('kebab-case'),
  z.literal('snake_case'),
  z.literal('none'),
  z.function(), // Runtime validation (any function)
]);

// Manual type definition (more precise than z.infer for function types)
export type TableNameTransform =
  | 'camelCase'
  | 'kebab-case'
  | 'snake_case'
  | 'none'
  | ((name: string) => string);

/**
 * Output mode: single file or multiple files
 */
export const OutputModeSchema = z.enum(['multiple', 'single']);

export type OutputMode = z.infer<typeof OutputModeSchema>;

/**
 * TypeScript loader options
 */
export const LoaderTypeSchema = z.enum([
  'tsx',
  'ts-node',
  'esbuild',
  'swc',
  'node-native',
]);

export type LoaderType = z.infer<typeof LoaderTypeSchema>;

/**
 * Generator Configuration Schema
 *
 * Single source of truth for configuration validation and types.
 * Uses .strict() to prevent unknown properties (security).
 *
 * Includes JSON metadata fields for IDE support and documentation.
 */
export const GeneratorConfigSchema = z
  .object({
    /**
     * JSON Schema reference for IDE autocomplete
     * Standard JSON metadata field
     */
    $schema: z.string().optional(),

    /**
     * Human-readable comment for documentation
     * Standard JSON metadata field
     */
    _comment: z.string().optional(),

    /**
     * Input directories containing Zod schemas
     * Can be a single string or array of paths
     */
    input: z.union([z.string(), z.array(z.string())]).optional(),

    /**
     * Output directory for generated validators
     */
    output: z.string().optional(),

    /**
     * Pattern for matching schema exports
     * Default: "*TableSchema"
     */
    schemaPattern: z.string().optional(),

    /**
     * How to derive table names from schema names
     * Default: 'camelCase'
     */
    tableNameTransform: TableNameTransformSchema.optional(),

    /**
     * Whether to format output with prettier
     * Default: true
     */
    format: z.boolean().optional(),

    /**
     * Whether to run in watch mode
     * Default: false
     */
    watch: z.boolean().optional(),

    /**
     * Whether to run in dry-run mode (no file writes)
     * Default: false
     */
    dryRun: z.boolean().optional(),

    /**
     * Verbosity level for output control
     * Default: 'quiet'
     */
    verbosity: VerbosityLevelSchema.optional(),

    /**
     * @deprecated Use verbosity instead
     * Kept for backward compatibility
     */
    quiet: z.boolean().optional(),

    /**
     * Additional file extensions to process
     * Default: ['.ts']
     */
    extensions: z.array(z.string()).optional(),

    /**
     * Files or patterns to exclude
     * Default: ['*.test.ts', '*.spec.ts']
     */
    exclude: z.array(z.string()).optional(),

    /**
     * Output mode: multiple files or single file
     * Default: 'multiple'
     */
    outputMode: OutputModeSchema.optional(),

    /**
     * TypeScript loader preference
     * Default: 'tsx'
     */
    loader: LoaderTypeSchema.optional(),

    /**
     * Whether to include generation timestamps
     * Default: false
     */
    includeTimestamp: z.boolean().optional(),

    /**
     * Whether to preserve directory structure
     * Default: true
     */
    preserveDirectoryStructure: z.boolean().optional(),

    // ═══════════════════════════════════════════════════════════════════════════
    // NESTED STRUCTURE EXTRACTION OPTIONS
    // These options control automatic extraction of deeply nested objects/unions
    // into named validators to prevent TS2589 type depth errors.
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Maximum nesting depth before extraction (default: 2)
     *
     * Objects/unions at depth > maxInlineDepth become extracted validators.
     * - Depth 0: Top-level (always named, e.g., `mySchemaFields`)
     * - Depth 1: First nested level (inline by default)
     * - Depth 2: Second nested level (inline by default)
     * - Depth 3+: Extracted into named validators
     *
     * Lower values = more extraction = safer from TS2589
     * Higher values = less extraction = potentially fewer exports
     */
    maxInlineDepth: z.number().int().min(1).max(10).optional(),

    /**
     * Whether to extract deeply nested unions (default: true)
     *
     * When true, complex unions (especially those containing objects)
     * are extracted following the same depth rules as objects.
     * Set to false to only extract nested objects.
     */
    extractUnions: z.boolean().optional(),

    /**
     * Minimum field count to trigger extraction (default: 3)
     *
     * Simple 1-2 field objects stay inline even if they exceed maxInlineDepth.
     * This prevents over-extraction of trivial nested objects like:
     * `{ start: v.string(), end: v.string() }`
     */
    minFieldsForExtraction: z.number().int().min(1).optional(),
  })
  .strict(); // Prevent unknown properties for security (metadata fields explicitly defined above)

/**
 * Infer TypeScript type from schema
 * Single source of truth - type always matches schema
 */
export type GeneratorConfig = z.infer<typeof GeneratorConfigSchema>;

/**
 * Default configuration values
 *
 * Validated against schema for compile-time safety
 */
export const DEFAULT_CONFIG = {
  input: 'src/table-schemas',
  output: 'convex/generatedValidators',
  schemaPattern: '*TableSchema',
  tableNameTransform: 'camelCase' as const,
  format: true,
  dryRun: false,
  verbosity: 'quiet' as const,
  extensions: ['.ts'],
  exclude: ['*.test.ts', '*.spec.ts'],
  outputMode: 'multiple' as const,
  loader: 'tsx' as const,
  includeTimestamp: false,
  preserveDirectoryStructure: true,
  // Extraction defaults (TS2589 prevention)
  maxInlineDepth: 2,
  extractUnions: true,
  minFieldsForExtraction: 3,
} as const satisfies GeneratorConfig;

/**
 * Normalize verbosity from both verbosity and deprecated quiet options
 * Ensures backward compatibility while migrating to verbosity levels
 */
export function normalizeVerbosity(
  config: Partial<GeneratorConfig>
): VerbosityLevel {
  // Explicit verbosity takes precedence
  if (config.verbosity) {
    return config.verbosity;
  }

  // Backward compatibility: map deprecated quiet flag to verbosity
  if (config.quiet === true) {
    return 'quiet';
  }
  if (config.quiet === false) {
    return 'verbose';
  }

  // Default to quiet (new default for context optimization)
  return 'quiet';
}

/**
 * Config file names to search for (in order of priority)
 */
const CONFIG_FILE_NAMES = [
  'zod-convex-gen.json',
  '.zod-convex-gen.json',
  'zod-convex-gen.config.json',
  '.zod-convex-gen.config.json',
];

/**
 * Load configuration from file and merge with CLI options
 *
 * Uses Zod schema for validation instead of manual checks
 */
export async function loadConfig(
  cliOptions: Partial<GeneratorConfig> = {},
  configPath?: string
): Promise<GeneratorConfig> {
  let fileConfig: Partial<GeneratorConfig> = {};

  // Try to load config file
  const configFilePath = await findConfigFile(configPath);
  if (configFilePath) {
    try {
      const configContent = await fs.promises.readFile(configFilePath, 'utf-8');
      const parsedJson = JSON.parse(configContent);

      // Validate using Zod schema (replaces manual validateConfig)
      const validationResult =
        GeneratorConfigSchema.partial().safeParse(parsedJson);

      if (!validationResult.success) {
        throw new Error(
          `Invalid configuration: ${validationResult.error.message}`
        );
      }

      fileConfig = validationResult.data;

      if (!cliOptions.quiet) {
        console.log(
          `📋 Loaded config from: ${path.relative(process.cwd(), configFilePath)}`
        );
      }
    } catch (error) {
      console.warn(
        `⚠️  Failed to load config from ${configFilePath}: ${error}`
      );
    }
  }

  // Merge configurations (CLI options override file config, filtering undefined)
  const mergedConfig = {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    // Only merge defined CLI options to prevent undefined values from overwriting arrays
    ...Object.fromEntries(
      Object.entries(cliOptions).filter(([_, value]) => value !== undefined)
    ),
  };

  // Validate merged configuration
  const finalConfig = GeneratorConfigSchema.parse(mergedConfig);

  // Normalize input to array (post-validation transformation)
  if (typeof finalConfig.input === 'string') {
    return { ...finalConfig, input: [finalConfig.input] };
  }

  return finalConfig;
}

/**
 * Find configuration file in the project
 */
async function findConfigFile(explicitPath?: string): Promise<string | null> {
  // If explicit path provided, use it
  if (explicitPath) {
    if (await fileExists(explicitPath)) {
      return explicitPath;
    }
    return null;
  }

  // Search for config files in order of priority
  const cwd = process.cwd();
  for (const filename of CONFIG_FILE_NAMES) {
    const filepath = path.join(cwd, filename);
    if (await fileExists(filepath)) {
      return filepath;
    }
  }

  // Also check parent directories (up to 3 levels)
  let currentDir = cwd;
  for (let i = 0; i < 3; i++) {
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) break; // Reached root

    for (const filename of CONFIG_FILE_NAMES) {
      const filepath = path.join(parentDir, filename);
      if (await fileExists(filepath)) {
        return filepath;
      }
    }
    currentDir = parentDir;
  }

  return null;
}

/**
 * Check if a file exists
 */
async function fileExists(filepath: string): Promise<boolean> {
  try {
    await fs.promises.access(filepath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * NOTE: Manual validation removed - now using Zod schema validation
 * See GeneratorConfigSchema.parse() in loadConfig() function
 *
 * Benefits of schema-first approach:
 * - Single source of truth (schema defines both types and validation)
 * - Eliminates ~80 lines of manual validation code
 * - Better error messages from Zod
 * - Automatic type narrowing
 * - Security: .strict() prevents unknown properties
 */

/**
 * Transform table name based on configuration
 * Strips TableSchema or Schema suffix and applies naming transform
 */
export function transformTableName(
  schemaName: string,
  transform: TableNameTransform | undefined
): string {
  // Preserve semantic distinction: TableSchema vs Schema
  let baseName: string;
  let suffix = '';

  if (schemaName.endsWith('TableSchema')) {
    baseName = schemaName.replace(/TableSchema$/, '');
    // Keep 'Table' suffix for clarity and collision prevention
    suffix = 'Table';
  } else if (schemaName.endsWith('Schema')) {
    baseName = schemaName.replace(/Schema$/, '');
    // No suffix - this is the "main" schema
  } else {
    baseName = schemaName;
  }

  // Apply transformation to base name
  const transformedBase = applyTransform(baseName, transform);

  // Combine: "processingEvent" + "Table" = "processingEventTable"
  return transformedBase + suffix;
}

/**
 * Apply the configured name transformation
 */
function applyTransform(
  name: string,
  transform: TableNameTransform | undefined
): string {
  // Handle undefined (use default)
  if (transform === undefined) {
    // Default to camelCase
    return name.charAt(0).toLowerCase() + name.slice(1);
  }

  // Handle function transform
  if (typeof transform === 'function') {
    return transform(name);
  }

  // Handle string literal transforms
  switch (transform) {
    case 'camelCase':
      // Convert to camelCase (lowercase first letter)
      return name.charAt(0).toLowerCase() + name.slice(1);

    case 'kebab-case':
      // Convert to kebab-case
      return name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

    case 'snake_case':
      // Convert to snake_case
      return name.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();

    case 'none':
      // Keep original name
      return name;

    default:
      // Exhaustive check - should never reach here with strict types
      // If we do reach here, it means a new transform type was added
      // Type assertion needed due to function type in union
      return name.charAt(0).toLowerCase() + name.slice(1); // Default to camelCase
  }
}

/**
 * Check if an export name matches the schema pattern
 */
export function matchesSchemaPattern(
  exportName: string,
  pattern: string = '*TableSchema'
): boolean {
  // Convert simple glob patterns to regex
  if (pattern.includes('*')) {
    const regexPattern = pattern.replace(/\*/g, '.*').replace(/\?/g, '.');
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(exportName);
  }

  // Try as regex if it looks like one
  if (pattern.startsWith('/') && pattern.endsWith('/')) {
    try {
      const regex = new RegExp(pattern.slice(1, -1));
      return regex.test(exportName);
    } catch {
      // Invalid regex, fall back to exact match
    }
  }

  // Exact match
  return exportName === pattern;
}

/**
 * Generate a sample configuration file
 */
export async function generateSampleConfig(
  outputPath: string = './zod-convex-gen.json'
): Promise<void> {
  const sampleConfig = {
    $schema: 'https://json.schemastore.org/zod-convex-gen.json',
    input: 'src/table-schemas',
    output: 'convex/generatedValidators',
    schemaPattern: '*TableSchema',
    tableNameTransform: 'camelCase',
    format: true,
    exclude: ['*.test.ts', '*.spec.ts'],
    outputMode: 'multiple',
    _comment: 'See package README for configuration options',
  };

  const configContent = JSON.stringify(sampleConfig, null, 2);
  await fs.promises.writeFile(outputPath, configContent);
  console.log(`✅ Generated sample config at: ${outputPath}`);
}
