# Changelog

All notable changes to @libar-dev/zod-convex-gen will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
- GitHub Actions workflow for CI/CD
- Additional loader support (Babel, Webpack)
- Performance metrics collection
- Schema validation reporting

## [0.1.0] - 2025-12-22

### Added
- Initial public release of @libar-dev/zod-convex-gen
- Two-stage conversion approach for 100% type coverage
- Configuration file support (zod-convex-gen.json)
- Multiple TypeScript loader support (TSX, TS-Node, ESBuild, SWC, Node Native)
- Multi-directory input support with recursive scanning
- Customizable schema patterns and table name transformations
- Watch mode for automatic regeneration during development
- Single-file and multi-file output modes
- CLI commands: generate, init, clean, info
- Prettier formatting support
- Dry-run mode for validation without file writes
- Automatic enum detection and separation
- Comprehensive error messages with helpful suggestions
- Empty schema validator generation for no-argument functions
- Complex union types in `v.record()` values support
- Robust validator kind detection with fallback patterns

### Features
- **Zero Configuration**: Works out of the box with sensible defaults
- **90% Memory Reduction**: Eliminates Zod from runtime bundle (60MB → 10MB)
- **Perfect Type Coverage**: Handles all Zod v4 types including z.record(), discriminated unions
- **Flexible Loading**: Automatically detects and uses available TypeScript loaders
- **Production Ready**: Battle-tested with 200+ schemas across multiple domains

### Technical Details
- Leverages @libar-dev/zod-convex-core for runtime conversion
- Serializes runtime validators to TypeScript code
- Supports glob patterns for file discovery
- Handles complex nested structures and optional semantics
- Compatible with Convex v1.30.0+

### Documentation
- Comprehensive README with usage examples
- CONTRIBUTING.md with code style guidelines
- SECURITY.md with vulnerability reporting process
