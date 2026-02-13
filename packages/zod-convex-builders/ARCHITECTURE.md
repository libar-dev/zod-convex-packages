# Architecture Decision Records for @libar-dev/zod-convex-builders

This document centralizes architectural directives and design decisions for the zod-convex-builders package. Individual source files reference these sections using the pattern `@see ARCHITECTURE.md#section-name`.

## Table of Contents

- [Library Generic Constraint](#library-generic-constraint)
- [Workflow User Marker Conversion](#workflow-user-marker-conversion)
- [PropertyValidators-Only Pattern](#propertyvalidators-only-pattern)
- [Convex-Native Package Design](#convex-native-package-design)

---

## Library Generic Constraint

**Directive ID:** `library-generic-constraint`

### Problem

When building library functions that bridge between user-defined types and framework types (Convex validators, Convex contexts), TypeScript's strict mode requires explicit type annotations that can become verbose or require type assertions.

### Decision

Use `any` at type-level boundaries where:
1. The library accepts user-defined generic types that must flow to framework types
2. The transformation is type-safe at the API level but requires internal flexibility
3. Runtime behavior is correct regardless of the type assertion

### Rationale

- **Type-level only**: These `any` usages exist purely for TypeScript compilation, not runtime behavior
- **API boundary safety**: Public APIs maintain full type safety; internal plumbing uses flexibility
- **Framework compatibility**: Convex's generic types (GenericDataModel, GenericActionCtx) require this pattern

### Examples

```typescript
// Return type uses `any` because actual type depends on validator
export type ReturnValueInput<ReturnsValidator extends Validator<any, any, any> | undefined> =
  ReturnsValidator extends Validator<any, any, any> ? any : any;

// Generic UserId<any> accepts any underlying type
export function isWorkflowUserId(
  userId: UserId<any> | WorkflowUserId
): userId is WorkflowUserId { ... }
```

### Safety Guarantees

- Public APIs enforce correct types via TypeScript inference
- Runtime validation happens through Convex validators or Zod schemas
- Type assertions are isolated to internal implementation details

---

## Workflow User Marker Conversion

**Directive ID:** `workflow-user-marker-conversion`

### Problem

Workflow contexts (background jobs, cron jobs, system tasks) don't have real user authentication. They need a way to call authenticated functions while preserving type safety.

### Decision

Use branded `WorkflowUserId` type that can be converted to consumer's `TUserId` type via explicit type assertion: `config.workflowUserMarker as unknown as TUserId`.

### Rationale

- **Compile-time safety**: WorkflowUserId is distinct from UserId, preventing accidental mixing
- **Runtime detection**: `isWorkflowUserId()` type guard enables conditional logic
- **Explicit conversion**: The `as unknown as TUserId` pattern documents intentional type bridging

### Pattern

```typescript
// Configuration uses branded type
workflowUserMarker: WorkflowUserId;

// Internal conversion at workflow detection point
const authCtx = {
  userId: config.workflowUserMarker as unknown as TUserId,
  memberships: [],  // Workflows have no memberships
};
```

### When to Apply

- Authentication wrapper factories that support workflow contexts
- Context injection where real user ID would normally be required
- Any function that might be called by both users and background processes

---

## PropertyValidators-Only Pattern

**Directive ID:** `propertyvalidators-only`

### Problem

Supporting both Zod schemas and Convex validators creates complexity:
- Two code paths for validation
- Potential runtime Zod dependency
- Type inference challenges

### Decision

Wrappers detect validator type via duck typing and route appropriately:
- PropertyValidators → Direct passthrough (zero Zod overhead)
- Zod schemas → Runtime conversion + validation

### Detection Strategy

```typescript
function isConvexValidator(args: unknown): args is PropertyValidators {
  // 1. Must be plain object
  // 2. Must NOT have _def (Zod marker)
  // 3. All values must have Convex validator shape
  return hasConvexValidatorShape(value);
}
```

### Benefits

- **Zero runtime Zod** when using PropertyValidators
- **Graceful fallback** to Zod path for mixed cases
- **Definition-time errors** for invalid inputs

---

## Convex-Native Package Design

**Directive ID:** `convex-native-design`

### Problem

Creating type-safe packages for Convex consumers requires balancing:
- Generic parameters for consumer types (UserId, Membership)
- Concrete framework types (GenericId, GenericDataModel)
- Zero-cast integration goal

### Decision

**Three-Parameter Maximum**: Limit generic parameters to essential consumer types:
1. `DataModel` - Convex data model (required)
2. `TUserId` - User ID type (default: string)
3. `TMembership` - Membership type (default: unknown)
4. `TEntityId` - Entity ID for authorization (default: string)

### Key Principles

1. **Framework types stay concrete**: Don't genericize GenericId, GenericActionCtx
2. **Consumer types are generic**: UserId, Membership vary per application
3. **Defaults enable backward compatibility**: Existing code works without type params
4. **Function pattern over FunctionReference**: Enables zero-cast at consumer call sites

### Example

```typescript
// Good: Limited generic parameters with defaults
export function createHttpAuthWrappers<
  DataModel extends GenericDataModel,
  TUserId extends string = string,
  TMembership = unknown,
  TEntityId extends string = string,
>(...) { ... }

// Bad: Generic explosion
export function createHttpAuthWrappers<
  DataModel extends GenericDataModel,
  TUserId extends string,
  TMembership,
  TEntityId,
  TLogData,  // Too many!
  TErrorType,
>(...) { ... }
```

---

## References

- [Convex Documentation](https://docs.convex.dev/)
- [TypeScript Handbook: Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html)
- Package files reference these directives via `@see ARCHITECTURE.md#section-name`
