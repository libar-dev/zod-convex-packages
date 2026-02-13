/**
 * @libar-dev/zod-convex-core - Branded Types
 *
 * Branded type system for nominal typing and compile-time safety.
 * Prevents accidental mixing of semantically different string/number values.
 *
 * Brands are compile-time only and have zero runtime cost - they're erased
 * during TypeScript compilation.
 *
 * @example Preventing String Mixing
 * ```typescript
 * const codecId: CodecId = asCodecId('date-codec');
 * const path: ValidatorPath = asValidatorPath('user.email');
 *
 * // Type error - prevents accidental mixing
 * const wrong: CodecId = path; // ❌ Compile error
 * ```
 *
 * @module types/branded
 * @public
 */

/**
 * Unique identifier for registered codecs.
 *
 * Branded type ensures codec IDs cannot be accidentally mixed with
 * other string values like validator paths or field names.
 *
 * @example Codec Registration
 * ```typescript
 * const codecId = registerBaseCodec(dateCodec, 'date-codec');
 * // codecId type: CodecId
 *
 * // Later: unregister by ID
 * unregisterCodec(codecId);
 * ```
 */
export type CodecId = string & { __brand: 'CodecId' };

/**
 * Type-safe path through nested validator structure.
 *
 * Used in error messages and warnings to precisely locate validation
 * issues within complex nested schemas.
 *
 * @example Error Location Tracking
 * ```typescript
 * const path = asValidatorPath('user.address.zipCode');
 * emitWarning({
 *   type: 'unsupported_type',
 *   location: path,
 *   message: '...'
 * });
 * ```
 */
export type ValidatorPath = string & { __brand: 'ValidatorPath' };

/**
 * Schema recursion depth counter for depth limit protection.
 *
 * Tracks how deep the conversion has recursed into nested schemas.
 * Used to prevent stack overflow and TypeScript structural depth errors.
 *
 * @example Depth Tracking
 * ```typescript
 * const currentDepth = asSchemaDepth(5);
 * if (currentDepth >= maxDepth) {
 *   // Short-circuit conversion
 * }
 * ```
 */
export type SchemaDepth = number & { __brand: 'SchemaDepth' };

/**
 * Create a branded CodecId from a string.
 *
 * Runtime identity function - only affects compile-time type checking.
 * Use this helper instead of type assertions for consistency.
 *
 * @param id - Codec identifier string
 * @returns Branded CodecId type
 *
 * @example Codec Registration
 * ```typescript
 * const dateCodecId = asCodecId('date-codec');
 * const bigintCodecId = asCodecId('bigint-codec');
 * ```
 *
 * @public
 */
export const asCodecId = (id: string): CodecId => id as CodecId;

/**
 * Create a branded ValidatorPath from a string.
 *
 * Runtime identity function - only affects compile-time type checking.
 * Use for error message paths and location tracking.
 *
 * @param path - Dot-notation path string (e.g., 'user.email')
 * @returns Branded ValidatorPath type
 *
 * @example Path Creation
 * ```typescript
 * const fieldPath = asValidatorPath('user.preferences.theme');
 * const arrayPath = asValidatorPath('items[0].name');
 * ```
 *
 * @public
 */
export const asValidatorPath = (path: string): ValidatorPath =>
  path as ValidatorPath;

/**
 * Create a branded SchemaDepth from a number.
 *
 * Runtime identity function - only affects compile-time type checking.
 * Use for depth limit tracking and warnings.
 *
 * @param depth - Recursion depth counter
 * @returns Branded SchemaDepth type
 *
 * @example Depth Tracking
 * ```typescript
 * let depth = asSchemaDepth(0);
 * function convert(schema: z.ZodType, currentDepth: SchemaDepth) {
 *   const nextDepth = asSchemaDepth(currentDepth + 1);
 *   // ...
 * }
 * ```
 *
 * @public
 */
export const asSchemaDepth = (depth: number): SchemaDepth =>
  depth as SchemaDepth;

/**
 * Extract raw string value from CodecId.
 *
 * Use when you need the underlying string for logging or storage,
 * but want to maintain type safety in function signatures.
 *
 * @param id - Branded CodecId
 * @returns Raw string value
 *
 * @example String Extraction
 * ```typescript
 * const codecId = asCodecId('my-codec');
 * const logMessage = `Registered codec: ${unwrapCodecId(codecId)}`;
 * ```
 *
 * @public
 */
export const unwrapCodecId = (id: CodecId): string => id as string;

/**
 * Extract raw string value from ValidatorPath.
 *
 * @param path - Branded ValidatorPath
 * @returns Raw string value
 *
 * @public
 */
export const unwrapValidatorPath = (path: ValidatorPath): string =>
  path as string;

/**
 * Extract raw number value from SchemaDepth.
 *
 * @param depth - Branded SchemaDepth
 * @returns Raw number value
 *
 * @public
 */
export const unwrapSchemaDepth = (depth: SchemaDepth): number =>
  depth as number;

/**
 * Create a branded type from any value.
 *
 * Generic utility for creating custom branded types at compile time.
 * Branded types provide nominal typing - preventing accidental mixing
 * of semantically different values with the same underlying type.
 *
 * Zero runtime overhead - brands are compile-time only and erased
 * during TypeScript compilation. The brand property (__brand) never
 * exists at runtime.
 *
 * @template T - The underlying type to brand (string, number, object, etc.)
 * @template Brand - String literal type identifying the brand (e.g., 'UserId')
 *
 * @param value - Value to brand with nominal type
 * @returns Same value with compile-time brand added
 *
 * @example Custom Branded String Type
 * ```typescript
 * type UserId = string & { __brand: 'UserId' };
 * type SessionId = string & { __brand: 'SessionId' };
 *
 * const userId = brand<string, 'UserId'>('user_12345');
 * const sessionId = brand<string, 'SessionId'>('session_abc');
 *
 * // Type error - prevents accidental mixing
 * const wrong: UserId = sessionId; // ❌ Compile error
 * ```
 *
 * @example Custom Branded Number Type
 * ```typescript
 * type Timestamp = number & { __brand: 'Timestamp' };
 * type Duration = number & { __brand: 'Duration' };
 *
 * const now = brand<number, 'Timestamp'>(Date.now());
 * const timeout = brand<number, 'Duration'>(5000);
 *
 * // Type error - prevents mixing timestamps and durations
 * const invalid: Timestamp = timeout; // ❌ Compile error
 * ```
 *
 * @example Type Alias Pattern (Recommended)
 * ```typescript
 * // Define branded type once
 * type Email = string & { __brand: 'Email' };
 *
 * // Create helper function (optional)
 * const asEmail = (value: string): Email => brand<string, 'Email'>(value);
 *
 * // Use in your code
 * const email = asEmail('user@example.com');
 * function sendEmail(to: Email) { return to; }
 * sendEmail(email); // ✅ Works
 * ```
 *
 * @example Branded Object Types
 * ```typescript
 * type UserData = { name: string; age: number };
 * type ValidatedUser = UserData & { __brand: 'ValidatedUser' };
 *
 * function validate(data: UserData): ValidatedUser {
 *   if (data.age < 0) throw new Error('Invalid age');
 *   return brand<UserData, 'ValidatedUser'>(data);
 * }
 *
 * // Only validated users can be processed
 * function process(user: ValidatedUser) { return user; }
 * ```
 *
 * @remarks
 * - Brands are purely compile-time - no runtime cost or property
 * - Use string literal types for Brand parameter (e.g., 'UserId', not string)
 * - Create type aliases for reusability (see examples)
 * - Pairs with unbrand() to remove brands when needed
 *
 * @see {@link unbrand} - Remove brand from branded type
 *
 * @public
 */
export const brand = <T, Brand extends string>(
  value: T
): T & { __brand: Brand } => {
  return value as T & { __brand: Brand };
};

/**
 * Remove brand from a branded type, returning the underlying value.
 *
 * Generic utility for extracting the underlying type from any branded
 * value. Useful when you need to pass branded values to APIs that
 * expect the raw type, or for logging/serialization.
 *
 * Zero runtime overhead - simply casts the type. The brand never exists
 * at runtime, so this is purely a compile-time operation.
 *
 * @template T - The underlying type (automatically inferred)
 *
 * @param value - Branded value to unwrap
 * @returns Same value with brand removed at compile time
 *
 * @example Unwrap Custom Branded Types
 * ```typescript
 * type UserId = string & { __brand: 'UserId' };
 * type Timestamp = number & { __brand: 'Timestamp' };
 *
 * const userId = brand<string, 'UserId'>('user_123');
 * const timestamp = brand<number, 'Timestamp'>(Date.now());
 *
 * const plainUserId = unbrand(userId);       // string
 * const plainTimestamp = unbrand(timestamp); // number
 *
 * console.log(`User: ${plainUserId}`);       // ✅ Works
 * console.log(`Time: ${plainTimestamp}`);    // ✅ Works
 * ```
 *
 * @example API Integration
 * ```typescript
 * type Email = string & { __brand: 'Email' };
 * const email = brand<string, 'Email'>('user@example.com');
 *
 * // External API expects plain string
 * fetch('/api/users', {
 *   body: JSON.stringify({
 *     email: unbrand(email)  // Convert to plain string
 *   })
 * });
 * ```
 *
 * @example Type Safety with Unwrapping
 * ```typescript
 * type SafeHtml = string & { __brand: 'SafeHtml' };
 *
 * function sanitize(html: string): SafeHtml {
 *   const cleaned = html.replace(/<script>/g, '');
 *   return brand<string, 'SafeHtml'>(cleaned);
 * }
 *
 * function render(html: SafeHtml) {
 *   // Only accepts sanitized HTML
 *   document.body.innerHTML = unbrand(html);
 * }
 * ```
 *
 * @remarks
 * - No runtime cost - pure type cast
 * - Automatically infers underlying type T
 * - Use when crossing API boundaries or for logging
 * - Pairs with brand() to create type-safe workflows
 *
 * @see {@link brand} - Create branded type
 *
 * @public
 */
export const unbrand = <T>(value: T & { __brand: string }): T => {
  return value as T;
};
