import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createResolvedExample } from "../resolved-examples/index.js"
import {
  decodeExampleMaterializationProjectionEffect,
  exampleMaterializationProjectionLimits,
  projectResolvedExampleForMaterializationEffect,
} from "./projection.js"

describe("local example materialization projection", () => {
  it.effect("projects deterministic resources and cleanup hints from the resolved graph", () =>
    Effect.gen(function* () {
      const resolvedExample = createProjectionFixture()
      const projection = yield* projectResolvedExampleForMaterializationEffect(resolvedExample)

      assert.deepStrictEqual(
        projection.resources.map((resource) => resource.resourceKey),
        ["organization:org_examples_int_run-test-123", "source:source_123"]
      )
      assert.deepStrictEqual(
        projection.cleanupHints.map((hint) => hint.resourceKey),
        ["organization:org_examples_int_run-test-123"]
      )
    })
  )

  it.effect("rejects created resources without cleanup hints", () =>
    Effect.gen(function* () {
      const resolvedExample = createProjectionFixture({ includeCleanupHint: false })
      const error = yield* Effect.flip(
        projectResolvedExampleForMaterializationEffect(resolvedExample)
      )

      assert.strictEqual(error._tag, "ExampleMaterializationProjectionError")
      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZATION_CLEANUP_HINT_MISSING")
      assert.strictEqual(error.resourceKey, "organization:org_examples_int_run-test-123")
    })
  )

  it.effect("rejects cleanup hints that do not belong to projected resources", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        decodeExampleMaterializationProjectionEffect({
          cleanupHints: [
            {
              operation: "delete",
              order: 1,
              reason: null,
              resourceId: "workspace_outside",
              resourceKey: "workspace:workspace_outside",
              resourceType: "workspace",
            },
          ],
          resources: [],
        })
      )

      assert.strictEqual(error._tag, "ExampleMaterializationProjectionError")
      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZATION_CLEANUP_HINT_ORPHANED")
    })
  )

  it.effect("rejects projections with unbounded resource arrays or strings", () =>
    Effect.gen(function* () {
      const tooManyResources = Array.from(
        { length: exampleMaterializationProjectionLimits.maxResources + 1 },
        (_, index) => ({
          label: null,
          lifecycle: "referenced",
          ownerPackage: "@repo/examples",
          resourceId: `resource_${index}`,
          resourceKey: `fixture:resource_${index}`,
          resourceType: "fixture",
        })
      )
      const arrayError = yield* Effect.flip(
        decodeExampleMaterializationProjectionEffect({
          cleanupHints: [],
          resources: tooManyResources,
        })
      )
      const stringError = yield* Effect.flip(
        decodeExampleMaterializationProjectionEffect({
          cleanupHints: [],
          resources: [
            {
              label: "x".repeat(exampleMaterializationProjectionLimits.maxStringLength + 1),
              lifecycle: "referenced",
              ownerPackage: "@repo/examples",
              resourceId: "resource_1",
              resourceKey: "fixture:resource_1",
              resourceType: "fixture",
            },
          ],
        })
      )

      assert.strictEqual(arrayError.code, "EXAMPLES_MATERIALIZATION_PROJECTION_INVALID")
      assert.strictEqual(stringError.code, "EXAMPLES_MATERIALIZATION_PROJECTION_INVALID")
    })
  )

  it.effect("rejects projections above the serialized byte ceiling", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        decodeExampleMaterializationProjectionEffect({
          cleanupHints: [],
          resources: Array.from(
            { length: exampleMaterializationProjectionLimits.maxResources },
            (_, index) => ({
              label: "x".repeat(exampleMaterializationProjectionLimits.maxStringLength),
              lifecycle: "referenced",
              ownerPackage: "@repo/examples",
              resourceId: `resource_${index}`,
              resourceKey: `fixture:resource_${index}`,
              resourceType: "fixture",
            })
          ),
        })
      )

      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZATION_PROJECTION_TOO_LARGE")
    })
  )
})

function createProjectionFixture(options: { readonly includeCleanupHint?: boolean } = {}) {
  const organizationId = "org_examples_int_run-test-123"

  return createResolvedExample({
    cleanupHints:
      options.includeCleanupHint === false
        ? []
        : [
            {
              operation: "delete",
              order: 1,
              resourceId: organizationId,
              resourceType: "organization",
            },
          ],
    createdAt: new Date("2026-07-10T00:00:00.000Z"),
    graph: {
      agentRunIds: [],
      chatIds: [],
      documentIds: [],
      evidenceClaimIds: [],
      exportArtifactIds: [],
      organizationId,
      resources: [
        {
          ownerPackage: "@repo/auth",
          resourceId: organizationId,
          resourceType: "organization",
        },
        {
          lifecycle: "referenced",
          ownerPackage: "@repo/connectors",
          resourceId: "source_123",
          resourceType: "source",
        },
      ],
      storageObjectIds: [],
      userIds: [],
      workspaceId: "workspace_examples_int_run-test-123",
    },
    id: "resolved_example_examples_int_run-test-123",
    name: "artifact-workflow",
  })
}
