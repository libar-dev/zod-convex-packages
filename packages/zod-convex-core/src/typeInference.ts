/**
 * @libar-dev/zod-convex-core - Type Utilities
 *
 * Type inference and utility types for Zod to Convex validator conversion.
 * Provides helpers for inferring argument types, return types, and handler types
 * from Zod schemas while maintaining type safety with Convex's type system.
 *
 * Key Types:
 * - InferArgs: Infer function argument types from Zod schemas
 * - InferReturns: Infer function return types from Zod schemas
 * - InferHandlerReturns: Infer handler return types before validation
 * - ZodToConvexArgs: Convert Zod schemas to Convex argument types
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This library file uses type-level `any` in generic constraints.
 * These are TypeScript compilation-only constructs, NOT runtime `any` values.
 *
 * CRITICAL DISTINCTION:
 * - Type-level: `z.ZodType<any, any, any>`, `Record<string, any>` in type definitions (SAFE - erased at compile time)
 * - Runtime-level: `any` in function parameters, variables, return values (UNSAFE - bypasses all checks)
 *
 * TYPE-LEVEL USAGE (All instances in this file):
 * - InferReturns<R>: Conditional types with `z.ZodUnion<any>`, `z.ZodCustom<any>` for type inference
 * - InferHandlerReturns<R>: Conditional types for handler return type inference
 * - ZodToConvexArgs<A>: Type manipulation for Convex function argument conversion
 * - Type manipulation utilities: Enable library to work with arbitrary user Zod schemas
 *
 * SAFETY GUARANTEE: These are pure TypeScript type-level constructs with ZERO runtime representation.
 * All are erased during compilation - they exist only for TypeScript type inference.
 * Type-level `any` enables maximum type flexibility for library consumers without runtime safety impact.
 *
 * NO RUNTIME `any` VALUES: This file contains ONLY type definitions - no runtime code exists.
 * All runtime validation occurs in mapping.ts using explicit Zod schemas.
 *
 * @module types
 * @public
 */

import type { PropertyValidators, ObjectType } from 'convex/values';
import type { z } from 'zod';

export type InferArgs<A> =
  A extends z.ZodObject<infer S>
    ? z.infer<z.ZodObject<S>>
    : A extends Record<string, z.ZodTypeAny>
      ? { [K in keyof A]: z.infer<A[K]> }
      : A extends z.ZodTypeAny
        ? z.infer<A>
        : Record<string, never>;

/**
 * Infer return types from Zod schemas.
 *
 * For union and custom types, uses z.output<R> for proper type inference.
 * This preserves type safety while handling complex type structures.
 *
 * @template R - The Zod schema or validator type
 */
export type InferReturns<R> =
  R extends z.ZodUnion<any>
    ? z.output<R>
    : // Preserve union structure with z.output
      R extends z.ZodCustom<any>
      ? z.output<R>
      : // Preserve custom validation with z.output
        R extends z.ZodType<any, any, any>
        ? z.output<R>
        : // Use z.output for other schemas
          R extends undefined
          ? unknown
          : R;

/**
 * Infer handler return types from Zod schemas.
 *
 * For handler authoring: what the handler returns before wrapper validation/encoding.
 * Uses z.input<R> for proper input type inference while maintaining type safety.
 *
 * @template R - The Zod schema or validator type
 */
export type InferHandlerReturns<R> =
  R extends z.ZodUnion<any>
    ? z.input<R>
    : // Preserve union structure with z.input
      R extends z.ZodCustom<any>
      ? z.input<R>
      : // Preserve custom validation with z.input
        R extends z.ZodType<any, any, any>
        ? z.input<R>
        : // Use z.input for other schemas
          unknown;

// Preserve keys and Id types for proper Convex type generation
export type ZodToConvexArgs<A> = A extends PropertyValidators
  ? ObjectType<A>
  : A extends z.ZodObject<any>
    ? z.infer<A>
    : A extends Record<string, z.ZodTypeAny>
      ? { [K in keyof A]: z.infer<A[K]> }
      : A extends z.ZodTypeAny
        ? { value: z.infer<A> }
        : Record<string, never>;
