# API Reference

## Core Classes

### ValidatorGenerator

Main generator class for converting Zod schemas to Convex validators.

```typescript
import { ValidatorGenerator } from '@libar-dev/zod-convex-gen';

const generator = new ValidatorGenerator(options);
await generator.generate();
```

#### Constructor Options

```typescript
interface GeneratorOptions {
  input: string | string[];
  output: string;
  schemaPattern?: string;
  tableNameTransform?: TableNameTransform;
  format?: boolean;
  outputMode?: 'multiple' | 'single';
  preserveDirectoryStructure?: boolean;
  maxInlineDepth?: number;
  extractUnions?: boolean;
  minFieldsForExtraction?: number;
  includeTimestamp?: boolean;
  exclude?: string[];
  loader?: LoaderType;
  verbosity?: VerbosityLevel;
  dryRun?: boolean;
  onProgress?: (message: string) => void;
  onWarning?: (message: string) => void;
}
```

#### Methods

##### `generate(): Promise<void>`

Runs the full generation pipeline:
1. Discovers schema files
2. Loads and validates schemas
3. Converts to Convex validators
4. Serializes to TypeScript
5. Writes output files
6. Cleans stale files

## Configuration Functions

### loadConfig

Loads and merges configuration from file and CLI options.

```typescript
import { loadConfig } from '@libar-dev/zod-convex-gen';

const config = await loadConfig(
  cliOverrides,   // Partial<GeneratorConfig>
  configFilePath  // string | undefined
);
```

### generateSampleConfig

Creates a sample configuration file.

```typescript
import { generateSampleConfig } from '@libar-dev/zod-convex-gen';

await generateSampleConfig('./zod-convex-gen.json');
```

### DEFAULT_CONFIG

Default configuration values.

```typescript
import { DEFAULT_CONFIG } from '@libar-dev/zod-convex-gen';

console.log(DEFAULT_CONFIG);
// {
//   input: 'src/table-schemas',
//   output: 'convex/generatedValidators',
//   schemaPattern: '*TableSchema',
//   tableNameTransform: 'camelCase',
//   format: true,
//   ...
// }
```

## Serialization Functions

### serializeValidator

Converts a Convex validator to TypeScript code string.

```typescript
import { serializeValidator } from '@libar-dev/zod-convex-gen';

const code = serializeValidator(validator, options);
// Returns: 'v.object({ name: v.string() })'
```

#### Options

```typescript
interface SerializerOptions {
  indentLevel?: number;
  useNewlines?: boolean;
}
```

### serializeWithExtraction

Serializes with automatic extraction of deeply nested structures.

```typescript
import { serializeWithExtraction } from '@libar-dev/zod-convex-gen';

const result = serializeWithExtraction(validator, {
  maxInlineDepth: 2,
  extractUnions: true,
  baseName: 'user',
});

// result.code - main validator code
// result.extractions - extracted nested validators
```

### serializeValidatorMap

Serializes an object of validators.

```typescript
import { serializeValidatorMap } from '@libar-dev/zod-convex-gen';

const code = serializeValidatorMap({
  name: v.string(),
  age: v.number(),
});
// Returns: '{ name: v.string(), age: v.number() }'
```

## Extraction Types

### ExtractionContext

Context for tracking extracted validators.

```typescript
import { createExtractionContext } from '@libar-dev/zod-convex-gen';

const ctx = createExtractionContext({
  maxInlineDepth: 2,
  extractUnions: true,
  baseName: 'schema',
});
```

### shouldExtract

Determines if a validator should be extracted.

```typescript
import { shouldExtract } from '@libar-dev/zod-convex-gen';

const extract = shouldExtract(validator, depth, options);
// Returns: boolean
```

## Branded Types

Type-safe branded types for compile-time safety.

```typescript
import {
  TableName,
  SchemaName,
  DomainName,
  FilePath,
  AbsolutePath,
  RelativePath,
  ValidatorKind,
  asTableName,
  asSchemaName,
  asDomainName,
  asFilePath,
  asAbsolutePath,
  asRelativePath,
} from '@libar-dev/zod-convex-gen';

const tableName: TableName = asTableName('users');
const path: AbsolutePath = asAbsolutePath('/src/schemas/users.ts');
```

### Type Guards

```typescript
import { isPrimitiveKind, isCompositeKind } from '@libar-dev/zod-convex-gen';

isPrimitiveKind('string');  // true
isPrimitiveKind('object');  // false
isCompositeKind('object');  // true
isCompositeKind('string');  // false
```

## Configuration Types

### GeneratorConfig

Full configuration schema (Zod-validated).

```typescript
import { GeneratorConfigSchema } from '@libar-dev/zod-convex-gen';
import type { GeneratorConfig } from '@libar-dev/zod-convex-gen';

const config: GeneratorConfig = {
  input: 'src/schemas',
  output: 'convex/validators',
  // ...
};

// Validate at runtime
GeneratorConfigSchema.parse(config);
```

### VerbosityLevel

```typescript
type VerbosityLevel = 'silent' | 'quiet' | 'normal' | 'verbose';
```

### TableNameTransform

```typescript
type TableNameTransform =
  | 'camelCase'
  | 'kebab-case'
  | 'snake_case'
  | 'none'
  | ((name: string) => string);
```

### OutputMode

```typescript
type OutputMode = 'multiple' | 'single';
```

### LoaderType

```typescript
type LoaderType = 'tsx' | 'ts-node' | 'esbuild' | 'swc' | 'node-native';
```

## CLI Types

### CliOptions

Options parsed from command-line arguments.

```typescript
import type { CliOptions } from '@libar-dev/zod-convex-gen';

const options: CliOptions = {
  input: ['src/schemas'],
  output: 'convex/validators',
  watch: true,
  verbose: false,
};
```

## Version

```typescript
import { VERSION } from '@libar-dev/zod-convex-gen';

console.log(VERSION);  // '1.0.0'
```
