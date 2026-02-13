/**
 * Module Loaders for Different Environments
 *
 * Provides robust TypeScript module loading across different environments
 * and build systems, with graceful fallbacks and clear error messages.
 */

import * as fs from 'fs';
import { createRequire } from 'module';
import * as path from 'path';
import { pathToFileURL } from 'url';

export interface LoaderResult {
  success: boolean;
  module?: any;
  error?: string;
}

/**
 * Loader interface for different TypeScript loading strategies
 */
export interface ModuleLoader {
  name: string;
  available(): Promise<boolean>;
  load(filepath: string): Promise<LoaderResult>;
}

/**
 * TSX Loader - Uses the tsx package for loading TypeScript
 */
export class TSXLoader implements ModuleLoader {
  name = 'tsx';
  private registered = false;

  async available(): Promise<boolean> {
    try {
      // Check if tsx package is available by trying to import its API
      await import('tsx/esm/api');
      return true;
    } catch {
      return false;
    }
  }

  async load(filepath: string): Promise<LoaderResult> {
    try {
      // Register tsx loader if not already done
      if (!this.registered) {
        // Use tsx programmatically to register TypeScript loader
        // Note: tsx must be installed as a dependency for this to work
        const { register } = await import('tsx/esm/api');
        register();
        this.registered = true;
      }

      // Convert to file URL for ESM imports
      const moduleUrl = pathToFileURL(filepath).href;
      const module = await import(moduleUrl);
      return { success: true, module };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

/**
 * TS-Node Loader - Uses ts-node for loading TypeScript
 */
export class TSNodeLoader implements ModuleLoader {
  name = 'ts-node';
  private registered = false;

  async available(): Promise<boolean> {
    try {
      await import('ts-node');
      return true;
    } catch {
      return false;
    }
  }

  async load(filepath: string): Promise<LoaderResult> {
    try {
      // Register ts-node if not already done
      if (!this.registered) {
        const tsNode = await import('ts-node');
        tsNode.register({
          transpileOnly: true,
          compilerOptions: {
            module: 'commonjs',
            target: 'es2020',
            esModuleInterop: true,
          },
        });
        this.registered = true;
      }

      // Load the module
      const module = require(filepath);
      return { success: true, module };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

/**
 * ESBuild Loader - Uses esbuild for fast compilation
 */
export class ESBuildLoader implements ModuleLoader {
  name = 'esbuild';
  private tempDir?: string;

  async available(): Promise<boolean> {
    try {
      await import('esbuild');
      return true;
    } catch {
      return false;
    }
  }

  async load(filepath: string): Promise<LoaderResult> {
    try {
      const esbuild = await import('esbuild');

      // Create temp directory for compiled files
      if (!this.tempDir) {
        // Use createRequire for Node.js built-ins in ESM context
        const require = createRequire(import.meta.url);
        this.tempDir = fs.mkdtempSync(
          path.join(require('os').tmpdir(), 'zod-convex-gen-')
        );
      }

      // Compile TypeScript to JavaScript
      const outfile = path.join(this.tempDir, `${path.basename(filepath)}.js`);

      await esbuild.build({
        entryPoints: [filepath],
        outfile,
        format: 'esm',
        platform: 'node',
        target: 'node18',
        bundle: true,
        sourcemap: false,
        external: [
          // Node built-ins
          'fs',
          'path',
          'os',
          'crypto',
          'util',
          'stream',
          'http',
          'https',
          'url',
          'querystring',
          'buffer',
          'events',
          'assert',
          'process',
          'child_process',
          // Package dependencies (commonly used with Convex)
          'zod',
          'convex/*',
          '@convex-dev/*',
        ],
      });

      // Load the compiled module with cache-busting for watch mode
      // Timestamp query param prevents Node's module cache from returning stale modules
      const moduleUrl = `${pathToFileURL(outfile).href}?t=${Date.now()}`;
      const module = await import(moduleUrl);

      // Clean up
      fs.unlinkSync(outfile);

      return { success: true, module };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  cleanup(): void {
    if (this.tempDir && fs.existsSync(this.tempDir)) {
      fs.rmSync(this.tempDir, { recursive: true, force: true });
    }
  }
}

/**
 * SWC Loader - Uses SWC for fast compilation
 */
export class SWCLoader implements ModuleLoader {
  name = 'swc';
  private tempDir?: string;

  async available(): Promise<boolean> {
    try {
      await import('@swc/core');
      return true;
    } catch {
      return false;
    }
  }

  async load(filepath: string): Promise<LoaderResult> {
    try {
      const swc = await import('@swc/core');
      const code = fs.readFileSync(filepath, 'utf-8');

      // Create temp directory for compiled files
      if (!this.tempDir) {
        // Use createRequire for Node.js built-ins in ESM context
        const require = createRequire(import.meta.url);
        this.tempDir = fs.mkdtempSync(
          path.join(require('os').tmpdir(), 'zod-convex-gen-')
        );
      }

      // Transform TypeScript to JavaScript
      const { code: compiledCode } = await swc.transform(code, {
        filename: filepath,
        jsc: {
          parser: {
            syntax: 'typescript',
            tsx: false,
            decorators: true,
          },
          target: 'es2020',
          transform: {
            react: {
              runtime: 'automatic',
            },
          },
        },
        module: {
          type: 'es6',
        },
      });

      // Write compiled code to temp file
      const outfile = path.join(this.tempDir, `${path.basename(filepath)}.js`);
      fs.writeFileSync(outfile, compiledCode, 'utf-8');

      // Load the compiled module with cache-busting for watch mode
      // Timestamp query param prevents Node's module cache from returning stale modules
      const moduleUrl = `${pathToFileURL(outfile).href}?t=${Date.now()}`;
      const module = await import(moduleUrl);

      // Clean up
      fs.unlinkSync(outfile);

      return { success: true, module };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  cleanup(): void {
    if (this.tempDir && fs.existsSync(this.tempDir)) {
      fs.rmSync(this.tempDir, { recursive: true, force: true });
    }
  }
}

/**
 * Node.js Native Loader - Direct import (requires .js files or experimental loader)
 */
export class NodeNativeLoader implements ModuleLoader {
  name = 'node-native';

  async available(): Promise<boolean> {
    // Always available as fallback
    return true;
  }

  async load(filepath: string): Promise<LoaderResult> {
    try {
      // Try direct import (works with .js or if TypeScript loader is registered)
      const moduleUrl = pathToFileURL(filepath).href;
      const module = await import(moduleUrl);
      return { success: true, module };
    } catch (error) {
      // If it's a TypeScript file, provide helpful error
      if (filepath.endsWith('.ts')) {
        return {
          success: false,
          error: `Cannot load TypeScript file directly. Please install one of: tsx, ts-node, esbuild, or @swc/core`,
        };
      }
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

/**
 * Loader manager that tries different loaders in order
 */
export class LoaderManager {
  private loaders: Map<string, ModuleLoader> = new Map();
  private preferredLoader?: string;

  constructor(preferredLoader?: string) {
    if (preferredLoader !== undefined) {
      this.preferredLoader = preferredLoader;
    }

    // Register all loaders
    this.registerLoader(new TSXLoader());
    this.registerLoader(new TSNodeLoader());
    this.registerLoader(new ESBuildLoader());
    this.registerLoader(new SWCLoader());
    this.registerLoader(new NodeNativeLoader());
  }

  registerLoader(loader: ModuleLoader): void {
    this.loaders.set(loader.name, loader);
  }

  /**
   * Load a module using the best available loader
   */
  async loadModule(filepath: string): Promise<LoaderResult> {
    // Try preferred loader first if specified
    if (this.preferredLoader) {
      const loader = this.loaders.get(this.preferredLoader);
      if (loader && (await loader.available())) {
        const result = await loader.load(filepath);
        if (result.success) {
          return result;
        }
      }
    }

    // Try loaders in priority order
    const loaderPriority = ['tsx', 'ts-node', 'esbuild', 'swc', 'node-native'];

    for (const loaderName of loaderPriority) {
      const loader = this.loaders.get(loaderName);
      if (!loader) continue;

      if (await loader.available()) {
        const result = await loader.load(filepath);
        if (result.success) {
          return result;
        }
      }
    }

    // If all loaders fail, return error with suggestions
    return {
      success: false,
      error: this.getHelpfulErrorMessage(filepath),
    };
  }

  /**
   * Get available loaders
   */
  async getAvailableLoaders(): Promise<string[]> {
    const available: string[] = [];

    for (const [name, loader] of this.loaders) {
      if (await loader.available()) {
        available.push(name);
      }
    }

    return available;
  }

  private getHelpfulErrorMessage(filepath: string): string {
    const suggestions = [
      'Failed to load TypeScript file. To fix this:',
      '',
      '1. Install a TypeScript loader:',
      '   npm install --save-dev tsx',
      '   OR',
      '   npm install --save-dev ts-node',
      '   OR',
      '   npm install --save-dev esbuild',
      '',
      '2. Run the generator with tsx:',
      '   npx tsx node_modules/.bin/zod-convex-gen',
      '',
      '3. Or specify a loader explicitly:',
      '   npx zod-convex-gen --loader tsx',
      '',
      `File: ${filepath}`,
    ];

    return suggestions.join('\n');
  }

  cleanup(): void {
    // Clean up any resources (e.g., temp directories)
    const esbuildLoader = this.loaders.get('esbuild') as ESBuildLoader;
    if (esbuildLoader && esbuildLoader.cleanup) {
      esbuildLoader.cleanup();
    }

    const swcLoader = this.loaders.get('swc') as SWCLoader;
    if (swcLoader && swcLoader.cleanup) {
      swcLoader.cleanup();
    }
  }
}

/**
 * Create a loader manager with environment detection
 */
export function createLoaderManager(preferredLoader?: string): LoaderManager {
  // Auto-detect if running under tsx
  if (process.env.TSX || process.argv.some(arg => arg.includes('tsx'))) {
    return new LoaderManager(preferredLoader || 'tsx');
  }

  // Auto-detect if running under ts-node
  if (process.env.TS_NODE_VERSION) {
    return new LoaderManager(preferredLoader || 'ts-node');
  }

  return new LoaderManager(preferredLoader);
}
