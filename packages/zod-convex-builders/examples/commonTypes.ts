/**
 * Common Return Type Schemas
 *
 * Reusable schema patterns for common return types across your application.
 * Following DRY principles, these schemas can be imported and composed
 * in your domain-specific schemas.
 *
 * @packageDocumentation
 */

import { z } from 'zod';

// =============================================================================
// Success/Error Results (Discriminated Unions)
// =============================================================================

/**
 * Standard success result
 * Use for operations that just need to indicate success
 */
export const SuccessResultSchema = z
  .object({
    success: z.literal(true),
  })
  .strict();

export type SuccessResult = z.infer<typeof SuccessResultSchema>;

/**
 * Success with data payload
 * Generic success result that includes data
 */
export const SuccessWithDataSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z
    .object({
      success: z.literal(true),
      data: dataSchema,
    })
    .strict();

/**
 * Error result with message
 * Standard error structure for failed operations
 */
export const ErrorResultSchema = z
  .object({
    success: z.literal(false),
    error: z.string(),
    code: z.string().optional(),
  })
  .strict();

export type ErrorResult = z.infer<typeof ErrorResultSchema>;

/**
 * Combined success/error result
 * Use for operations that can succeed or fail gracefully
 */
export const ResultSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.discriminatedUnion('success', [
    SuccessWithDataSchema(dataSchema),
    ErrorResultSchema,
  ]);

// Usage example:
// export const ProcessFileResultSchema = ResultSchema(
//   z.object({ fileId: ids.fileId(), processed: z.boolean() })
// );

// =============================================================================
// Pagination
// =============================================================================

/**
 * Standard pagination metadata
 * Reusable for any paginated query
 */
export const PaginationMetaSchema = z
  .object({
    isDone: z.boolean(),
    continueCursor: z.string().nullable(),
  })
  .strict();

export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

/**
 * Generic pagination result
 * Wraps a page of items with pagination metadata
 */
export const PaginationResultSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z
    .object({
      page: z.array(itemSchema),
      isDone: z.boolean(),
      continueCursor: z.string().nullable(),
    })
    .strict();

// Usage example:
// export const UsersPaginationResultSchema = PaginationResultSchema(UserDocSchema);

/**
 * Cursor-based pagination with counts
 * For pagination that includes total count
 */
export const PaginationWithCountSchema = <T extends z.ZodTypeAny>(
  itemSchema: T
) =>
  z
    .object({
      page: z.array(itemSchema),
      totalCount: z.number(),
      hasMore: z.boolean(),
      nextCursor: z.string().nullable(),
    })
    .strict();

// =============================================================================
// Creation/Update Results
// =============================================================================

/**
 * Standard creation result
 * Returns the ID of the created resource
 */
export const CreationResultSchema = <TableName extends string>(
  tableName: TableName
) =>
  z
    .object({
      id: z.string(), // Will be branded as Id<TableName> via zid
      created: z.boolean(),
    })
    .strict();

/**
 * Bulk creation result
 * For operations that create multiple resources
 */
export const BulkCreationResultSchema = z
  .object({
    ids: z.array(z.string()),
    count: z.number(),
    errors: z.array(z.string()).optional(),
  })
  .strict();

export type BulkCreationResult = z.infer<typeof BulkCreationResultSchema>;

/**
 * Update result with affected count
 * For mutations that update multiple records
 */
export const UpdateResultSchema = z
  .object({
    updated: z.boolean(),
    affectedCount: z.number(),
  })
  .strict();

export type UpdateResult = z.infer<typeof UpdateResultSchema>;

/**
 * Deletion result with count
 * For mutations that delete records
 */
export const DeletionResultSchema = z
  .object({
    deleted: z.boolean(),
    deletedCount: z.number(),
  })
  .strict();

export type DeletionResult = z.infer<typeof DeletionResultSchema>;

// =============================================================================
// Status/Progress
// =============================================================================

/**
 * Processing status enum
 * Common status values for async operations
 */
export const ProcessingStatusSchema = z.enum([
  'pending',
  'processing',
  'completed',
  'failed',
  'cancelled',
]);

export type ProcessingStatus = z.infer<typeof ProcessingStatusSchema>;

/**
 * Progress indicator
 * For long-running operations
 */
export const ProgressResultSchema = z
  .object({
    status: ProcessingStatusSchema,
    current: z.number(),
    total: z.number(),
    percentage: z.number().min(0).max(100),
    message: z.string().optional(),
  })
  .strict();

export type ProgressResult = z.infer<typeof ProgressResultSchema>;

/**
 * Job/Task result
 * For async jobs with status tracking
 */
export const JobResultSchema = z
  .object({
    jobId: z.string(),
    status: ProcessingStatusSchema,
    createdAt: z.number(),
    completedAt: z.number().optional(),
    result: z.unknown().optional(),
    error: z.string().optional(),
  })
  .strict();

export type JobResult = z.infer<typeof JobResultSchema>;

// =============================================================================
// Validation Results
// =============================================================================

/**
 * Field validation error
 * For detailed validation errors per field
 */
export const FieldErrorSchema = z
  .object({
    field: z.string(),
    message: z.string(),
    code: z.string().optional(),
  })
  .strict();

export type FieldError = z.infer<typeof FieldErrorSchema>;

/**
 * Validation result
 * For operations that validate data
 */
export const ValidationResultSchema = z
  .object({
    valid: z.boolean(),
    errors: z.array(FieldErrorSchema).optional(),
  })
  .strict();

export type ValidationResult = z.infer<typeof ValidationResultSchema>;

// =============================================================================
// Timestamps & Metadata
// =============================================================================

/**
 * Standard timestamps
 * Reusable timestamp fields for documents
 */
export const TimestampsSchema = z
  .object({
    _creationTime: z.number(),
    createdAt: z.number(),
    updatedAt: z.number().optional(),
  })
  .strict();

export type Timestamps = z.infer<typeof TimestampsSchema>;

/**
 * Audit metadata
 * For tracking who/when changes were made
 */
export const AuditMetadataSchema = z
  .object({
    createdBy: z.string(),
    createdAt: z.number(),
    updatedBy: z.string().optional(),
    updatedAt: z.number().optional(),
  })
  .strict();

export type AuditMetadata = z.infer<typeof AuditMetadataSchema>;

// =============================================================================
// List/Filter Results
// =============================================================================

/**
 * Simple list result
 * For non-paginated lists with metadata
 */
export const ListResultSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z
    .object({
      items: z.array(itemSchema),
      count: z.number(),
    })
    .strict();

/**
 * Filtered list result
 * Includes applied filters for reference
 */
export const FilteredListResultSchema = <T extends z.ZodTypeAny>(
  itemSchema: T
) =>
  z
    .object({
      items: z.array(itemSchema),
      count: z.number(),
      filters: z.record(z.unknown()),
    })
    .strict();

// =============================================================================
// Statistics/Metrics
// =============================================================================

/**
 * Basic count result
 * For count queries
 */
export const CountResultSchema = z
  .object({
    count: z.number(),
  })
  .strict();

export type CountResult = z.infer<typeof CountResultSchema>;

/**
 * Grouped count result
 * For count-by-group queries
 */
export const GroupedCountSchema = z
  .object({
    group: z.string(),
    count: z.number(),
  })
  .strict();

export const GroupedCountsResultSchema = z
  .object({
    groups: z.array(GroupedCountSchema),
    total: z.number(),
  })
  .strict();

export type GroupedCountsResult = z.infer<typeof GroupedCountsResultSchema>;

/**
 * Aggregate statistics
 * For numeric aggregations
 */
export const AggregateStatsSchema = z
  .object({
    count: z.number(),
    sum: z.number(),
    average: z.number(),
    min: z.number(),
    max: z.number(),
  })
  .strict();

export type AggregateStats = z.infer<typeof AggregateStatsSchema>;

// =============================================================================
// Usage Examples
// =============================================================================

/*

COMPOSING COMMON SCHEMAS:

1. Success/Error Results:
   ```typescript
   import { ResultSchema } from './common';

   export const ProcessFileResultSchema = ResultSchema(
     z.object({
       fileId: ids.fileId(),
       processed: z.boolean(),
     })
   );
   ```

2. Pagination:
   ```typescript
   import { PaginationResultSchema } from './common';

   export const UsersPaginationResultSchema = PaginationResultSchema(UserDocSchema);
   ```

3. Creation Results:
   ```typescript
   import { CreationResultSchema } from './common';

   // Compose with domain-specific ID type
   export const UserCreationResultSchema = z.object({
     userId: ids.userId(),
     created: z.boolean(),
   }).strict();
   ```

4. Extending Common Schemas:
   ```typescript
   import { ProgressResultSchema } from './common';

   // Extend with domain-specific fields
   export const FileProcessingProgressSchema = ProgressResultSchema.extend({
     fileId: ids.fileId(),
     fileName: z.string(),
   }).strict();
   ```

BENEFITS:
- DRY: Define once, reuse everywhere
- Consistency: Same structure across domains
- Maintenance: Update once, affects all
- Type Safety: Full Zod inference
- Generated Validators: Works with zod-convex-gen

BEST PRACTICES:
1. Keep common schemas generic
2. Compose in domain files
3. Export both schema AND type
4. Use .strict() for security
5. Document usage patterns

*/
