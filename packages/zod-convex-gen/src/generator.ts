/**
 * Two-Stage Validator Generator
 *
 * This is the core generator that implements the two-stage conversion approach:
 * 1. Runtime conversion: Use @libar-dev/zod-convex-core to convert Zod schemas to runtime validators
 * 2. Code generation: Serialize runtime validators to TypeScript code
 *
 * This approach ensures 100% parity with runtime behavior and handles all complex types.
 */

import { createHash } from 'crypto';
import * as fs from 'fs';
import { createRequire } from 'module';
import * as path from 'path';
import { zodToConvex } from '@libar-dev/zod-convex-core';
import { z } from 'zod';
import type {
  GeneratorConfig,
  VerbosityLevel,
  TableNameTransform,
} from './config.js';
import {
  transformTableName,
  matchesSchemaPattern,
  normalizeVerbosity,
} from './config.js';
import type { LoaderManager } from './loaders.js';
import { createLoaderManager } from './loaders.js';
import {
  serializeValidatorMap,
  serializeValidatorMapWithExtraction,
  serializeExtractedFields,
} from './serializer.js';
import type {
  TableName,
  DomainName,
  AbsolutePath,
  RelativePath,
} from './types/branded.js';
import {
  asTableName,
  asDomainName,
  asAbsolutePath,
  asRelativePath,
} from './types/branded.js';

export interface GeneratorOptions extends GeneratorConfig {
  /**
   * Callback for progress reporting
   */
  onProgress?: (message: string) => void;

  /**
   * Callback for warnings
   */
  onWarning?: (message: string) => void;
}

/**
 * Table schema with branded type for table name
 * Provides compile-time guarantee of proper table naming
 */
export interface TableSchema {
  name: TableName; // Branded type for type safety
  fields: Record<string, any>; // Runtime validators (dynamic)
  enums: Record<string, any>; // Runtime validators (dynamic)
}

/**
 * Domain schemas with branded types for type safety
 * Ensures domain names and paths are properly typed
 */
export interface DomainSchemas {
  domain: DomainName; // Branded type prevents mixing with table names
  sourcePath: AbsolutePath; // Ensures absolute path for module loading
  tables: TableSchema[];
}

/**
 * Result of processing a single domain file
 */
export interface ProcessResult {
  processed: boolean;
  changed: boolean;
  warnings: string[];
  schemaCount: number;
  domainName: DomainName; // Branded type for domain identification
}

/**
 * Generation statistics
 */
interface GenerationStats {
  processed: number;
  changed: number;
  unchanged: number;
  warnings: number;
}

/**
 * Manifest file entry for tracking source→output mapping
 * Used for stale file detection and auto-cleanup
 */
interface ManifestFileEntry {
  sourceFile: string; // Relative path to source schema
  outputFile: string; // Relative path in output directory
  schemas: string[]; // Schema names generated from this file
}

/**
 * Generation manifest for tracking generated files
 * Enables detection and cleanup of stale validators when source schemas are deleted
 */
export interface GenerationManifest {
  version: '1.0';
  config: {
    input: string[];
    output: string;
    preserveDirectoryStructure: boolean;
  };
  files: ManifestFileEntry[];
}

const MANIFEST_FILENAME = '.manifest.json';
const MANIFEST_VERSION = '1.0' as const;

/**
 * Internal options with all defaults applied
 * All properties are required (defaults applied in constructor)
 */
interface InternalOptions {
  input: string[];
  output: string; // Always defined (default: 'convex/generatedValidators')
  format: boolean;
  dryRun: boolean;
  watch: boolean;
  schemaPattern: string;
  tableNameTransform: TableNameTransform; // Use manual type (not Zod-inferred)
  extensions: string[];
  exclude: string[];
  outputMode: 'multiple' | 'single';
  loader: 'tsx' | 'ts-node' | 'esbuild' | 'swc' | 'node-native';
  includeTimestamp: boolean;
  preserveDirectoryStructure: boolean;
  verbosity: VerbosityLevel;
  onProgress: (message: string) => void;
  onWarning: (message: string) => void;
  quiet: boolean;
  // Extraction options (TS2589 prevention)
  maxInlineDepth: number;
  extractUnions: boolean;
  minFieldsForExtraction: number;
}

/**
 * Main generator class that coordinates the two-stage conversion process
 *
 * The generator implements a two-stage approach:
 * 1. **Runtime Conversion**: Uses @libar-dev/zod-convex-core to convert Zod schemas
 *    to runtime Convex validators (ensuring 100% parity with runtime behavior)
 * 2. **Code Generation**: Serializes runtime validators to TypeScript code strings
 *
 * @example Basic Usage
 * ```typescript
 * const generator = new ValidatorGenerator({
 *   input: 'src/table-schemas',
 *   output: 'convex/generatedValidators',
 * });
 * await generator.generate();
 * generator.cleanup();
 * ```
 *
 * @example With TS2589 Prevention
 * ```typescript
 * const generator = new ValidatorGenerator({
 *   input: 'src/schemas',
 *   output: 'convex/validators',
 *   maxInlineDepth: 2,      // Extract structures at depth > 2
 *   extractUnions: true,     // Extract complex unions
 *   minFieldsForExtraction: 3, // Only extract objects with 3+ fields
 * });
 * ```
 *
 * @example Watch Mode (Development)
 * ```typescript
 * const generator = new ValidatorGenerator({
 *   input: 'src/table-schemas',
 *   output: 'convex/generatedValidators',
 *   watch: true,
 * });
 * await generator.generate(); // Will watch for changes
 * ```
 *
 * @see {@link generateValidators} - Convenience function for simple usage
 */
export class ValidatorGenerator {
  private options: InternalOptions;
  private loaderManager: LoaderManager;
  private exportedValidators = new Map<
    string,
    { file: string; schema: string; line: number }
  >();
  /** Tracks generated files during this run for manifest creation */
  private generatedFiles: ManifestFileEntry[] = [];

  /**
   * Create a new ValidatorGenerator instance
   *
   * @param options - Generator configuration options
   * @param options.input - Input directory or directories (default: 'src/table-schemas')
   * @param options.output - Output directory (default: 'convex/generatedValidators')
   * @param options.schemaPattern - Pattern for matching schema exports (default: '*TableSchema')
   * @param options.tableNameTransform - How to transform schema names (default: 'camelCase')
   * @param options.format - Whether to format output with Prettier (default: true)
   * @param options.watch - Enable watch mode (default: false)
   * @param options.maxInlineDepth - Max depth before extraction (default: 2)
   * @param options.extractUnions - Whether to extract deeply nested unions (default: true)
   * @param options.verbosity - Output verbosity level (default: 'quiet')
   */
  constructor(options: GeneratorOptions = {}) {
    // Normalize input to array
    const input = Array.isArray(options.input)
      ? options.input
      : typeof options.input === 'string'
        ? [options.input]
        : ['src/table-schemas'];

    // Determine verbosity level (handles backward compat with quiet flag)
    const verbosity = normalizeVerbosity(options);

    // Set all defaults to create InternalOptions
    this.options = {
      input,
      output: options.output || 'convex/generatedValidators',
      format: options.format ?? true,
      dryRun: options.dryRun ?? false,
      watch: options.watch ?? false,
      schemaPattern: options.schemaPattern || '*TableSchema',
      tableNameTransform: (options.tableNameTransform ||
        'camelCase') as TableNameTransform,
      extensions: options.extensions || ['.ts'],
      exclude: options.exclude || ['*.test.ts', '*.spec.ts'],
      outputMode: options.outputMode || 'multiple',
      loader: options.loader || 'tsx',
      includeTimestamp: options.includeTimestamp ?? false,
      preserveDirectoryStructure: options.preserveDirectoryStructure ?? true,
      verbosity,
      // Verbosity-aware progress callback
      onProgress:
        options.onProgress ||
        (msg => {
          if (verbosity === 'silent') return; // Suppress all progress
          if (verbosity === 'quiet') {
            // Only show key summaries in quiet mode (NOT per-file progress)
            if (
              msg.startsWith('🔧 Starting') ||
              msg.startsWith('📁 Found') ||
              msg.startsWith('✨ Generated') ||
              msg.startsWith('⏱️')
            ) {
              console.log(msg);
            }
            // Suppress: "📋 Processing:", "  ✅ Generated:", "  ⏭️  Unchanged:"
          } else {
            // verbose/normal show all progress
            console.log(msg);
          }
        }),
      // Warning callback - note: smart filtering happens in processDomain
      onWarning:
        options.onWarning ||
        (msg => {
          // Always show warnings when called (filtering happens before this)
          console.warn(`⚠️  ${msg}`);
        }),
      // Deprecated quiet flag for backward compat
      quiet: options.quiet ?? false,
      // Extraction options (TS2589 prevention) - use config values or defaults
      maxInlineDepth: options.maxInlineDepth ?? 2,
      extractUnions: options.extractUnions ?? true,
      minFieldsForExtraction: options.minFieldsForExtraction ?? 3,
    };

    // Initialize loader manager
    this.loaderManager = createLoaderManager(this.options.loader);
  }

  /**
   * Generate validators for all discovered schema files
   *
   * This is the main entry point for the generation process. It:
   * 1. Discovers all schema files in input directories
   * 2. Loads and converts each schema using the two-stage approach
   * 3. Serializes validators to TypeScript code
   * 4. Writes output files (with change detection to skip unchanged)
   * 5. Cleans up stale files from previous generations
   *
   * @example
   * ```typescript
   * const generator = new ValidatorGenerator({
   *   input: 'src/table-schemas',
   *   output: 'convex/generatedValidators',
   * });
   *
   * await generator.generate();
   *
   * // Output:
   * // 🔧 Starting build-time validator generation...
   * // 📁 Found 5 schema files across 1 input directories
   * // 📋 Processing: src/table-schemas/users.ts
   * //   ✅ Generated: convex/generatedValidators/users.ts (1 schemas)
   * // ✨ Generated 5 changed, 0 unchanged (5 total)
   *
   * generator.cleanup(); // Clean up resources
   * ```
   *
   * @throws Error if schema conversion fails critically
   */
  async generate(): Promise<void> {
    const progress = this.options.onProgress;
    progress('🔧 Starting build-time validator generation...');

    // Show available loaders in debug mode
    if (process.env.DEBUG || process.env.VERBOSE) {
      const availableLoaders = await this.loaderManager.getAvailableLoaders();
      progress(`🔌 Available loaders: ${availableLoaders.join(', ')}`);
    }

    // Ensure output directory exists
    if (!this.options.dryRun && this.options.output) {
      await fs.promises.mkdir(this.options.output, { recursive: true });
    }

    // Read existing manifest for stale file detection
    const oldManifest = await this.readManifest();

    // Reset tracking for this generation run
    this.generatedFiles = [];
    this.exportedValidators.clear();

    // Discover all domain files
    const domains = await this.discoverDomains();
    progress(
      `📁 Found ${domains.length} schema files across ${this.options.input.length} input directories`
    );

    if (domains.length === 0) {
      this.options.onWarning(
        'No schema files found. Check your input directories and schema pattern.'
      );
      return;
    }

    // Initialize statistics
    const stats: GenerationStats = {
      processed: 0,
      changed: 0,
      unchanged: 0,
      warnings: 0,
    };

    // Process each domain
    if (this.options.outputMode === 'single') {
      // Single file mode: collect all schemas and generate one file
      await this.generateSingleFile(domains);
    } else {
      // Multiple file mode: one file per domain with change tracking
      for (const domainPath of domains) {
        const result = await this.processDomain(domainPath);
        if (result.processed) {
          stats.processed++;
          if (result.changed) {
            stats.changed++;
          } else {
            stats.unchanged++;
          }
          stats.warnings += result.warnings.length;
        }
      }
    }

    // Build new manifest and cleanup stale files (only in multiple file mode)
    if (this.options.outputMode !== 'single') {
      const newManifest = this.buildManifest();

      // Auto-cleanup stale validators from previous generation
      const staleFiles = await this.cleanupStaleFiles(oldManifest, newManifest);
      if (staleFiles.length > 0) {
        stats.warnings += staleFiles.length; // Count as warnings for summary
      }

      // Write manifest for future stale detection
      await this.writeManifest(newManifest);
    }

    // Show final summary (always visible, even in quiet mode)
    if (this.options.outputMode !== 'single') {
      const staleInfo =
        this.generatedFiles.length < (oldManifest?.files.length ?? 0)
          ? `, cleaned ${(oldManifest?.files.length ?? 0) - this.generatedFiles.length} stale`
          : '';
      progress(
        `✨ Generated ${stats.changed} changed, ${stats.unchanged} unchanged ` +
          `(${stats.processed} total${staleInfo})`
      );
    } else {
      progress('✨ Validator generation complete!');
    }
  }

  /**
   * Discover all domain schema files from multiple input directories
   */
  private async discoverDomains(): Promise<string[]> {
    const allFiles: string[] = [];
    const inputDirs = this.options.input;

    for (const inputDir of inputDirs) {
      try {
        const exists = await this.directoryExists(inputDir);
        if (!exists) {
          this.options.onWarning(`Input directory not found: ${inputDir}`);
          continue;
        }

        const files = await this.discoverFilesInDirectory(inputDir);
        allFiles.push(...files);
      } catch (error) {
        this.options.onWarning(
          `Could not read input directory ${inputDir}: ${error}`
        );
      }
    }

    return allFiles;
  }

  /**
   * Discover files in a single directory
   */
  private async discoverFilesInDirectory(dir: string): Promise<string[]> {
    const files = await fs.promises.readdir(dir, { withFileTypes: true });
    const results: string[] = [];

    for (const file of files) {
      const fullPath = path.join(dir, file.name);

      if (file.isDirectory()) {
        // Recursively search subdirectories
        const subFiles = await this.discoverFilesInDirectory(fullPath);
        results.push(...subFiles);
      } else if (file.isFile()) {
        // Check if file should be included
        if (this.shouldIncludeFile(file.name, fullPath)) {
          results.push(fullPath);
        }
      }
    }

    return results;
  }

  /**
   * Check if a file should be included based on extensions and exclusion patterns
   */
  private shouldIncludeFile(filename: string, filepath: string): boolean {
    // Check extensions
    const hasValidExtension = this.options.extensions.some(ext =>
      filename.endsWith(ext)
    );
    if (!hasValidExtension) return false;

    // Check exclusion patterns
    const excludePatterns = this.options.exclude || [];
    for (const pattern of excludePatterns) {
      if (
        this.matchesPattern(filename, pattern) ||
        this.matchesPattern(filepath, pattern)
      ) {
        return false;
      }
    }

    return true;
  }

  /**
   * Simple pattern matching for exclusion patterns
   * Converts glob patterns to regex with proper escaping and anchoring
   */
  private matchesPattern(str: string, pattern: string): boolean {
    // Escape all regex special characters except glob wildcards (* and ?)
    const escaped = pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape regex specials
      .replace(/\*/g, '.*') // Convert * to .*
      .replace(/\?/g, '.'); // Convert ? to .

    // Anchor pattern to prevent mid-string matches
    return new RegExp(`^${escaped}$`).test(str);
  }

  /**
   * Check if a directory exists
   */
  private async directoryExists(dir: string): Promise<boolean> {
    try {
      const stat = await fs.promises.stat(dir);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }

  /**
   * Generate a single output file with all schemas
   */
  private async generateSingleFile(domainPaths: string[]): Promise<void> {
    const allSchemas: TableSchema[] = [];

    for (const domainPath of domainPaths) {
      try {
        const schemas = await this.loadSchemas(domainPath);
        allSchemas.push(...schemas);
      } catch (error) {
        this.options.onWarning(`Failed to load ${domainPath}: ${error}`);
      }
    }

    if (allSchemas.length === 0) {
      this.options.onWarning('No schemas found to generate');
      return;
    }

    // Generate combined output
    const output = await this.generateCombinedOutput(allSchemas);

    // Write the single output file
    if (!this.options.dryRun) {
      const outputPath = path.join(this.options.output, 'validators.ts');
      await fs.promises.writeFile(outputPath, output);
      this.options.onProgress(
        `  ✅ Generated: ${outputPath} with ${allSchemas.length} schemas`
      );
    }
  }

  /**
   * Process a single domain file with change detection
   */
  private async processDomain(domainPath: string): Promise<ProcessResult> {
    const domainName = asDomainName(path.basename(domainPath, '.ts'));
    const warnings: string[] = [];
    const relativePath = asRelativePath(
      path.relative(process.cwd(), domainPath)
    );

    this.options.onProgress(`📋 Processing: ${relativePath}`);

    // Compute output path with optional directory structure preservation
    const outputRelativePath = this.computeOutputPath(domainPath, domainName);

    try {
      // Dynamically import the schema file with warning capture
      const { schemas, capturedWarnings } =
        await this.loadSchemasWithWarnings(domainPath);

      warnings.push(...capturedWarnings);

      if (schemas.length === 0) {
        // VERBOSITY-AWARE WARNING FILTERING (early return path):
        // In quiet mode: Suppress warnings for files with no valid schemas
        // These are typically enum/union files matching *Schema pattern but not table schemas
        // In other modes: Show all warnings for diagnostic purposes
        // Note: We can't check 'changed' status here since no output is generated
        const shouldShowWarnings = this.options.verbosity !== 'quiet';

        if (shouldShowWarnings) {
          for (const warning of warnings) {
            this.options.onWarning(warning);
          }
        }

        return {
          processed: false,
          changed: false,
          warnings, // Include warnings for stats tracking
          schemaCount: 0,
          domainName,
        };
      }

      // Generate the output code
      const newContent = await this.generateDomainOutput(
        domainName,
        domainPath,
        schemas
      );

      // Compute hash of new content
      const newHash = createHash('sha256').update(newContent).digest('hex');

      // Check if output file exists and compute its hash
      const outputPath = path.join(this.options.output, outputRelativePath);
      let existingHash: string | null = null;
      let fileExists = false;

      try {
        const existingContent = await fs.promises.readFile(outputPath, 'utf-8');
        existingHash = createHash('sha256')
          .update(existingContent)
          .digest('hex');
        fileExists = true;
      } catch {
        // File doesn't exist - this is a new file (treat as changed)
        fileExists = false;
      }

      // Determine if content changed
      const changed = !fileExists || newHash !== existingHash;

      // VERBOSITY-AWARE WARNING FILTERING:
      // In quiet mode: Only show warnings for changed files (reduces noise from unchanged files)
      // In other modes: Show all warnings (full diagnostic output)
      // This balances error visibility with context efficiency in AI coding sessions
      const shouldShowWarnings = this.options.verbosity !== 'quiet' || changed;

      if (shouldShowWarnings) {
        for (const warning of warnings) {
          this.options.onWarning(warning);
        }
      }

      // Write file only if changed
      if (changed && !this.options.dryRun) {
        // Ensure directory exists for nested paths
        const outputDir = path.dirname(outputPath);
        await fs.promises.mkdir(outputDir, { recursive: true });
        await fs.promises.writeFile(outputPath, newContent);
      }

      // Progress message (shown in verbose/normal mode)
      if (changed) {
        this.options.onProgress(
          `  ✅ Generated: ${outputPath} (${schemas.length} schemas)`
        );
      } else {
        this.options.onProgress(`  ⏭️  Unchanged: ${outputPath}`);
      }

      // Track generated file for manifest (enables stale file detection)
      this.generatedFiles.push({
        sourceFile: path.relative(process.cwd(), domainPath),
        outputFile: outputRelativePath,
        schemas: schemas.map(s => s.name),
      });

      return {
        processed: true,
        changed,
        warnings,
        schemaCount: schemas.length,
        domainName,
      };
    } catch (error) {
      const errorMsg = `Failed to process ${domainPath}: ${error}`;
      this.options.onWarning(errorMsg);
      return {
        processed: false,
        changed: false,
        warnings: [errorMsg],
        schemaCount: 0,
        domainName,
      };
    }
  }

  /**
   * Compute output path for a source file
   * Preserves directory structure when enabled, otherwise uses flat structure
   *
   * @param sourcePath - Source file path (can be absolute or relative)
   * @param basename - Domain name extracted from filename
   */
  private computeOutputPath(sourcePath: string, basename: DomainName): string {
    if (!this.options.preserveDirectoryStructure) {
      // Flat output (backward compatible): use basename only
      return `${basename}.ts`;
    }

    // Find which input directory this source file belongs to
    const absoluteSourcePath = asAbsolutePath(path.resolve(sourcePath));

    for (const inputDir of this.options.input) {
      const absoluteInputDir = path.resolve(inputDir);

      // Check if source is within this input directory
      if (absoluteSourcePath.startsWith(absoluteInputDir + path.sep)) {
        // Compute relative path from input directory to source file
        const relativeFromInput = asRelativePath(
          path.relative(absoluteInputDir, absoluteSourcePath)
        );

        // Transform to Convex-compatible path (kebab-case → camelCase)
        return this.toConvexCompatiblePath(relativeFromInput);
      }
    }

    // Fallback: file not in any input directory (shouldn't happen, but be safe)
    return `${basename}.ts`;
  }

  /**
   * Convert kebab-case path to camelCase for Convex compatibility
   * Convex module paths only allow: alphanumeric characters, underscores, periods
   * This transforms directory names like "function-args" to "functionArgs"
   * while preserving file names unchanged
   *
   * @param relativePath - Relative path from input directory to source file
   */
  private toConvexCompatiblePath(relativePath: RelativePath): string {
    const segments = relativePath.split(path.sep);

    const transformed = segments.map((segment, index) => {
      // Last segment is the filename - keep as-is
      if (index === segments.length - 1) {
        return segment;
      }

      // Transform directory name: kebab-case → camelCase
      // Example: "function-args" → "functionArgs"
      // Example: "ai-chat" → "aiChat"
      return segment.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    });

    return transformed.join(path.sep);
  }

  /**
   * Load schemas with warning capture for smart filtering
   */
  private async loadSchemasWithWarnings(domainPath: string): Promise<{
    schemas: TableSchema[];
    capturedWarnings: string[];
  }> {
    const capturedWarnings: string[] = [];

    // Temporarily replace warning handler to capture warnings
    const originalWarning = this.options.onWarning;
    this.options.onWarning = (msg: string) => {
      capturedWarnings.push(msg);
    };

    try {
      const schemas = await this.loadSchemas(domainPath);
      return { schemas, capturedWarnings };
    } finally {
      // Restore original warning handler
      this.options.onWarning = originalWarning;
    }
  }

  /**
   * Load and convert schemas from a domain file using dynamic import
   */
  private async loadSchemas(domainPath: string): Promise<TableSchema[]> {
    const schemas: TableSchema[] = [];
    const nameTracker = new Map<string, string>(); // generated name -> source schema name

    // Convert to absolute path for dynamic import
    const absolutePath = asAbsolutePath(path.resolve(domainPath));

    // Use loader manager for robust loading
    const result = await this.loaderManager.loadModule(absolutePath);

    if (!result.success) {
      this.options.onWarning(
        `Failed to load ${path.relative(process.cwd(), domainPath)}:\n${result.error}`
      );
      return schemas;
    }

    const module = result.module;

    // Look for exported schemas matching the pattern
    for (const [exportName, exportValue] of Object.entries(module)) {
      // Check if export name matches the configured pattern
      if (!matchesSchemaPattern(exportName, this.options.schemaPattern)) {
        continue;
      }

      // Check if it's a Zod schema (has _zod.def)
      if (
        exportValue &&
        typeof exportValue === 'object' &&
        '_zod' in exportValue
      ) {
        // Transform export name to table name (e.g., "UsersTableSchema" → "users")
        const tableNameStr = transformTableName(
          exportName,
          this.options.tableNameTransform
        );
        const tableName = asTableName(tableNameStr); // Brand the type

        // COLLISION DETECTION: Check if this name was already used
        const existingSource = nameTracker.get(tableName);
        if (existingSource) {
          this.options.onWarning(
            `⚠️  Naming collision in ${path.basename(domainPath)}:\n` +
              `   Both "${existingSource}" and "${exportName}" generate "${tableName}"\n` +
              `   First schema will be used, second will be skipped.\n` +
              `   This is likely a bug - please report this case.`
          );
          continue; // Skip duplicate to prevent overwrite
        }

        nameTracker.set(tableName, exportName);

        const tableSchema = await this.convertSchema(exportValue as any);

        // Skip if conversion failed (null indicates validation error or unsupported schema)
        if (tableSchema) {
          schemas.push({
            name: tableName,
            ...tableSchema,
          });
        }
        // If tableSchema is null, a warning was already logged by convertSchema()
      }
    }

    return schemas;
  }

  /**
   * Convert a Zod schema to separated fields and enums using the two-stage approach
   */
  private async convertSchema(
    zodSchema: any
  ): Promise<Omit<TableSchema, 'name'> | null> {
    const fields: Record<string, any> = {};
    const enums: Record<string, any> = {};

    try {
      // VALIDATION: Ensure this is a Zod object schema
      // Table schemas MUST be z.object() - primitives, arrays, unions not supported
      if (!zodSchema || typeof zodSchema !== 'object') {
        this.options.onWarning(
          `Schema is not a valid Zod schema. Expected z.object(), got ${typeof zodSchema}`
        );
        return null;
      }

      // Check if it has a shape property (indicates z.object())
      if (!zodSchema.shape || typeof zodSchema.shape !== 'object') {
        // Extract schema type from Zod's internal structure
        const typeName =
          zodSchema._zod?.def?.typeName ||
          zodSchema.constructor?.name ||
          typeof zodSchema;

        this.options.onWarning(
          `Schema must be z.object(). Got ${typeName}.\n` +
            `   Table schemas must be objects. Use z.object({ ... }) instead of primitives, arrays, or unions.\n` +
            `   If you need to store arrays or unions, define them as fields within an object.`
        );
        return null;
      }

      // Get the shape of the Zod object
      const shape = zodSchema.shape;

      for (const [fieldName, fieldSchema] of Object.entries(shape)) {
        if (!fieldSchema || typeof fieldSchema !== 'object') continue;

        // Check if this is an enum field
        if (this.isEnumField(fieldSchema as any)) {
          // Stage 1: Convert Zod enum to runtime Convex validator
          const runtimeValidator = zodToConvex(fieldSchema as any);
          enums[fieldName] = runtimeValidator;
        } else {
          // Stage 1: Convert Zod field to runtime Convex validator
          const runtimeValidator = zodToConvex(fieldSchema as any);
          fields[fieldName] = runtimeValidator;
        }
      }
    } catch (error) {
      this.options.onWarning(`Failed to convert schema: ${error}`);
      return null;
    }

    return { fields, enums };
  }

  /**
   * Check if a field is an enum (z.enum or z.union of literals)
   */
  private isEnumField(schema: any): boolean {
    // Unwrap optionals/nullables/defaults/branded types
    let currentSchema = schema;
    let depth = 0;
    const MAX_DEPTH = 10; // Prevent infinite loops

    while (currentSchema && depth < MAX_DEPTH) {
      depth++;

      // Check current level before unwrapping
      if (currentSchema instanceof z.ZodEnum) {
        return true;
      }

      // Check if it's a union of literals (enum-like)
      if (currentSchema instanceof z.ZodUnion) {
        const options = (currentSchema as any)._zod?.def?.options;
        if (Array.isArray(options)) {
          // Check if all options are literals
          return options.every((opt: any) => opt instanceof z.ZodLiteral);
        }
      }

      // Try to unwrap to the next level using safe checks
      // Check by looking at the constructor name or typeName from Zod internals
      const typeName =
        currentSchema._zod?.def?.typeName || currentSchema.constructor?.name;

      if (
        currentSchema instanceof z.ZodOptional ||
        currentSchema instanceof z.ZodNullable ||
        typeName === 'ZodOptional' ||
        typeName === 'ZodNullable' ||
        typeName === 'ZodDefault' ||
        typeName === 'ZodBranded'
      ) {
        // Try to unwrap
        if (typeof currentSchema.unwrap === 'function') {
          currentSchema = currentSchema.unwrap();
        } else {
          // Can't unwrap, stop here
          break;
        }
      } else {
        // Can't unwrap further, not an enum
        break;
      }
    }

    return false;
  }

  /**
   * Generate combined output for single file mode
   */
  private async generateCombinedOutput(
    schemas: TableSchema[]
  ): Promise<string> {
    const lines: string[] = [];

    // Add header
    lines.push('/**');
    lines.push(' * GENERATED FILE - DO NOT EDIT');
    lines.push(' * ');
    lines.push(' * Generated by: @libar-dev/zod-convex-gen');
    if (this.options.includeTimestamp) {
      lines.push(` * Generated at: ${new Date().toISOString()}`);
    }
    lines.push(' * ');
    lines.push(
      ' * This file contains all Convex validators generated from Zod schemas'
    );
    lines.push(' * in a single file to reduce imports.');
    lines.push(' * ');
    lines.push(' * To regenerate: npx zod-convex-gen');
    lines.push(' * ');
    lines.push(' * TS2589 Prevention Tips:');
    lines.push(
      ' * - Use pre-composed validators directly (e.g., mySchemaArray) in returns:'
    );
    lines.push(
      ' * - Do NOT use v.array(mySchemaObject) - this causes TS2589'
    );
    lines.push(
      ' * - Never add Promise<Type> to handler signatures with returns validators'
    );
    lines.push(' */');
    lines.push('');
    lines.push("import { v } from 'convex/values';");
    lines.push('');

    // Process all schemas
    for (const schema of schemas) {
      // Collision detection: Check all 5 generated exports
      const exportNames = [
        `${schema.name}Fields`,
        `${schema.name}Object`,
        `${schema.name}Array`,
        `${schema.name}Record`,
        `${schema.name}OrNull`,
      ];

      for (const exportName of exportNames) {
        const existing = this.exportedValidators.get(exportName);
        if (existing) {
          throw new Error(
            `\n${'='.repeat(80)}\n` +
              `❌ DUPLICATE VALIDATOR DETECTED (Single File Mode)\n` +
              `${'='.repeat(80)}\n` +
              `Validator name: "${exportName}"\n\n` +
              `First schema: "${existing.schema}"\n` +
              `Second schema: "${schema.name}"\n\n` +
              `🔧 Fix: Rename one of the source schemas to be unique.\n` +
              `Both schemas generate the same validator names.\n` +
              `${'='.repeat(80)}\n`
          );
        }

        this.exportedValidators.set(exportName, {
          file: '(combined)',
          schema: schema.name,
          line: 0,
        });
      }

      // Generate fields export (ALWAYS export, even if empty)
      // Empty v.object({}) is valid for functions with no arguments (e.g., cron jobs)
      lines.push(
        `export const ${schema.name}Fields = ${serializeValidatorMap(schema.fields, { asConst: false })};`
      );
      lines.push('');

      // Generate composed validators for type safety (prevents TS2589 depth errors)
      lines.push(
        `export const ${schema.name}Object = v.object(${schema.name}Fields);`
      );
      lines.push(
        `export const ${schema.name}Array = v.array(${schema.name}Object);`
      );
      lines.push(
        `export const ${schema.name}Record = v.record(v.string(), ${schema.name}Object);`
      );
      lines.push(
        `export const ${schema.name}OrNull = v.union(${schema.name}Object, v.null());`
      );
      lines.push('');

      // Generate enums export if present
      if (Object.keys(schema.enums).length > 0) {
        lines.push(
          `export const ${schema.name}Enums = ${serializeValidatorMap(schema.enums, { asConst: false })};`
        );
        lines.push('');
      }
    }

    const output = lines.join('\n');

    // Format with prettier if enabled
    if (this.options.format) {
      return await this.formatCode(output);
    }

    return output;
  }

  /**
   * Generate the TypeScript output for a domain
   *
   * @param domainName - Branded domain name for type safety
   * @param sourcePath - Source file path (used for header comment)
   * @param schemas - Table schemas to generate validators for
   */
  private async generateDomainOutput(
    domainName: DomainName,
    sourcePath: string,
    schemas: TableSchema[]
  ): Promise<string> {
    const lines: string[] = [];

    // Add header
    lines.push('/**');
    lines.push(' * GENERATED FILE - DO NOT EDIT');
    lines.push(' * ');
    lines.push(
      ` * Generated from: ${path.relative(process.cwd(), sourcePath)}`
    );
    lines.push(' * Generated by: @libar-dev/zod-convex-gen');
    if (this.options.includeTimestamp) {
      lines.push(` * Generated at: ${new Date().toISOString()}`);
    }
    lines.push(' * ');
    lines.push(
      ' * This file contains Convex validators generated from Zod schemas'
    );
    lines.push(
      ' * to eliminate Zod from the runtime bundle (solving 64MB memory limit).'
    );
    lines.push(' * ');
    lines.push(' * To regenerate: npx zod-convex-gen');
    lines.push(' * ');
    lines.push(' * TS2589 Prevention Tips:');
    lines.push(
      ' * - Use pre-composed validators directly (e.g., mySchemaArray) in returns:'
    );
    lines.push(
      ' * - Do NOT use v.array(mySchemaObject) - this causes TS2589'
    );
    lines.push(
      ' * - Never add Promise<Type> to handler signatures with returns validators'
    );
    lines.push(' */');
    lines.push('');
    lines.push("import { v } from 'convex/values';");
    lines.push('');

    // Process each table
    for (const schema of schemas) {
      // Collision detection: Check all 5 generated exports
      const exportNames = [
        `${schema.name}Fields`,
        `${schema.name}Object`,
        `${schema.name}Array`,
        `${schema.name}Record`,
        `${schema.name}OrNull`,
      ];

      for (const exportName of exportNames) {
        const existing = this.exportedValidators.get(exportName);
        if (existing) {
          // Extract module name from file path for suggestion
          const currentModule = this.getModuleName(sourcePath);
          const existingModule = this.getModuleName(existing.file);

          throw new Error(
            `\n${'='.repeat(80)}\n` +
              `❌ DUPLICATE VALIDATOR DETECTED\n` +
              `${'='.repeat(80)}\n` +
              `Validator name: "${exportName}"\n\n` +
              `First occurrence:\n` +
              `  File: ${existing.file}\n` +
              `  Schema: ${existing.schema}\n` +
              `  Line: ${existing.line || '?'}\n\n` +
              `Second occurrence:\n` +
              `  File: ${sourcePath}\n` +
              `  Schema: ${schema.name}\n` +
              `  Line: ??\n\n` +
              `🔧 Fix: Rename one of the source schemas to be unique.\n` +
              `Suggestions:\n` +
              `  - "${schema.name}Schema" → "${currentModule}${schema.name}Schema"\n` +
              `  - "${existing.schema}Schema" → "${existingModule}${existing.schema}Schema"\n` +
              `${'='.repeat(80)}\n`
          );
        }

        this.exportedValidators.set(exportName, {
          file: sourcePath,
          schema: schema.name,
          line: 0,
        });
      }

      // ═══════════════════════════════════════════════════════════════════════════
      // SERIALIZE FIELDS WITH EXTRACTION (TS2589 Prevention)
      // ═══════════════════════════════════════════════════════════════════════════
      // Use extraction-aware serialization when enabled (default: enabled)
      const { code: fieldsCode, extractions } =
        serializeValidatorMapWithExtraction(schema.fields, schema.name, {
          maxInlineDepth: this.options.maxInlineDepth,
          extractUnions: this.options.extractUnions,
          minFieldsForExtraction: this.options.minFieldsForExtraction,
        });

      // Output extracted validators FIRST (deepest first, so dependencies exist)
      // Each extraction gets: Fields/Members export + Object/Union export
      for (const extraction of extractions) {
        // Track extraction exports for collision detection
        const extractionExports = [
          extraction.fieldsName,
          extraction.objectName,
        ];

        // Check ALL exports for collision BEFORE processing
        // This prevents inconsistent state where one export exists but its reference doesn't
        const hasCollision = extractionExports.some(name =>
          this.exportedValidators.has(name)
        );

        if (hasCollision) {
          if (this.options.verbosity === 'verbose') {
            console.warn(
              `Note: Extraction "${extraction.fieldsName}" already exists, skipping entire extraction.`
            );
          }
          continue; // Skip ENTIRE extraction
        }

        // Register ALL exports (only reached if no collisions)
        for (const exportName of extractionExports) {
          this.exportedValidators.set(exportName, {
            file: sourcePath,
            schema: schema.name,
            line: 0,
          });
        }

        // Generate component export based on kind
        const extractedFieldsCode = serializeExtractedFields(extraction);

        if (extraction.kind === 'object') {
          // Objects: Export Fields (object literal) and Object (v.object wrapper)
          lines.push(
            `export const ${extraction.fieldsName} = ${extractedFieldsCode};`
          );
          lines.push(
            `export const ${extraction.objectName} = v.object(${extraction.fieldsName});`
          );
        } else {
          // Unions: Export Members (full union) and Union (reference for consistency)
          // Note: For unions, fieldsName is "*Members" and objectName is "*Union"
          lines.push(
            `export const ${extraction.fieldsName} = ${extractedFieldsCode};`
          );
          lines.push(
            `export const ${extraction.objectName} = ${extraction.fieldsName};`
          );
        }
        lines.push('');
      }

      // Generate fields export (ALWAYS export, even if empty)
      // Empty v.object({}) is valid for functions with no arguments (e.g., cron jobs)
      lines.push(`export const ${schema.name}Fields = ${fieldsCode};`);
      lines.push('');

      // Generate composed validators for type safety (prevents TS2589 depth errors)
      lines.push(
        `export const ${schema.name}Object = v.object(${schema.name}Fields);`
      );
      lines.push(
        `export const ${schema.name}Array = v.array(${schema.name}Object);`
      );
      lines.push(
        `export const ${schema.name}Record = v.record(v.string(), ${schema.name}Object);`
      );
      lines.push(
        `export const ${schema.name}OrNull = v.union(${schema.name}Object, v.null());`
      );
      lines.push('');

      // Generate enums export if present
      if (Object.keys(schema.enums).length > 0) {
        lines.push(
          `export const ${schema.name}Enums = ${serializeValidatorMap(schema.enums, { asConst: false })};`
        );
        lines.push('');
      }
    }

    const output = lines.join('\n');

    // Format with prettier if enabled
    if (this.options.format) {
      return await this.formatCode(output);
    }

    return output;
  }

  /**
   * Format code with prettier
   * NOTE: Prettier 3.x format() is async - must await
   */
  private async formatCode(code: string): Promise<string> {
    try {
      // Use createRequire for CommonJS module loading in ESM context
      const require = createRequire(import.meta.url);
      const prettier = require('prettier');
      // Prettier 3.x format() returns Promise<string>
      return await prettier.format(code, {
        parser: 'typescript',
        singleQuote: true,
        trailingComma: 'es5',
        printWidth: 100,
      });
    } catch {
      // Prettier not available, return unformatted
      // This is acceptable - formatting is optional
      return code;
    }
  }

  /**
   * Extract module name from file path for naming suggestions
   * Example: "functionArgs/bankStatements.ts" → "BankStatements"
   */
  private getModuleName(filePath: string): string {
    const parts = filePath.split('/');
    const fileName = parts[parts.length - 1]?.replace(/\.ts$/, '') || '';
    const dirName = parts[parts.length - 2] || '';

    // Helper to convert to PascalCase
    const toPascal = (str: string): string => {
      return str
        .split(/[-_]/)
        .filter(part => part.length > 0)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join('');
    };

    // Prefer filename, fallback to directory
    const suggestion = fileName || dirName;
    return toPascal(suggestion);
  }

  // ============================================================================
  // MANIFEST & STALE FILE CLEANUP METHODS
  // ============================================================================

  /**
   * Build the generation manifest from tracked files
   */
  private buildManifest(): GenerationManifest {
    return {
      version: MANIFEST_VERSION,
      config: {
        input: this.options.input,
        output: this.options.output,
        preserveDirectoryStructure: this.options.preserveDirectoryStructure,
      },
      files: this.generatedFiles,
    };
  }

  /**
   * Get the manifest file path
   */
  private getManifestPath(): string {
    return path.join(this.options.output, MANIFEST_FILENAME);
  }

  /**
   * Read existing manifest from output directory
   * Returns null if manifest doesn't exist or is invalid
   */
  private async readManifest(): Promise<GenerationManifest | null> {
    const manifestPath = this.getManifestPath();

    try {
      const content = await fs.promises.readFile(manifestPath, 'utf-8');
      const parsed = JSON.parse(content) as GenerationManifest;

      // Basic validation - check version field exists
      if (parsed.version && parsed.files && Array.isArray(parsed.files)) {
        return parsed;
      }

      return null;
    } catch {
      // File doesn't exist or is invalid JSON
      return null;
    }
  }

  /**
   * Write manifest to output directory
   */
  private async writeManifest(manifest: GenerationManifest): Promise<void> {
    if (this.options.dryRun) {
      return;
    }

    const manifestPath = this.getManifestPath();
    const content = JSON.stringify(manifest, null, 2);
    await fs.promises.writeFile(manifestPath, content);
  }

  /**
   * Clean up stale files that no longer have corresponding source schemas
   * Compares old manifest with new generation and removes orphaned files
   *
   * @returns Array of deleted file paths (relative to output directory)
   */
  private async cleanupStaleFiles(
    oldManifest: GenerationManifest | null,
    newManifest: GenerationManifest
  ): Promise<string[]> {
    if (!oldManifest) {
      return [];
    }

    const oldFiles = new Set(oldManifest.files.map(f => f.outputFile));
    const newFiles = new Set(newManifest.files.map(f => f.outputFile));

    // Find files that existed before but don't exist in new generation
    const staleFiles = [...oldFiles].filter(f => !newFiles.has(f));

    if (staleFiles.length === 0) {
      return [];
    }

    const deletedFiles: string[] = [];

    for (const file of staleFiles) {
      const fullPath = path.join(this.options.output, file);

      try {
        if (fs.existsSync(fullPath)) {
          if (!this.options.dryRun) {
            await fs.promises.unlink(fullPath);
          }
          deletedFiles.push(file);
          this.options.onProgress(`  🗑️  Removed stale: ${file}`);
        }
      } catch (error) {
        this.options.onWarning(`Failed to delete stale file ${file}: ${error}`);
      }
    }

    // Clean up empty directories after file deletion
    if (deletedFiles.length > 0 && !this.options.dryRun) {
      await this.cleanupEmptyDirectories();
    }

    return deletedFiles;
  }

  /**
   * Recursively remove empty directories from output directory
   * Works bottom-up to ensure nested empty dirs are cleaned
   */
  private async cleanupEmptyDirectories(): Promise<void> {
    const outputDir = this.options.output;

    const cleanDir = async (dir: string): Promise<boolean> => {
      // Don't process outside output directory
      if (!dir.startsWith(outputDir)) {
        return false;
      }

      try {
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });

        // Recursively clean subdirectories first
        for (const entry of entries) {
          if (entry.isDirectory()) {
            await cleanDir(path.join(dir, entry.name));
          }
        }

        // Re-read after potential subdirectory cleanup
        const remainingEntries = await fs.promises.readdir(dir);

        // Remove if empty (but not the root output directory)
        if (remainingEntries.length === 0 && dir !== outputDir) {
          await fs.promises.rmdir(dir);
          return true;
        }

        return false;
      } catch {
        return false;
      }
    };

    await cleanDir(outputDir);
  }

  /**
   * Clean up resources
   */
  cleanup(): void {
    this.loaderManager.cleanup();
  }
}

/**
 * Convenience function to generate validators with automatic cleanup
 *
 * This is the simplest way to use the generator programmatically.
 * It creates a ValidatorGenerator, runs generation, and cleans up resources.
 *
 * @param options - Generator configuration options (same as ValidatorGenerator constructor)
 *
 * @example Basic usage
 * ```typescript
 * import { generateValidators } from '@libar-dev/zod-convex-gen';
 *
 * await generateValidators();
 * ```
 *
 * @example With configuration
 * ```typescript
 * await generateValidators({
 *   input: ['src/table-schemas', 'src/validation-schemas'],
 *   output: 'convex/validators',
 *   maxInlineDepth: 2,
 * });
 * ```
 *
 * @example In package.json scripts
 * ```json
 * {
 *   "scripts": {
 *     "generate:validators": "tsx -e 'import { generateValidators } from \"@libar-dev/zod-convex-gen\"; generateValidators()'"
 *   }
 * }
 * ```
 *
 * @see {@link ValidatorGenerator} - For more control over the generation process
 */
export async function generateValidators(
  options?: GeneratorOptions
): Promise<void> {
  const generator = new ValidatorGenerator(options);

  try {
    await generator.generate();
  } finally {
    // Clean up resources
    generator.cleanup();
  }
}
