import { Effect, Schema } from "effect"

import { ExampleMaterializationProjectionError } from "../errors.js"
import { createExampleResourceKey } from "../resolved-examples/index.js"
import type { ResolvedExample } from "../resolved-examples/index.js"

const exampleCleanupOperationSchema = Schema.Literals(["archive", "delete", "manual", "reset"])
const exampleResourceLifecycleSchema = Schema.Literals(["created", "referenced"])

export const exampleMaterializationProjectionLimits = Object.freeze({
  maxCleanupHints: 128,
  maxResources: 128,
  maxSerializedBytes: 32_768,
  maxStringLength: 512,
})

const exampleMaterializationStringSchema = Schema.String.check(
  Schema.isMaxLength(exampleMaterializationProjectionLimits.maxStringLength)
)

export const exampleMaterializationCleanupHintSchema = Schema.Struct({
  operation: exampleCleanupOperationSchema,
  order: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  reason: Schema.NullOr(exampleMaterializationStringSchema),
  resourceId: exampleMaterializationStringSchema,
  resourceKey: exampleMaterializationStringSchema,
  resourceType: exampleMaterializationStringSchema,
})

export const exampleMaterializationResourceSchema = Schema.Struct({
  label: Schema.NullOr(exampleMaterializationStringSchema),
  lifecycle: exampleResourceLifecycleSchema,
  ownerPackage: Schema.NullOr(exampleMaterializationStringSchema),
  resourceId: exampleMaterializationStringSchema,
  resourceKey: exampleMaterializationStringSchema,
  resourceType: exampleMaterializationStringSchema,
})

export const exampleMaterializationProjectionSchema = Schema.Struct({
  cleanupHints: Schema.Array(exampleMaterializationCleanupHintSchema).check(
    Schema.isMaxLength(exampleMaterializationProjectionLimits.maxCleanupHints)
  ),
  resources: Schema.Array(exampleMaterializationResourceSchema).check(
    Schema.isMaxLength(exampleMaterializationProjectionLimits.maxResources)
  ),
})

export type ExampleMaterializationProjection = Schema.Schema.Type<
  typeof exampleMaterializationProjectionSchema
>

export const projectResolvedExampleForMaterializationEffect = Effect.fn(
  "examples.local.projectResolvedExampleForMaterialization"
)(function* (resolvedExample: ResolvedExample) {
  return yield* decodeExampleMaterializationProjectionEffect({
    cleanupHints: resolvedExample.metadata.cleanupHints,
    resources: resolvedExample.graph.resources,
  })
})

export const decodeExampleMaterializationProjectionEffect = Effect.fn(
  "examples.local.decodeMaterializationProjection"
)(function* (input: unknown) {
  const projection = yield* decodeExampleMaterializationProjectionSchemaEffect(input)

  yield* validateExampleMaterializationProjectionSemanticsEffect(projection)

  return projection
})

export const validateExampleMaterializationProjectionEffect = Effect.fn(
  "examples.local.validateMaterializationProjection"
)(function* (projection: ExampleMaterializationProjection) {
  const decodedProjection = yield* decodeExampleMaterializationProjectionSchemaEffect(projection)

  yield* validateExampleMaterializationProjectionSemanticsEffect(decodedProjection)
})

const decodeExampleMaterializationProjectionSchemaEffect = Effect.fn(
  "examples.local.decodeMaterializationProjectionSchema"
)(function* (input: unknown) {
  return yield* Schema.decodeUnknownEffect(exampleMaterializationProjectionSchema)(input).pipe(
    Effect.mapError(
      (error) =>
        new ExampleMaterializationProjectionError({
          code: "EXAMPLES_MATERIALIZATION_PROJECTION_INVALID",
          message: error.message,
        })
    )
  )
})

const validateExampleMaterializationProjectionSemanticsEffect = Effect.fn(
  "examples.local.validateMaterializationProjectionSemantics"
)(function* (projection: ExampleMaterializationProjection) {
  const serializedBytes = new TextEncoder().encode(JSON.stringify(projection)).byteLength

  if (serializedBytes > exampleMaterializationProjectionLimits.maxSerializedBytes) {
    return yield* Effect.fail(
      new ExampleMaterializationProjectionError({
        code: "EXAMPLES_MATERIALIZATION_PROJECTION_TOO_LARGE",
        message: `Materialization projection exceeds ${exampleMaterializationProjectionLimits.maxSerializedBytes} serialized bytes.`,
      })
    )
  }

  const resourcesByKey = new Map(
    projection.resources.map((resource) => [resource.resourceKey, resource])
  )
  const cleanupHintsByResourceKey = new Map(
    projection.cleanupHints.map((hint) => [hint.resourceKey, hint])
  )

  for (const resource of projection.resources) {
    const expectedResourceKey = createExampleResourceKey(resource.resourceType, resource.resourceId)

    if (resource.resourceKey !== expectedResourceKey) {
      return yield* Effect.fail(
        new ExampleMaterializationProjectionError({
          code: "EXAMPLES_MATERIALIZATION_RESOURCE_KEY_INVALID",
          message: `Expected resource key ${expectedResourceKey}.`,
          resourceKey: resource.resourceKey,
        })
      )
    }

    if (resource.lifecycle === "created" && !cleanupHintsByResourceKey.has(resource.resourceKey)) {
      return yield* Effect.fail(
        new ExampleMaterializationProjectionError({
          code: "EXAMPLES_MATERIALIZATION_CLEANUP_HINT_MISSING",
          message: "Created materialization resources require cleanup hints.",
          resourceKey: resource.resourceKey,
        })
      )
    }
  }

  for (const hint of projection.cleanupHints) {
    const expectedResourceKey = createExampleResourceKey(hint.resourceType, hint.resourceId)
    const resource = resourcesByKey.get(hint.resourceKey)

    if (hint.resourceKey !== expectedResourceKey || !resource) {
      return yield* Effect.fail(
        new ExampleMaterializationProjectionError({
          code: "EXAMPLES_MATERIALIZATION_CLEANUP_HINT_ORPHANED",
          message: "Cleanup hints must reference a materialized graph resource.",
          resourceKey: hint.resourceKey,
        })
      )
    }

    if (resource.lifecycle !== "created") {
      return yield* Effect.fail(
        new ExampleMaterializationProjectionError({
          code: "EXAMPLES_MATERIALIZATION_REFERENCED_RESOURCE_CLEANUP",
          message: "Referenced resources cannot be included in materializer cleanup.",
          resourceKey: hint.resourceKey,
        })
      )
    }
  }
})
