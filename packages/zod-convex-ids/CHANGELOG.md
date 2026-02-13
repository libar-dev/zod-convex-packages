# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-12-22

### Added

- Initial release of `@libar-dev/zod-convex-ids`
- `zid()` - Type-safe Convex ID validator using Zod v4 `.brand()`
- `createIdValidators()` - Factory for generating typed ID validators from table mappings
- `registryHelpers` - Metadata introspection utilities for tooling integration
- Type utilities: `Zid<T>`, `IdValidators<T>`
- Full TypeScript support with const generics for type preservation
- WeakMap-based metadata registry for memory-efficient introspection
- Integration with `@libar-dev/zod-convex-gen` for build-time validator generation
- Comprehensive test suite with 100+ test cases
