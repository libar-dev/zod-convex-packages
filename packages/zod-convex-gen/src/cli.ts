#!/usr/bin/env node

/**
 * CLI for @libar-dev/zod-convex-gen
 *
 * Build-time Zod to Convex validator generator with watch mode support.
 * Eliminates Zod from the runtime bundle to solve the 64MB memory limit.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import chokidar from 'chokidar';
import { program } from 'commander';
import { loadConfig, generateSampleConfig, DEFAULT_CONFIG } from './config.js';
import type { VerbosityLevel, LoaderType, TableNameTransform } from './config.js';
import { ValidatorGenerator } from './generator.js';

/**
 * CLI options parsed from command-line arguments
 *
 * These options are passed from Commander.js to our handler functions.
 * Exported for consumers who use programmatic CLI integration.
 */
export interface CliOptions {
  /** Input directories containing Zod schemas */
  input?: string[];
  /** Output directory for generated validators */
  output?: string;
  /** Path to config file */
  config?: string;
  /** Pattern for matching schema exports */
  pattern?: string;
  /** Table name transform: camelCase, kebab-case, snake_case, none */
  transform?: string;
  /** TypeScript loader: tsx, ts-node, esbuild, swc, node-native */
  loader?: string;
  /** Generate a single output file instead of multiple */
  single?: boolean;
  /** Enable watch mode */
  watch?: boolean;
  /** Run without writing files */
  dryRun?: boolean;
  /** Skip prettier formatting */
  noFormat?: boolean;
  /** Include generation timestamp in file headers */
  includeTimestamp?: boolean;
  /** Show detailed progress (verbose mode) */
  verbose?: boolean;
  /** Show only errors (silent mode) */
  errorsOnly?: boolean;
  /** DEPRECATED: Use verbosity levels instead */
  quiet?: boolean;
}

/**
 * Build configuration overrides from CLI options
 *
 * Centralizes the mapping from CLI flags to generator config,
 * eliminating duplication between runGenerator and watchMode.
 */
function buildConfigOverrides(cliOptions: CliOptions): Record<string, unknown> {
  let verbosity: VerbosityLevel | undefined;
  if (cliOptions.verbose) verbosity = 'verbose';
  if (cliOptions.errorsOnly) verbosity = 'silent';
  if (cliOptions.quiet) verbosity = 'quiet';

  return {
    input: cliOptions.input,
    output: cliOptions.output,
    format: cliOptions.noFormat !== true,
    dryRun: cliOptions.dryRun,
    ...(verbosity && { verbosity }),
    quiet: cliOptions.quiet,
    loader: cliOptions.loader as LoaderType | undefined,
    schemaPattern: cliOptions.pattern,
    tableNameTransform: cliOptions.transform as TableNameTransform | undefined,
    outputMode: cliOptions.single ? 'single' : 'multiple',
    includeTimestamp: cliOptions.includeTimestamp,
  };
}

// Get package.json for version
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packageJson = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf-8')
);

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

/**
 * Format a message with color
 */
function colorize(message: string, color: keyof typeof colors): string {
  return `${colors[color]}${message}${colors.reset}`;
}

/**
 * Print a banner
 */
function printBanner(): void {
  console.log(colorize('\n╔════════════════════════════════════════╗', 'cyan'));
  console.log(
    colorize(
      '║   @libar-dev/zod-convex-gen v' + packageJson.version.padEnd(12) + ' ║',
      'cyan'
    )
  );
  console.log(colorize('║   Build-time validator generator      ║', 'cyan'));
  console.log(colorize('╚════════════════════════════════════════╝\n', 'cyan'));
}

/**
 * Run the generator with configuration
 */
async function runGenerator(cliOptions: CliOptions): Promise<void> {
  const config = await loadConfig(buildConfigOverrides(cliOptions), cliOptions.config);

  const generator = new ValidatorGenerator({
    ...config,
    onWarning: message => {
      console.warn(colorize(`⚠️  ${message}`, 'yellow'));
    },
  });

  await generator.generate();
}

/**
 * Watch mode implementation
 */
async function watchMode(cliOptions: CliOptions): Promise<void> {
  const config = await loadConfig(buildConfigOverrides(cliOptions), cliOptions.config);

  console.log(colorize('👁️  Watch mode enabled', 'magenta'));

  // Get input directories as array
  const inputDirs = Array.isArray(config.input)
    ? config.input
    : [config.input || 'src/table-schemas'];
  console.log(colorize(`Watching: ${inputDirs.join(', ')}`, 'blue'));
  console.log(colorize('Press Ctrl+C to stop\n', 'blue'));

  // Initial run
  await runGenerator(cliOptions);

  // Set up watcher for all input directories
  const watchPaths = inputDirs.map(dir => path.join(dir, '**/*.ts'));
  const watcher = chokidar.watch(watchPaths, {
    ignored: [
      /(^|[\/\\])\../, // Ignore dotfiles
      /\.test\.ts$/, // Ignore test files
      /\.d\.ts$/, // Ignore declaration files
    ],
    persistent: true,
    ignoreInitial: true,
  });

  // Track debouncing
  let debounceTimer: NodeJS.Timeout | null = null;

  const handleChange = async (filepath: string, event: string) => {
    const relativePath = path.relative(process.cwd(), filepath);
    console.log(colorize(`\n${event}: ${relativePath}`, 'cyan'));

    // Debounce rapid changes
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }

    debounceTimer = setTimeout(async () => {
      console.log(colorize('🔄 Regenerating validators...', 'blue'));

      try {
        await runGenerator({ ...cliOptions, quiet: true });
        console.log(colorize('✅ Regeneration complete', 'green'));
      } catch (error) {
        console.error(colorize(`❌ Generation failed: ${error}`, 'yellow'));
      }
    }, 500); // 500ms debounce
  };

  // Watch events
  watcher
    .on('add', path => handleChange(path, '➕ Added'))
    .on('change', path => handleChange(path, '📝 Changed'))
    .on('unlink', path => handleChange(path, '🗑️  Removed'))
    .on('error', error =>
      console.error(colorize(`❌ Watcher error: ${error}`, 'yellow'))
    );

  // Handle graceful shutdown
  process.on('SIGINT', async () => {
    console.log(colorize('\n\n👋 Shutting down watch mode...', 'magenta'));
    await watcher.close();
    process.exit(0);
  });
}

// CLI program definition
program
  .name('zod-convex-gen')
  .description('Build-time Zod to Convex validator generator')
  .version(packageJson.version);

// Main generate command
program
  .command('generate', { isDefault: true })
  .description('Generate Convex validators from Zod schemas')
  .option('-c, --config <path>', 'Path to config file')
  .option(
    '-i, --input <paths...>',
    'Input directory/directories containing Zod schemas'
  )
  .option('-o, --output <path>', 'Output directory for generated validators')
  .option(
    '-p, --pattern <pattern>',
    'Pattern for matching schema exports (e.g., "*Schema", "*TableSchema")'
  )
  .option(
    '-t, --transform <type>',
    'Table name transform: camelCase, kebab-case, snake_case, none'
  )
  .option(
    '--loader <type>',
    'TypeScript loader: tsx (default), ts-node, esbuild, swc, node-native'
  )
  .option('--single', 'Generate a single output file instead of multiple')
  .option('-w, --watch', 'Enable watch mode for automatic regeneration')
  .option('--dry-run', 'Run without writing files (validation only)')
  .option('--no-format', 'Skip prettier formatting')
  .option(
    '--include-timestamp',
    'Include generation timestamp in file headers (default: false)'
  )
  .option(
    '-v, --verbose',
    'Show detailed progress for all files (full diagnostic output)'
  )
  .option(
    '--errors-only',
    'Show only errors and warnings (no progress messages)'
  )
  .option(
    '-q, --quiet',
    'DEPRECATED: Use verbosity levels instead. Maps to quiet mode (summary + all warnings)'
  )
  .action(async options => {
    const overrides = buildConfigOverrides(options);

    // Only show banner in verbose mode (hide in quiet/silent and when undefined)
    if (overrides.verbosity === 'verbose') {
      printBanner();
    }

    // Get the final config (with defaults)
    const finalConfig = await loadConfig(overrides, options.config);

    // Validate input directory exists
    const inputDirs = Array.isArray(finalConfig.input)
      ? finalConfig.input
      : [finalConfig.input || 'src/table-schemas'];
    const existingInputs = inputDirs.filter(dir => fs.existsSync(dir));
    if (existingInputs.length === 0) {
      console.error(
        colorize(
          `❌ No input directories found. Tried: ${inputDirs.join(', ')}`,
          'yellow'
        )
      );
      process.exit(1);
    }

    try {
      if (options.watch) {
        await watchMode(options);
      } else {
        await runGenerator(options);
      }
    } catch (error) {
      console.error(colorize(`❌ Fatal error: ${error}`, 'yellow'));
      process.exit(1);
    }
  });

// Info command to show configuration
program
  .command('info')
  .description('Show current configuration and statistics')
  .action(async () => {
    printBanner();

    const defaultInput = DEFAULT_CONFIG.input;
    const defaultOutput = DEFAULT_CONFIG.output;

    console.log(colorize('📋 Configuration:', 'cyan'));
    console.log(`  Input directory:  ${defaultInput}`);
    console.log(`  Output directory: ${defaultOutput}`);

    // Check if directories exist and count files
    if (fs.existsSync(defaultInput)) {
      const schemaFiles = fs
        .readdirSync(defaultInput)
        .filter(f => f.endsWith('.ts') && !f.includes('.test.'));
      console.log(`  Schema files:     ${schemaFiles.length}`);
    }

    if (fs.existsSync(defaultOutput)) {
      const generatedFiles = fs
        .readdirSync(defaultOutput)
        .filter(f => f.endsWith('.ts'));
      console.log(`  Generated files:  ${generatedFiles.length}`);
    }

    // Show available loaders
    console.log('\n' + colorize('🔌 Available Loaders:', 'cyan'));
    try {
      const { createLoaderManager } = await import('./loaders.js');
      const loaderManager = createLoaderManager();
      const availableLoaders = await loaderManager.getAvailableLoaders();

      if (availableLoaders.length > 0) {
        availableLoaders.forEach(loader => {
          console.log(`  ✅ ${loader}`);
        });
      } else {
        console.log(colorize('  ⚠️  No TypeScript loaders found', 'yellow'));
        console.log('     Install tsx: npm install --save-dev tsx');
      }
    } catch (error) {
      console.log(
        colorize(`  ⚠️  Could not detect loaders: ${error}`, 'yellow')
      );
    }

    console.log('\n' + colorize('💡 Tips:', 'yellow'));
    console.log('  • Use --watch for development');
    console.log('  • Use --dry-run to validate without writing');
    console.log('  • Custom paths: -i <input> -o <output>');
  });

// Init command to generate sample configuration
program
  .command('init')
  .description('Generate a sample configuration file')
  .option(
    '-o, --output <path>',
    'Output path for config file',
    './zod-convex-gen.json'
  )
  .action(async options => {
    printBanner();

    try {
      await generateSampleConfig(options.output);
      console.log(colorize('\n💡 Next steps:', 'yellow'));
      console.log('  1. Edit the config file to match your project structure');
      console.log('  2. Run "npx zod-convex-gen" to generate validators');
      console.log(
        '  3. Use --watch for automatic regeneration during development'
      );
    } catch (error) {
      console.error(
        colorize(`❌ Failed to generate config: ${error}`, 'yellow')
      );
      process.exit(1);
    }
  });

// ============================================================================
// CLEAN COMMAND HELPERS
// ============================================================================

const MANIFEST_FILENAME = '.manifest.json';

/**
 * Recursively collect all generated .ts files from directory tree
 * Returns paths relative to the base directory
 */
function collectGeneratedFiles(dir: string, baseDir: string = dir): string[] {
  const results: string[] = [];

  if (!fs.existsSync(dir)) {
    return results;
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      // Recursively search subdirectories
      results.push(...collectGeneratedFiles(fullPath, baseDir));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      // Add relative path for display
      results.push(path.relative(baseDir, fullPath));
    }
  }

  return results;
}

/**
 * Read the generation manifest from output directory
 */
function readManifest(outputDir: string): {
  files: { sourceFile: string; outputFile: string }[];
} | null {
  const manifestPath = path.join(outputDir, MANIFEST_FILENAME);

  try {
    const content = fs.readFileSync(manifestPath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * Detect stale files by comparing manifest with source file existence
 */
function detectStaleFiles(outputDir: string): string[] {
  const manifest = readManifest(outputDir);

  if (!manifest) {
    console.log(
      colorize(
        '⚠️  No manifest found. Run "npx zod-convex-gen" first to enable stale detection.',
        'yellow'
      )
    );
    return [];
  }

  const staleFiles: string[] = [];

  for (const entry of manifest.files) {
    // Check if source file still exists
    if (!fs.existsSync(entry.sourceFile)) {
      staleFiles.push(entry.outputFile);
    }
  }

  return staleFiles;
}

/**
 * Recursively remove empty directories bottom-up
 */
function cleanupEmptyDirectories(dir: string, rootDir: string): void {
  if (!fs.existsSync(dir) || dir === rootDir) {
    return;
  }

  try {
    const entries = fs.readdirSync(dir);

    // Clean subdirectories first
    for (const entry of entries) {
      const fullPath = path.join(dir, entry);
      if (fs.statSync(fullPath).isDirectory()) {
        cleanupEmptyDirectories(fullPath, rootDir);
      }
    }

    // Re-read after potential subdirectory cleanup
    const remaining = fs.readdirSync(dir);

    // Remove if empty (but not root)
    if (remaining.length === 0 && dir !== rootDir) {
      fs.rmdirSync(dir);
    }
  } catch {
    // Ignore errors
  }
}

// Clean command to remove generated files
program
  .command('clean')
  .description('Remove generated validator files')
  .option(
    '-o, --output <path>',
    'Output directory to clean',
    'convex/generatedValidators'
  )
  .option('-f, --force', 'Skip confirmation prompt')
  .option('--stale', 'Only remove files with no corresponding source schema')
  .option('--dry-run', 'Show what would be deleted without deleting')
  .action(async options => {
    printBanner();

    if (!fs.existsSync(options.output)) {
      console.log(
        colorize(
          '✅ Output directory does not exist, nothing to clean',
          'green'
        )
      );
      return;
    }

    // Determine which files to clean
    let filesToClean: string[];
    let mode: 'all' | 'stale';

    if (options.stale) {
      mode = 'stale';
      filesToClean = detectStaleFiles(options.output);

      if (filesToClean.length === 0) {
        console.log(colorize('✅ No stale files found', 'green'));
        return;
      }

      console.log(
        colorize(`Found ${filesToClean.length} stale files:`, 'yellow')
      );
    } else {
      mode = 'all';
      // Collect all .ts files recursively (exclude manifest)
      filesToClean = collectGeneratedFiles(options.output);

      if (filesToClean.length === 0) {
        console.log(colorize('✅ No generated files to clean', 'green'));
        return;
      }

      console.log(
        colorize(`Found ${filesToClean.length} generated files:`, 'yellow')
      );
    }

    // Display files
    filesToClean.forEach(file => console.log(`  • ${file}`));

    // Dry run mode
    if (options.dryRun) {
      console.log(colorize('\n📋 Dry run - no files were deleted', 'magenta'));
      return;
    }

    // Require --force for actual deletion
    if (!options.force) {
      console.log(colorize('\n⚠️  Use --force to confirm deletion', 'yellow'));
      return;
    }

    // Delete files
    let deletedCount = 0;
    for (const file of filesToClean) {
      const filepath = path.join(options.output, file);

      try {
        if (fs.existsSync(filepath)) {
          fs.unlinkSync(filepath);
          console.log(colorize(`  🗑️  Removed ${file}`, 'cyan'));
          deletedCount++;
        }
      } catch (error) {
        console.error(
          colorize(`  ❌ Failed to remove ${file}: ${error}`, 'yellow')
        );
      }
    }

    // Clean up empty directories
    cleanupEmptyDirectories(options.output, options.output);

    // If cleaning all files, also remove the manifest
    if (mode === 'all') {
      const manifestPath = path.join(options.output, MANIFEST_FILENAME);
      if (fs.existsSync(manifestPath)) {
        fs.unlinkSync(manifestPath);
        console.log(colorize(`  🗑️  Removed ${MANIFEST_FILENAME}`, 'cyan'));
      }
    }

    console.log(
      colorize(`\n✅ Cleaned ${deletedCount} files successfully`, 'green')
    );
  });

// Parse arguments
program.parse();
