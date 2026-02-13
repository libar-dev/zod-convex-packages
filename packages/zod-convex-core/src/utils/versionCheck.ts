/**
 * Zod Version Compatibility Check
 *
 * This package is designed for Zod v4.x. Using with v3 or other versions
 * may cause unexpected behavior or TypeScript errors.
 *
 * @module versionCheck
 *
 * @remarks
 * Design Principles:
 * - Non-blocking: Warnings only, never throws errors
 * - Run-once: Check executes once per process
 * - Actionable: Clear upgrade path in warning message
 * - Non-intrusive: Doesn't affect package functionality
 *
 * Version Detection Strategy:
 * 1. Check for z.version (Zod v4.1.0+)
 * 2. Check for ZodFirstPartyTypeKind enum (v3 indicator)
 * 3. Fallback to generic warning if unable to detect
 *
 * @packageDocumentation
 */

import { z } from 'zod';

/**
 * Track whether version check has been performed.
 *
 * Ensures we only warn once per process, avoiding noise in console output.
 */
let versionChecked = false;

/**
 * Version reader function type.
 *
 * @returns Zod version string or undefined if unable to detect
 *
 * @internal
 */
export type VersionReader = () => string | undefined;

/**
 * Default version reader that attempts to read from zod/package.json.
 *
 * @internal
 */
let versionReader: VersionReader = () => {
  try {
    // @architectural-directive: runtime-environment-detection
    // Use CJS require only if available; otherwise fall back to API detection.
    // In pure ESM environments, require may not be defined as a global.
    // Requires dynamic CommonJS import for version detection in hybrid module systems.
    if (typeof require !== 'undefined') {
      const zodPkg = require('zod/package.json');
      return zodPkg?.version as string | undefined;
    }
  } catch {
    // package.json not accessible (maybe bundled) - continue to fallback
  }
  return undefined;
};

/**
 * Minimum supported Zod version.
 *
 * @remarks
 * This package requires Zod v4.1.0+ for:
 * - Stable internal API surface
 * - Consistent type inference
 * - Better error messages
 */
const MIN_SUPPORTED_VERSION = '4.1.0';

/**
 * Check Zod version compatibility and emit warnings for incompatible versions.
 *
 * @remarks
 * This function runs automatically on module load via side effect at bottom of file.
 * It can also be called manually for testing purposes.
 *
 * Detection Strategy:
 * 1. Try to read version from zod/package.json (most reliable)
 * 2. Fallback to checking for v4-specific API (ZodISODateTime, ZodISODate)
 * 3. Fallback to generic warning if unable to detect
 *
 * Note: Zod v4.1.x does NOT export a .version property on the z object,
 * so we must use package.json or API surface detection.
 *
 * @returns void - Side effect only (console warnings)
 *
 * @example Version Detection
 * ```typescript
 * // Zod v4.1.0+
 * const pkg = require('zod/package.json');
 * console.log(pkg.version); // "4.1.11"
 *
 * // Zod v4 has new ISO types
 * import { z } from 'zod';
 * console.log('ZodISODateTime' in z); // true (v4+)
 * ```
 *
 * @internal
 * This is primarily for internal use. Users don't need to call this directly.
 */
export function checkZodVersion(): void {
  // Skip if environment variable set (useful for CI/tests)
  if (
    typeof process !== 'undefined' &&
    process.env?.ZOD_CONVEX_SKIP_VERSION_CHECK
  ) {
    const skipValue = process.env.ZOD_CONVEX_SKIP_VERSION_CHECK;
    if (skipValue === 'true' || skipValue === '1') {
      return;
    }
  }

  // Skip if already checked
  if (versionChecked) return;
  versionChecked = true;

  // Strategy 1: Try to read package.json (most reliable)
  const zodVersion = versionReader();

  if (zodVersion) {
    // We have a version string - check if it meets minimum version requirement
    if (!isAtLeastVersion(zodVersion, MIN_SUPPORTED_VERSION)) {
      console.warn(
        `[zod-convex-core] Warning: Detected Zod ${zodVersion}. ` +
          `This package requires Zod v${MIN_SUPPORTED_VERSION}+. ` +
          'Please upgrade: npm install zod@^4.1.0'
      );
      return;
    }
    // Version is compatible and meets minimum - no warning needed
    return;
  }

  // Strategy 2: Check for v4-specific API surface
  // Zod v4 introduced ZodISODateTime and ZodISODate types
  const hasV4API = 'ZodISODateTime' in z || 'ZodISODate' in z;

  if (hasV4API) {
    // Looks like v4 - no warning needed
    return;
  }

  // Strategy 3: Unable to detect version - emit generic warning (development only)
  if (
    typeof process !== 'undefined' &&
    process.env?.NODE_ENV !== 'production'
  ) {
    console.warn(
      '[zod-convex-core] Warning: Unable to detect Zod version. ' +
        `This package is designed for Zod v${MIN_SUPPORTED_VERSION}+. ` +
        'If you experience issues, ensure you have Zod v4 installed.'
    );
  }
}

/**
 * Compare two semantic version strings to check if actual >= minimum.
 *
 * @param actual - Actual version string (e.g., "4.1.11")
 * @param minimum - Minimum required version string (e.g., "4.1.0")
 * @returns true if actual version meets or exceeds minimum, false otherwise
 *
 * @remarks
 * Minimal semver comparator without external dependencies:
 * - Parses X.Y.Z format (ignores pre-release tags and build metadata)
 * - Compares numerically: major → minor → patch
 * - Missing parts default to 0
 * - Returns false for invalid version strings
 *
 * This is sufficient for our needs and avoids pulling in a full semver library.
 *
 * @example
 * ```typescript
 * isAtLeastVersion('4.1.0', '4.1.0');   // true (equal)
 * isAtLeastVersion('4.1.11', '4.1.0');  // true (patch higher)
 * isAtLeastVersion('4.0.9', '4.1.0');   // false (minor lower)
 * isAtLeastVersion('5.0.0', '4.1.0');   // true (major higher)
 * isAtLeastVersion('invalid', '4.1.0'); // false
 * ```
 *
 * @internal
 */
function isAtLeastVersion(actual: string, minimum: string): boolean {
  /**
   * Parse semantic version string into [major, minor, patch] tuple.
   * Returns undefined if version string is invalid.
   */
  const parseVersion = (
    version: string
  ): readonly [number, number, number] | undefined => {
    // Match X.Y.Z at start of string (ignores pre-release/build metadata)
    const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!match) return undefined;

    return [Number(match[1]), Number(match[2]), Number(match[3])] as const;
  };

  const actualParts = parseVersion(actual);
  const minimumParts = parseVersion(minimum);

  // Invalid version strings
  if (!actualParts || !minimumParts) return false;

  // Compare major.minor.patch lexicographically
  if (actualParts[0] !== minimumParts[0]) {
    return actualParts[0] > minimumParts[0];
  }
  if (actualParts[1] !== minimumParts[1]) {
    return actualParts[1] > minimumParts[1];
  }
  return actualParts[2] >= minimumParts[2];
}

/**
 * Set a custom version reader for testing purposes.
 *
 * @param reader - Custom version reader function
 *
 * @remarks
 * This allows test suites to inject mock version strings without relying
 * on module mocking, which doesn't work for CommonJS require() calls.
 *
 * @example Testing with Mock Version
 * ```typescript
 * import { setVersionReader, resetVersionCheck, checkZodVersion } from './versionCheck';
 *
 * it('warns for old Zod version', () => {
 *   setVersionReader(() => '3.22.4');  // Mock old version
 *   resetVersionCheck();
 *   checkZodVersion();
 *   expect(consoleWarnSpy).toHaveBeenCalled();
 *
 *   setVersionReader(() => undefined);  // Restore default behavior
 * });
 * ```
 *
 * @internal
 */
export function setVersionReader(reader: VersionReader): void {
  versionReader = reader;
}

/**
 * Reset version check flag for testing purposes.
 *
 * @remarks
 * This allows test suites to verify version check behavior by resetting
 * the internal flag between test cases.
 *
 * @example Testing Version Check
 * ```typescript
 * import { resetVersionCheck, checkZodVersion } from './versionCheck';
 *
 * it('warns once per process', () => {
 *   resetVersionCheck();
 *   checkZodVersion(); // Performs check
 *   checkZodVersion(); // Skipped (already checked)
 * });
 * ```
 *
 * @internal
 */
export function resetVersionCheck(): void {
  versionChecked = false;
}

/**
 * Get current version check state for testing.
 *
 * @returns true if version check has been performed, false otherwise
 *
 * @remarks
 * Useful for testing to verify check has run.
 *
 * @internal
 */
export function hasVersionCheckRun(): boolean {
  return versionChecked;
}

// ============================================================================
// Side Effect: Run version check on module load
// ============================================================================

/**
 * Run version check automatically when module is imported.
 *
 * @remarks
 * This ensures users get immediate feedback about version compatibility
 * when they first import the package, rather than waiting for runtime errors.
 *
 * The check is non-blocking and only emits warnings, so it doesn't interfere
 * with package functionality.
 */
checkZodVersion();
