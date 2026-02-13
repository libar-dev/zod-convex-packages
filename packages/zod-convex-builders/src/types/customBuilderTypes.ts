/**
 * @libar-dev/zod-convex-builders - Shared Custom Builder Types
 *
 * Type utilities shared between custom.ts and internalCustom.ts to avoid duplication.
 * These types enable the custom function builder pattern with PropertyValidators support.
 *
 * @architectural-directive: library-generic-constraint
 * FILE-LEVEL CONTEXT: This file contains extensive use of type-level `any` in:
 * - Generic constraints for Convex validators (Validator<any, any, any>)
 * - Conditional types for type inference
 * - Type utilities for TypeScript structural typing
 *
 * These are type-level `any` uses only, NOT runtime values. They enable
 * generic constraint compatibility with Convex's type system.
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 *
 * @module types/customBuilderTypes
 * @copyright 2025 Libar AI
 * @license MIT
 */

import type {
  FunctionVisibility,
  DefaultFunctionArgs,
  RegisteredQuery,
  RegisteredMutation,
  RegisteredAction,
} from 'convex/server';
import type { PropertyValidators, ObjectType, Validator } from 'convex/values';

/**
 * Single-element array type for function arguments
 */
export type OneArgArray<
  ArgsObject extends DefaultFunctionArgs = DefaultFunctionArgs,
> = [ArgsObject];

/**
 * Return value type before validation (handler return type)
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type ReturnValueInput<
  ReturnsValidator extends Validator<any, any, any> | undefined,
> = ReturnsValidator extends Validator<any, any, any> ? any : any;

/**
 * Return value type after validation (client-facing return type)
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type ReturnValueOutput<
  ReturnsValidator extends Validator<any, any, any> | undefined,
> = ReturnsValidator extends Validator<any, any, any> ? any : any;

/**
 * Args type before validation (from client)
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type ArgsInput<ArgsValidator extends PropertyValidators | void> = [
  ArgsValidator,
] extends [PropertyValidators]
  ? [ObjectType<ArgsValidator>]
  : OneArgArray;

/**
 * Args type after validation (passed to handler)
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type ArgsOutput<ArgsValidator extends PropertyValidators | void> = [
  ArgsValidator,
] extends [PropertyValidators]
  ? [ObjectType<ArgsValidator>]
  : OneArgArray;

/**
 * Utility type for overwriting object properties
 */
export type Overwrite<T, U> = Omit<T, keyof U> & U;

/**
 * Result type from customization input function
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type Added<
  CustomCtx extends Record<string, any>,
  CustomMadeArgs extends Record<string, any>,
> = {
  ctx: CustomCtx;
  args: CustomMadeArgs;
  onSuccess?: (obj: {
    ctx: any;
    args: Record<string, unknown>;
    result: unknown;
  }) => void | Promise<void>;
};

/**
 * Utility type for expanding object types (simplifies display)
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type Expand<ObjectType extends Record<any, any>> =
  ObjectType extends Record<any, any>
    ? {
        [Key in keyof ObjectType]: ObjectType[Key];
      }
    : never;

/**
 * Handler argument type combining validated args with custom args
 *
 * @see ARCHITECTURE.md#library-generic-constraint
 */
export type ArgsForHandlerType<
  OneOrZeroArgs extends [] | [Record<string, any>],
  CustomMadeArgs extends Record<string, any>,
> =
  CustomMadeArgs extends Record<string, never>
    ? OneOrZeroArgs
    : OneOrZeroArgs extends [infer A]
      ? [Expand<A & CustomMadeArgs>]
      : [CustomMadeArgs];

/**
 * Registered function type based on function type
 */
export type Registration<
  FuncType extends 'query' | 'mutation' | 'action',
  Visibility extends FunctionVisibility,
  Args extends DefaultFunctionArgs,
  Output,
> = FuncType extends 'query'
  ? RegisteredQuery<Visibility, Args, Output>
  : FuncType extends 'mutation'
    ? RegisteredMutation<Visibility, Args, Output>
    : RegisteredAction<Visibility, Args, Output>;
