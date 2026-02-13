/**
 * @libar-dev/zod-convex-codecs - Bidirectional Type Codecs
 *
 * @architectural-directive: validation-at-boundary
 * This is a library entry point exporting codec utilities.
 * Runtime validation occurs in consuming code via Zod schemas and codec encode/decode.
 *
 * Bidirectional encoding/decoding for Date and custom types between
 * Zod schemas and Convex storage format.
 *
 * @packageDocumentation
 *
 * @example Date Conversion
 * ```typescript
 * import { convexCodec } from '@libar-dev/zod-convex-codecs';
 * import { z } from 'zod';
 *
 * const EventSchema = z.object({
 *   title: z.string(),
 *   eventDate: z.date(),
 * });
 *
 * const codec = convexCodec(EventSchema);
 *
 * // Encode Date to timestamp for Convex storage
 * const convexData = codec.encode({
 *   title: 'Meeting',
 *   eventDate: new Date('2024-01-15')
 * });
 * // Result: { title: 'Meeting', eventDate: 1705276800000 }
 *
 * // Decode timestamp back to Date
 * const jsData = codec.decode(convexData);
 * // Result: { title: 'Meeting', eventDate: Date(2024-01-15) }
 * ```
 *
 * @example Manual Conversion
 * ```typescript
 * import { toConvexJS, fromConvexJS } from '@libar-dev/zod-convex-codecs';
 *
 * // Convert JS value to Convex storage format
 * const stored = toConvexJS(EventSchema, {
 *   title: 'Meeting',
 *   eventDate: new Date()
 * });
 *
 * // Convert from Convex back to JS
 * const restored = fromConvexJS(stored, EventSchema);
 * ```
 */

// ═══════════════════════════════════════════════════════════════════════════════
// BIDIRECTIONAL CODECS
// Encode/decode between JavaScript types (Date) and Convex storage format
// ═══════════════════════════════════════════════════════════════════════════════
export { toConvexJS, fromConvexJS, convexCodec } from './codec.js';
export type { ConvexCodec, ConvexEncoded } from './codec.js';
