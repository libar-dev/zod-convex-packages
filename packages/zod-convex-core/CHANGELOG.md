# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-12-22

### Added

- Initial release of `@libar-dev/zod-convex-core`
- `zodToConvex()` - Convert Zod schemas to Convex validators
- `zodToConvexFields()` - Convert Zod object schemas to field definitions
- Extensible codec registry with `registerBaseCodec()`
- Depth protection with configurable limits (guards against TS structural depth errors)
- Native Zod v4 support using `.brand()`, `.unwrap()`, and modern APIs
- Enhanced optional/nullable handling with proper semantic distinction
- Integration with `@libar-dev/zod-convex-ids` for type-safe ID support
- Support for all Zod types: primitives, objects, arrays, unions, literals, enums, tuples
- Full TypeScript support with const generics
- Comprehensive test suite

### Attribution

Core conversion system based on [zodvex](https://github.com/panzacoder/zodvex) by Jake Hebert.
