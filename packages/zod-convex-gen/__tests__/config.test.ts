/**
 * Config Loading Tests for @libar-dev/zod-convex-gen
 *
 * Tests the critical config loading bug fix and all config merging scenarios.
 * See session handover doc: docs/sessions/session-generator-fixes-handover.md
 */

import * as fs from 'fs';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { loadConfig, transformTableName } from '../src/config';

// Mock the fs module to control config file loading
vi.mock('fs', async importOriginal => {
  const actual = await importOriginal<typeof fs>();
  return {
    ...actual,
    promises: {
      ...actual.promises,
      readFile: vi.fn(actual.promises.readFile),
      access: vi.fn(actual.promises.access),
    },
  };
});

describe('Config Loading - Critical Bug Fix', () => {
  afterEach(() => {
    // Restore original fs behavior after each test
    vi.restoreAllMocks();
  });

  it('should filter undefined CLI options to prevent array overwriting', async () => {
    // This is the CRITICAL bug that was fixed
    const fileConfig = {
      input: ['dir1', 'dir2', 'dir3'],
      format: true,
    };

    // Mock filesystem to return file config
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(
      JSON.stringify(fileConfig)
    );

    // Call actual loadConfig with undefined CLI option
    const config = await loadConfig({
      input: undefined, // ← Undefined should NOT overwrite file config
      output: 'custom/output',
      quiet: true, // Suppress console output in tests
    });

    // Verify input array was NOT overwritten by undefined
    expect(config.input).toEqual(['dir1', 'dir2', 'dir3']);
    // Verify defined CLI option was applied
    expect(config.output).toBe('custom/output');
  });

  it('should apply defined CLI options over file config', async () => {
    const fileConfig = {
      input: ['src/schemas'],
      format: true,
      output: 'file-output',
    };

    // Mock filesystem to return file config
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(
      JSON.stringify(fileConfig)
    );

    // Call actual loadConfig with CLI options that should override
    const config = await loadConfig({
      format: false,
      output: 'cli-output',
      quiet: true, // Suppress console output in tests
    });

    // CLI options should override file config
    expect(config.format).toBe(false);
    expect(config.output).toBe('cli-output');
    // File config should be preserved where not overridden
    expect(config.input).toEqual(['src/schemas']);
  });

  it('should normalize string input to array', async () => {
    // Mock no config file found (use defaults)
    vi.mocked(fs.promises.access).mockRejectedValue(new Error('ENOENT'));

    const config = await loadConfig({
      input: 'single/directory',
      quiet: true, // Suppress console output in tests
    });

    // String should be converted to array
    expect(Array.isArray(config.input)).toBe(true);
    expect(config.input).toEqual(['single/directory']);
  });

  it('should preserve array input as-is', async () => {
    // Mock no config file found (use defaults)
    vi.mocked(fs.promises.access).mockRejectedValue(new Error('ENOENT'));

    const config = await loadConfig({
      input: ['dir1', 'dir2', 'dir3'],
      quiet: true, // Suppress console output in tests
    });

    // Array should remain array
    expect(Array.isArray(config.input)).toBe(true);
    expect(config.input).toEqual(['dir1', 'dir2', 'dir3']);
  });
});

describe('Config Merging Priority', () => {
  afterEach(() => {
    // Restore original fs behavior after each test
    vi.restoreAllMocks();
  });

  it('should apply config in order: defaults < file < CLI', async () => {
    // Test the complete merging hierarchy
    const fileConfig = {
      input: ['custom/schemas'],
      format: false,
    };

    // Mock filesystem to return file config
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(
      JSON.stringify(fileConfig)
    );

    // Call actual loadConfig with CLI option
    const config = await loadConfig({
      output: 'cli/output',
      quiet: true, // Suppress console output in tests
    });

    // Verify priority: CLI > file > defaults
    expect(config.input).toEqual(['custom/schemas']); // From file
    expect(config.output).toBe('cli/output'); // From CLI
    expect(config.format).toBe(false); // From file
    expect(config.quiet).toBe(true); // From CLI (we set this)
  });

  it('should handle all undefined CLI options correctly', async () => {
    const fileConfig = {
      input: ['schemas'],
      output: 'output',
      format: false,
    };

    // Mock filesystem to return file config
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(
      JSON.stringify(fileConfig)
    );

    // Call actual loadConfig with all undefined CLI options
    const config = await loadConfig({
      input: undefined,
      output: undefined,
      format: undefined,
      watch: undefined,
      dryRun: undefined,
      quiet: undefined,
    });

    // File config should be completely preserved
    expect(config.input).toEqual(['schemas']);
    expect(config.output).toBe('output');
    expect(config.format).toBe(false);
  });
});

describe('Config Validation', () => {
  it('should accept valid config', async () => {
    const config = await loadConfig({
      input: 'src/schemas',
      output: 'convex/validators',
      schemaPattern: '*TableSchema',
      tableNameTransform: 'camelCase',
      format: true,
      extensions: ['.ts'],
      exclude: ['*.test.ts'],
      outputMode: 'multiple',
    });

    expect(config).toBeDefined();
    expect(config.input).toEqual(['src/schemas']);
    expect(config.output).toBe('convex/validators');
  });

  it('should load config (defaults or from file)', async () => {
    // Mock no config file found to ensure deterministic test behavior
    vi.mocked(fs.promises.access).mockRejectedValue(new Error('ENOENT'));

    const config = await loadConfig({});

    // Config uses defaults when no file exists
    expect(config).toBeDefined();
    expect(typeof config.schemaPattern).toBe('string');
    expect(config.schemaPattern.length).toBeGreaterThan(0);
    expect(config.tableNameTransform).toBe('camelCase');
    expect(config.format).toBe(true);
    expect(config.extensions).toEqual(['.ts']);
    expect(config.outputMode).toBe('multiple');
    expect(Array.isArray(config.input)).toBe(true);
    expect(config.input.length).toBeGreaterThan(0);
  });

  it('should normalize array and string inputs consistently', async () => {
    const stringConfig = await loadConfig({ input: 'src/schemas' });
    const arrayConfig = await loadConfig({ input: ['src/schemas'] });

    expect(stringConfig.input).toEqual(arrayConfig.input);
    expect(stringConfig.input).toEqual(['src/schemas']);
  });
});

describe('Table Name Transformation - Preserve Table Suffix', () => {
  it('should preserve Table suffix for TableSchema', () => {
    // UsersTableSchema → Users + 'Table' → usersTable
    expect(transformTableName('UsersTableSchema', 'camelCase')).toBe(
      'usersTable'
    );
    expect(transformTableName('CompaniesTableSchema', 'camelCase')).toBe(
      'companiesTable'
    );
    expect(transformTableName('InvoicesPayableTableSchema', 'camelCase')).toBe(
      'invoicesPayableTable'
    );
  });

  it('should not add Table suffix for plain Schema', () => {
    expect(transformTableName('UserSchema', 'camelCase')).toBe('user');
    expect(transformTableName('ProcessingEventSchema', 'camelCase')).toBe(
      'processingEvent'
    );
  });

  it('should differentiate TableSchema and Schema patterns', () => {
    const schema1 = transformTableName('ProcessingEventSchema', 'camelCase');
    const schema2 = transformTableName(
      'ProcessingEventTableSchema',
      'camelCase'
    );

    // Different outputs (collision prevention via Table suffix)
    // ProcessingEventSchema → ProcessingEvent → processingEvent
    // ProcessingEventTableSchema → ProcessingEvent + 'Table' → processingEventTable
    expect(schema1).toBe('processingEvent');
    expect(schema2).toBe('processingEventTable');
    expect(schema1).not.toBe(schema2); // Collision prevented
  });

  it('should work with all transform types', () => {
    const input = 'BankStatementsTableSchema';

    // BankStatementsTableSchema → BankStatements + 'Table' → transform(BankStatements) + 'Table'
    // Note: "Table" suffix is preserved literally (not transformed)
    expect(transformTableName(input, 'camelCase')).toBe('bankStatementsTable');
    expect(transformTableName(input, 'kebab-case')).toBe(
      'bank-statementsTable'
    );
    expect(transformTableName(input, 'snake_case')).toBe(
      'bank_statementsTable'
    );
    expect(transformTableName(input, 'none')).toBe('BankStatementsTable');
  });

  it('should handle custom transform functions', () => {
    const customTransform = (name: string): string => name.toUpperCase();

    // UsersTableSchema → Users + 'Table' → USERS + 'Table' → USERSTable
    expect(transformTableName('UsersTableSchema', customTransform)).toBe(
      'USERSTable'
    );
    expect(transformTableName('UserSchema', customTransform)).toBe('USER');
  });
});

describe('Special Cases and Edge Configurations', () => {
  it('should handle empty arrays', async () => {
    const config = await loadConfig({
      input: [],
      exclude: [],
    });

    expect(config.input).toEqual([]);
    expect(config.exclude).toEqual([]);
  });

  it('should handle multiple input directories', async () => {
    const config = await loadConfig({
      input: [
        'src/schemas',
        'src/table-schemas',
        'custom/schemas',
        'shared/schemas',
      ],
    });

    expect(config.input).toHaveLength(4);
    expect(config.input).toContain('src/schemas');
    expect(config.input).toContain('shared/schemas');
  });

  it('should handle all transformation types', async () => {
    const transforms = [
      'camelCase',
      'kebab-case',
      'snake_case',
      'none',
    ] as const;

    for (const transform of transforms) {
      const config = await loadConfig({
        tableNameTransform: transform,
      });

      expect(config.tableNameTransform).toBe(transform);
    }
  });

  it('should handle custom loader types', async () => {
    const loaders = ['tsx', 'ts-node', 'esbuild'] as const;

    for (const loader of loaders) {
      const config = await loadConfig({
        loader,
      });

      expect(config.loader).toBe(loader);
    }
  });
});

describe('Directory Structure Preservation Configuration', () => {
  afterEach(() => {
    // Restore original fs behavior after each test
    vi.restoreAllMocks();
  });

  it('should default preserveDirectoryStructure to true', async () => {
    // Mock no config file found (use defaults)
    vi.mocked(fs.promises.access).mockRejectedValue(new Error('ENOENT'));

    const config = await loadConfig({});
    expect(config.preserveDirectoryStructure).toBe(true);
  });

  it('should respect explicit preserveDirectoryStructure: false', async () => {
    const config = await loadConfig({ preserveDirectoryStructure: false });
    expect(config.preserveDirectoryStructure).toBe(false);
  });

  it('should respect explicit preserveDirectoryStructure: true', async () => {
    const config = await loadConfig({ preserveDirectoryStructure: true });
    expect(config.preserveDirectoryStructure).toBe(true);
  });

  it('should load preserveDirectoryStructure from config file', async () => {
    const fileConfig = { preserveDirectoryStructure: false };

    // Mock filesystem to return file config
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(
      JSON.stringify(fileConfig)
    );

    const config = await loadConfig({ quiet: true });
    expect(config.preserveDirectoryStructure).toBe(false);
  });

  it('should allow CLI override of file config preserveDirectoryStructure', async () => {
    const fileConfig = { preserveDirectoryStructure: true };

    // Mock filesystem to return file config
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(
      JSON.stringify(fileConfig)
    );

    const config = await loadConfig({
      preserveDirectoryStructure: false,
      quiet: true,
    });

    // CLI option should override file config
    expect(config.preserveDirectoryStructure).toBe(false);
  });
});
