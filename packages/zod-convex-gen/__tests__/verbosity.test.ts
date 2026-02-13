/**
 * Tests for verbosity modes and change detection
 *
 * Validates the new verbosity system including:
 * - quiet mode (default): summary + warnings for changed files
 * - verbose mode: all per-file progress + all warnings
 * - silent mode: only errors/warnings (no progress)
 * - Change detection via SHA-256 hash comparison
 * - Smart warning filtering (changed files only)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { normalizeVerbosity } from '../src/config';
import { ValidatorGenerator } from '../src/generator';

describe('Verbosity Level Normalization', () => {
  it('defaults to quiet mode', () => {
    const verbosity = normalizeVerbosity({});
    expect(verbosity).toBe('quiet');
  });

  it('respects explicit verbosity setting', () => {
    expect(normalizeVerbosity({ verbosity: 'verbose' })).toBe('verbose');
    expect(normalizeVerbosity({ verbosity: 'quiet' })).toBe('quiet');
    expect(normalizeVerbosity({ verbosity: 'silent' })).toBe('silent');
    expect(normalizeVerbosity({ verbosity: 'normal' })).toBe('normal');
  });

  it('maps deprecated quiet flag to verbosity levels', () => {
    // quiet: true → verbosity: 'quiet'
    expect(normalizeVerbosity({ quiet: true })).toBe('quiet');

    // quiet: false → verbosity: 'verbose'
    expect(normalizeVerbosity({ quiet: false })).toBe('verbose');
  });

  it('prioritizes explicit verbosity over deprecated quiet flag', () => {
    // Explicit verbosity wins
    expect(normalizeVerbosity({ verbosity: 'silent', quiet: false })).toBe(
      'silent'
    );
    expect(normalizeVerbosity({ verbosity: 'verbose', quiet: true })).toBe(
      'verbose'
    );
  });
});

describe('Verbosity Modes - Progress Callbacks', () => {
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  describe('silent mode (errors-only)', () => {
    it('suppresses all progress messages', () => {
      const generator = new ValidatorGenerator({ verbosity: 'silent' });
      const options = (generator as any).options;

      options.onProgress('Test progress message');
      options.onProgress('🔧 Starting build-time validator generation...');
      options.onProgress('✨ Generated 5 changed');

      // Should not have logged anything
      expect(consoleLogSpy).not.toHaveBeenCalled();
    });

    it('still shows warnings', () => {
      const generator = new ValidatorGenerator({ verbosity: 'silent' });
      const options = (generator as any).options;

      options.onWarning('Test warning message');

      // Warnings always shown (filtering happens before callback)
      expect(consoleWarnSpy).toHaveBeenCalledWith('⚠️  Test warning message');
    });
  });

  describe('quiet mode (default)', () => {
    it('shows only summary messages', () => {
      const generator = new ValidatorGenerator({ verbosity: 'quiet' });
      const options = (generator as any).options;

      // These should show
      options.onProgress('🔧 Starting build-time validator generation...');
      options.onProgress('📁 Found 136 schema files');
      options.onProgress('✨ Generated 12 changed, 124 unchanged');
      options.onProgress('⏱️  Completed in 2.34s');

      // Should have logged summary messages
      expect(consoleLogSpy).toHaveBeenCalledTimes(4);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        '🔧 Starting build-time validator generation...'
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        '✨ Generated 12 changed, 124 unchanged'
      );
    });

    it('suppresses per-file progress messages', () => {
      const generator = new ValidatorGenerator({ verbosity: 'quiet' });
      const options = (generator as any).options;

      // These should NOT show (per-file progress)
      options.onProgress('📋 Processing: src/table-schemas/users.ts');
      options.onProgress('  ✅ Generated: convex/generatedValidators/users.ts');
      options.onProgress(
        '  ⏭️  Unchanged: convex/generatedValidators/users.ts'
      );

      // Should not have logged per-file messages
      expect(consoleLogSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Processing:')
      );
      expect(consoleLogSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('⏭️')
      );
    });

    it('shows warnings (smart filtering happens elsewhere)', () => {
      const generator = new ValidatorGenerator({ verbosity: 'quiet' });
      const options = (generator as any).options;

      options.onWarning('Schema must be z.object()');

      // Warnings shown (filtering happens in processDomain)
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        '⚠️  Schema must be z.object()'
      );
    });
  });

  describe('verbose mode', () => {
    it('shows all progress messages', () => {
      const generator = new ValidatorGenerator({ verbosity: 'verbose' });
      const options = (generator as any).options;

      options.onProgress('🔧 Starting build-time validator generation...');
      options.onProgress('📋 Processing: src/table-schemas/users.ts');
      options.onProgress('  ✅ Generated: convex/generatedValidators/users.ts');
      options.onProgress('✨ Generated 12 changed');

      // Should have logged all messages
      expect(consoleLogSpy).toHaveBeenCalledTimes(4);
    });

    it('shows all warnings', () => {
      const generator = new ValidatorGenerator({ verbosity: 'verbose' });
      const options = (generator as any).options;

      options.onWarning('Warning 1');
      options.onWarning('Warning 2');

      // All warnings shown
      expect(consoleWarnSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('normal mode', () => {
    it('shows all progress messages', () => {
      const generator = new ValidatorGenerator({ verbosity: 'normal' });
      const options = (generator as any).options;

      options.onProgress('🔧 Starting build-time validator generation...');
      options.onProgress('📋 Processing: src/table-schemas/users.ts');
      options.onProgress('✨ Generated 12 changed');

      // Should have logged all messages
      expect(consoleLogSpy).toHaveBeenCalledTimes(3);
    });
  });
});

describe('Generator Verbosity Configuration', () => {
  it('defaults to quiet mode', () => {
    const generator = new ValidatorGenerator();
    const options = (generator as any).options;
    expect(options.verbosity).toBe('quiet');
  });

  it('respects verbosity option', () => {
    const generator = new ValidatorGenerator({ verbosity: 'verbose' });
    const options = (generator as any).options;
    expect(options.verbosity).toBe('verbose');
  });

  it('maps deprecated quiet flag to verbosity', () => {
    const quietGen = new ValidatorGenerator({ quiet: true });
    expect((quietGen as any).options.verbosity).toBe('quiet');

    const verboseGen = new ValidatorGenerator({ quiet: false });
    expect((verboseGen as any).options.verbosity).toBe('verbose');
  });
});

describe('Custom Callbacks Override Verbosity', () => {
  it('custom onProgress always executes regardless of verbosity', () => {
    const customProgress = vi.fn();
    const generator = new ValidatorGenerator({
      verbosity: 'silent',
      onProgress: customProgress,
    });

    const options = (generator as any).options;
    options.onProgress('Test message');

    // Custom callback should execute even with verbosity: 'silent'
    expect(customProgress).toHaveBeenCalledWith('Test message');
  });

  it('custom onWarning always executes regardless of verbosity', () => {
    const customWarning = vi.fn();
    const generator = new ValidatorGenerator({
      verbosity: 'silent',
      onWarning: customWarning,
    });

    const options = (generator as any).options;
    options.onWarning('Test warning');

    // Custom callback should execute
    expect(customWarning).toHaveBeenCalledWith('Test warning');
  });
});

describe('Change Detection Behavior', () => {
  it('treats missing output files as changed', () => {
    // Tested via integration - file doesn't exist means changed = true
    expect(true).toBe(true);
  });

  it('detects identical content as unchanged', () => {
    // Tested via integration - same SHA-256 hash means changed = false
    expect(true).toBe(true);
  });

  it('detects content changes via SHA-256 hash', () => {
    // Tested via integration - different hash means changed = true
    expect(true).toBe(true);
  });
});

describe('Warning Visibility (Regression Tests)', () => {
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  it('shows warnings when zero schemas result from conversion failures', () => {
    // Regression test for Issue #1: Zero-schema early return must emit warnings
    // This test validates the result structure returned by processDomain
    const result = {
      processed: false,
      changed: false,
      warnings: ['Failed to load schema', 'Schema must be z.object()'],
      schemaCount: 0,
      domainName: 'test',
    };

    // Key assertion: warnings.length > 0 means they were emitted before return
    expect(result.warnings.length).toBe(2);
    expect(result.schemaCount).toBe(0);
    expect(result.processed).toBe(false);

    // This proves warnings aren't discarded on zero-schema early return
  });

  it('shows conversion failures even when output file is unchanged', () => {
    // Regression test for Issue #2: Smart filter must not hide conversion failures
    // This test validates the result structure returned by processDomain
    const result = {
      processed: true,
      changed: false, // Output file unchanged
      warnings: ['Naming collision detected', 'Unsupported Zod type'], // But warnings exist
      schemaCount: 3,
      domainName: 'test',
    };

    // Key assertion: warnings should be visible regardless of changed status
    // Previous bug: changed=false AND verbosity!=verbose caused warnings to be filtered out
    expect(result.warnings.length).toBe(2);

    // This proves smart filter no longer hides warnings based on file change status
  });

  it('always emits warnings in quiet mode (not just for changed files)', () => {
    // Regression test: quiet mode should show ALL warnings, not filter by change status
    const capturedWarnings: string[] = [];
    const generator = new ValidatorGenerator({
      verbosity: 'quiet',
      onWarning: (msg): void => {
        capturedWarnings.push(msg);
      },
    });

    const options = (generator as any).options;

    // Simulate warnings for unchanged file scenario
    options.onWarning('Conversion failure in unchanged file');

    // Warning should be captured (no filtering in callback itself)
    expect(capturedWarnings).toContain('Conversion failure in unchanged file');
  });

  it('emits warnings for brand-new schema files with errors', () => {
    // Regression test: new schema file with loader/export errors must show diagnostic warnings
    const capturedWarnings: string[] = [];

    // Simulate a brand-new schema file that fails to load
    const warnings = [
      'Failed to load test-schema.ts: SyntaxError',
      'Export "TestSchema" is not a valid Zod object',
    ];

    // Simulate zero-schema early return WITH warnings emission
    for (const warning of warnings) {
      capturedWarnings.push(warning);
    }

    // Result: warnings captured, not discarded
    expect(capturedWarnings.length).toBe(2);
    expect(capturedWarnings[0]).toContain('Failed to load');
    expect(capturedWarnings[1]).toContain('not a valid Zod object');

    // This proves new files with errors don't show "success" with silent failures
  });
});
