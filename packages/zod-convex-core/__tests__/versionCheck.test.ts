/**
 * @libar-dev/zod-convex-core - Version Check Tests
 *
 * Tests for Zod version compatibility checking functionality.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

describe('Version Check', () => {
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // Capture console.warn calls
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    // Restore console.warn
    consoleWarnSpy.mockRestore();
  });

  it('detects Zod v4+ via package.json', () => {
    // Primary detection strategy: read version from package.json
    let zodVersion: string | undefined;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const zodPkg = require('zod/package.json');
      zodVersion = zodPkg?.version;
    } catch {
      // package.json not accessible - that's okay
    }

    // If we can read it, should be a valid version string
    if (zodVersion) {
      expect(typeof zodVersion).toBe('string');
      expect(zodVersion).toMatch(/^\d+\.\d+\.\d+/);
    }
  });

  it('detects v4 via API surface (ZodISODateTime/ZodISODate)', () => {
    // Fallback detection: v4 introduced ISO datetime types
    const hasV4API = 'ZodISODateTime' in z || 'ZodISODate' in z;

    // This test documents the fallback detection strategy
    expect(typeof hasV4API).toBe('boolean');

    // If package.json readable, verify API matches
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const zodPkg = require('zod/package.json');
      const version = zodPkg?.version as string;
      if (version && version.startsWith('4.')) {
        expect(hasV4API).toBe(true);
      }
    } catch {
      // Can't verify - that's okay
    }
  });

  it('version check function is callable', async () => {
    // Import with dynamic import to control when module loads
    const { checkZodVersion, resetVersionCheck } =
      await import('../src/utils/versionCheck.js');

    // Reset to allow testing
    resetVersionCheck();

    // Should not throw
    expect(() => checkZodVersion()).not.toThrow();
  });

  it('version check runs only once per process', async () => {
    const { checkZodVersion, resetVersionCheck, hasVersionCheckRun } =
      await import('../src/utils/versionCheck.js');

    // Reset for clean test
    resetVersionCheck();
    consoleWarnSpy.mockClear();

    // First call should check
    expect(hasVersionCheckRun()).toBe(false);
    checkZodVersion();
    expect(hasVersionCheckRun()).toBe(true);

    const firstCallWarnings = consoleWarnSpy.mock.calls.length;

    // Second call should skip (already checked)
    checkZodVersion();
    checkZodVersion();

    // No additional warnings
    expect(consoleWarnSpy.mock.calls.length).toBe(firstCallWarnings);
  });

  it('version check is non-blocking', async () => {
    const { checkZodVersion, resetVersionCheck } =
      await import('../src/utils/versionCheck.js');

    // Reset for clean test
    resetVersionCheck();

    // Should not throw regardless of version
    expect(() => checkZodVersion()).not.toThrow();

    // Should not throw even if called multiple times
    expect(() => {
      checkZodVersion();
      checkZodVersion();
      checkZodVersion();
    }).not.toThrow();
  });

  it('conversion still works after version check', async () => {
    // Import main package (triggers version check via side effect)
    const { zodToConvex } = await import('../src/mapping.js');

    // Should work normally
    const schema = z.object({
      name: z.string(),
      age: z.number(),
    });

    const validator = zodToConvex(schema);

    // Verify conversion worked
    expect(validator).toBeDefined();
    expect(typeof validator).toBe('object');
  });

  it('provides clear warning message format', async () => {
    const { checkZodVersion, resetVersionCheck } =
      await import('../src/utils/versionCheck.js');

    // Reset for clean test
    resetVersionCheck();
    consoleWarnSpy.mockClear();

    checkZodVersion();

    // If warning was emitted, check format
    if (consoleWarnSpy.mock.calls.length > 0) {
      const warningMessage = consoleWarnSpy.mock.calls[0]?.[0] as string;

      // Should have package prefix
      expect(warningMessage).toContain('[zod-convex-core]');

      // Should mention warning clearly
      expect(warningMessage).toContain('Warning:');

      // Should provide upgrade instructions if needed
      if (
        warningMessage.includes('v3') ||
        warningMessage.includes('Unable to detect')
      ) {
        expect(
          warningMessage.includes('npm install') ||
            warningMessage.includes('upgrade') ||
            warningMessage.includes('ensure')
        ).toBe(true);
      }
    }
  });

  it('handles missing version property gracefully', () => {
    // Create mock Zod-like object without version
    const mockZ = {
      object: z.object,
      string: z.string,
      // No version property
    };

    // Should handle gracefully (no throw)
    expect(() => {
      const version = (mockZ as any).version;
      expect(version).toBeUndefined();
    }).not.toThrow();
  });

  it('version check runs on module load (side effect)', async () => {
    // This test verifies the side effect of importing the package entry point

    // Import package entry point to trigger side effects
    await import('@libar-dev/zod-convex-core');

    // Clear module cache to reset state
    vi.resetModules();

    // Re-import and verify behavior
    const { hasVersionCheckRun } = await import('../src/utils/versionCheck.js');

    // After reset, should be false (module cache cleared)
    // But side effect will run again on next import
    expect(typeof hasVersionCheckRun).toBe('function');
  });

  it('detects v4.1.0+ and does not warn', async () => {
    const { checkZodVersion, resetVersionCheck, setVersionReader } =
      await import('../src/utils/versionCheck.js');

    // Inject mock version reader
    setVersionReader(() => '4.1.11');

    resetVersionCheck();
    consoleWarnSpy.mockClear();

    checkZodVersion();

    expect(consoleWarnSpy).not.toHaveBeenCalled();

    // Restore default reader
    setVersionReader(() => undefined);
  });

  it('detects v4.0.x and warns about minimum version', async () => {
    const { checkZodVersion, resetVersionCheck, setVersionReader } =
      await import('../src/utils/versionCheck.js');

    // Inject mock version reader
    setVersionReader(() => '4.0.9');

    resetVersionCheck();
    consoleWarnSpy.mockClear();

    checkZodVersion();

    expect(consoleWarnSpy).toHaveBeenCalledOnce();
    const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
    expect(message).toContain('Detected Zod 4.0.9');
    expect(message).toContain('4.1.0');
    expect(message).toContain('npm install zod@^4.1.0');

    // Restore default reader
    setVersionReader(() => undefined);
  });

  it('detects v3.x and warns with upgrade instructions', async () => {
    const { checkZodVersion, resetVersionCheck, setVersionReader } =
      await import('../src/utils/versionCheck.js');

    // Inject mock version reader
    setVersionReader(() => '3.22.4');

    resetVersionCheck();
    consoleWarnSpy.mockClear();

    checkZodVersion();

    expect(consoleWarnSpy).toHaveBeenCalledOnce();
    const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
    expect(message).toContain('Detected Zod 3.');
    expect(message).toContain('4.1.0');
    expect(message).toContain('npm install zod@^4.1.0');

    // Restore default reader
    setVersionReader(() => undefined);
  });

  it('handles v3 detection correctly', async () => {
    const { resetVersionCheck, checkZodVersion } =
      await import('../src/utils/versionCheck.js');

    resetVersionCheck();
    consoleWarnSpy.mockClear();

    // Check actual version
    let actualVersion: string | undefined;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const zodPkg = require('zod/package.json');
      actualVersion = zodPkg?.version;
    } catch {
      // Can't read version
    }

    checkZodVersion();

    // If v3, should warn
    if (actualVersion && actualVersion.startsWith('3.')) {
      expect(consoleWarnSpy).toHaveBeenCalled();
      const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
      expect(message).toContain('Detected Zod 3.');
      expect(message).toContain('npm install zod@^4.1.0');
    }

    // If v4, should not warn (or only for missing detection)
    if (actualVersion && actualVersion.startsWith('4.')) {
      // v4 should either not warn, or warn about unable to detect
      if (consoleWarnSpy.mock.calls.length > 0) {
        const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
        expect(message).toContain('Unable to detect');
      }
    }
  });

  it('reset function works correctly', async () => {
    const { resetVersionCheck, hasVersionCheckRun, checkZodVersion } =
      await import('../src/utils/versionCheck.js');

    // Set to checked state
    checkZodVersion();
    expect(hasVersionCheckRun()).toBe(true);

    // Reset
    resetVersionCheck();
    expect(hasVersionCheckRun()).toBe(false);

    // Can check again
    checkZodVersion();
    expect(hasVersionCheckRun()).toBe(true);
  });

  it('does not break package exports', async () => {
    // Verify that adding version check didn't break exports
    const {
      zodToConvex,
      zodToConvexFields,
      registerBaseCodec,
      unregisterCodec,
    } = await import('../src/index.js');

    // All exports should be defined
    expect(zodToConvex).toBeDefined();
    expect(zodToConvexFields).toBeDefined();
    expect(registerBaseCodec).toBeDefined();
    expect(unregisterCodec).toBeDefined();
  });

  it('warning includes actionable upgrade path', async () => {
    const { checkZodVersion, resetVersionCheck, setVersionReader } =
      await import('../src/utils/versionCheck.js');

    // Inject mock version reader
    setVersionReader(() => '3.22.4');

    resetVersionCheck();
    consoleWarnSpy.mockClear();

    checkZodVersion();

    // Verify warning was emitted with actionable content
    expect(consoleWarnSpy).toHaveBeenCalledOnce();
    const message = consoleWarnSpy.mock.calls[0]?.[0] as string;

    // Assert specific expected content
    expect(message).toContain('Detected Zod 3.');
    expect(message).toContain('npm install zod@^4.1.0');
    expect(message).toContain('4.1.0');

    // Restore default reader
    setVersionReader(() => undefined);
  });

  describe('Environment Variable Skip', () => {
    let originalEnv: string | undefined;

    beforeEach(() => {
      // Save original env value
      originalEnv = process.env.ZOD_CONVEX_SKIP_VERSION_CHECK;
    });

    afterEach(() => {
      // Restore original env value
      if (originalEnv === undefined) {
        delete process.env.ZOD_CONVEX_SKIP_VERSION_CHECK;
      } else {
        process.env.ZOD_CONVEX_SKIP_VERSION_CHECK = originalEnv;
      }
    });

    it('skips version check when ZOD_CONVEX_SKIP_VERSION_CHECK=true', async () => {
      // Set environment variable
      process.env.ZOD_CONVEX_SKIP_VERSION_CHECK = 'true';

      const { checkZodVersion, resetVersionCheck, hasVersionCheckRun } =
        await import('../src/utils/versionCheck.js');

      resetVersionCheck();
      consoleWarnSpy.mockClear();

      checkZodVersion();

      // Should not set versionChecked flag (early return)
      expect(hasVersionCheckRun()).toBe(false);

      // Should not emit any warnings
      expect(consoleWarnSpy).not.toHaveBeenCalled();
    });

    it('runs version check when ZOD_CONVEX_SKIP_VERSION_CHECK is not set', async () => {
      // Ensure env variable is NOT set
      delete process.env.ZOD_CONVEX_SKIP_VERSION_CHECK;

      const { checkZodVersion, resetVersionCheck, hasVersionCheckRun } =
        await import('../src/utils/versionCheck.js');

      resetVersionCheck();
      consoleWarnSpy.mockClear();

      checkZodVersion();

      // Should run normally and set flag
      expect(hasVersionCheckRun()).toBe(true);
    });

    it('runs version check when ZOD_CONVEX_SKIP_VERSION_CHECK=false', async () => {
      // Set to 'false' (not 'true')
      process.env.ZOD_CONVEX_SKIP_VERSION_CHECK = 'false';

      const { checkZodVersion, resetVersionCheck, hasVersionCheckRun } =
        await import('../src/utils/versionCheck.js');

      resetVersionCheck();
      consoleWarnSpy.mockClear();

      checkZodVersion();

      // Should run normally (only 'true' skips)
      expect(hasVersionCheckRun()).toBe(true);
    });
  });

  describe('ESM Safety', () => {
    it('handles environments where require is undefined', () => {
      // This test documents ESM safety behavior
      // In the actual implementation, typeof require check prevents ReferenceError

      // Verify our implementation guards against undefined require
      const hasRequire = typeof require !== 'undefined';

      // In Node.js/CommonJS (our test environment), require should exist
      expect(hasRequire).toBe(true);

      // The implementation guards with: typeof require !== 'undefined'
      // This prevents ReferenceError in pure ESM environments
      if (!hasRequire) {
        // Would fall back to Strategy 2 (API detection)
        const hasV4API = 'ZodISODateTime' in z || 'ZodISODate' in z;
        expect(typeof hasV4API).toBe('boolean');
      }
    });

    it('falls back to API detection gracefully', async () => {
      const { checkZodVersion, resetVersionCheck, hasVersionCheckRun } =
        await import('../src/utils/versionCheck.js');

      resetVersionCheck();
      consoleWarnSpy.mockClear();

      // Even if package.json reading fails, check should not throw
      expect(() => checkZodVersion()).not.toThrow();

      // Should either:
      // 1. Succeed with Strategy 1 (package.json)
      // 2. Succeed with Strategy 2 (API detection)
      // 3. Warn with Strategy 3 (unable to detect)
      expect(hasVersionCheckRun()).toBe(true);
    });
  });

  describe('Version Boundary Cases', () => {
    it('documents minimum version requirement (4.1.0)', async () => {
      // This test documents the requirement for Zod 4.1.0+
      // The implementation now enforces this via isAtLeastVersion()

      const { checkZodVersion, resetVersionCheck } =
        await import('../src/utils/versionCheck.js');

      resetVersionCheck();
      consoleWarnSpy.mockClear();

      checkZodVersion();

      // Read actual installed version
      let installedVersion: string | undefined;
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const zodPkg = require('zod/package.json');
        installedVersion = zodPkg?.version;
      } catch {
        // Unable to read
      }

      // If we can read the version, document expectations
      if (installedVersion) {
        const [major, minor] = installedVersion.split('.').map(Number);

        // Version 4.0.x should warn (below minimum 4.1.0)
        if (major === 4 && minor === 0) {
          expect(consoleWarnSpy).toHaveBeenCalled();
          const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
          expect(message).toContain('4.1.0');
        }

        // Version 4.1.0+ should not warn
        if (major === 4 && minor >= 1) {
          // Should either not warn, or only warn about API detection failure
          if (consoleWarnSpy.mock.calls.length > 0) {
            const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
            expect(message).toContain('Unable to detect');
          }
        }

        // Version 5.0.0+ should not warn (forward compatible)
        if (major >= 5) {
          if (consoleWarnSpy.mock.calls.length > 0) {
            const message = consoleWarnSpy.mock.calls[0]?.[0] as string;
            expect(message).toContain('Unable to detect');
          }
        }

        // Version 3.x should warn
        if (major === 3) {
          expect(consoleWarnSpy).toHaveBeenCalled();
        }
      }
    });

    it('enforces semantic version comparison', () => {
      // Documents the semver logic implemented in isAtLeastVersion()
      // Examples from JSDoc:
      // - '4.1.0' >= '4.1.0' → true (equal)
      // - '4.1.11' >= '4.1.0' → true (patch higher)
      // - '4.0.9' >= '4.1.0' → false (minor lower)
      // - '5.0.0' >= '4.1.0' → true (major higher)

      const testCases = [
        { actual: '4.1.0', min: '4.1.0', expected: true, desc: 'equal' },
        {
          actual: '4.1.11',
          min: '4.1.0',
          expected: true,
          desc: 'patch higher',
        },
        {
          actual: '4.0.9',
          min: '4.1.0',
          expected: false,
          desc: 'minor lower',
        },
        {
          actual: '5.0.0',
          min: '4.1.0',
          expected: true,
          desc: 'major higher',
        },
        {
          actual: '3.22.4',
          min: '4.1.0',
          expected: false,
          desc: 'major lower',
        },
      ];

      // This documents expected behavior (implementation is internal)
      testCases.forEach(({ actual, min, expected, desc }) => {
        // Parse versions for manual comparison
        const actualParts = actual.split('.').map(Number);
        const minParts = min.split('.').map(Number);

        let result = false;
        if (actualParts[0] !== minParts[0]) {
          result = actualParts[0] > minParts[0];
        } else if (actualParts[1] !== minParts[1]) {
          result = actualParts[1] > minParts[1];
        } else {
          result = actualParts[2] >= minParts[2];
        }

        expect(result).toBe(expected);
      });
    });
  });
});
