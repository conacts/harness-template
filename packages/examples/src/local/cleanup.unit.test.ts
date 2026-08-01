import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleCleanupResourceError } from "../errors.js"
import { createResolvedExample } from "../resolved-examples/index.js"
import {
  createArtifactWorkflowMaterializerTarget,
  type ArtifactWorkflowMaterializerTarget,
} from "../scenarios/artifact-workflow/testing/materialize.js"
import {
  cleanupArtifactWorkflowProjectionEffect,
  type ArtifactWorkflowCleanupExecutor,
} from "./cleanup.js"
import {
  projectResolvedExampleForMaterializationEffect,
  type ExampleMaterializationProjection,
} from "./projection.js"

const runId = "run-test-123"
const target = createArtifactWorkflowMaterializerTarget({
  databaseUrl: "postgres://local:test@127.0.0.1:5432/harness_examples_test",
  harnessDatabaseName: "harness_examples_test",
  harnessWorkspace: "examples-test-workspace",
  nodeEnv: "test",
})

describe("artifact workflow local cleanup", () => {
  it.effect("deletes once and reports an idempotent second cleanup as skipped", () =>
    Effect.gen(function* () {
      const projected = yield* createCleanupProjectionEffect()
      const projection: ExampleMaterializationProjection = {
        ...projected,
        cleanupHints: [...projected.cleanupHints].reverse(),
      }
      const presentResourceKeys = new Set(
        projection.resources.map((resource) => resource.resourceKey)
      )
      const cleanupOrder: string[] = []
      const executor = createMemoryCleanupExecutor(presentResourceKeys, cleanupOrder)
      const first = yield* cleanupArtifactWorkflowProjectionEffect({
        executor,
        projection,
        runId,
        target,
      })
      const second = yield* cleanupArtifactWorkflowProjectionEffect({
        executor,
        projection,
        runId,
        target,
      })

      assert.deepStrictEqual(first.counts, {
        deleted: 4,
        failed: 0,
        skipped: 0,
      })
      assert.deepStrictEqual(second.counts, {
        deleted: 0,
        failed: 0,
        skipped: 4,
      })
      assert.deepStrictEqual(
        second.skipped.map((resource) => resource.resourceType),
        ["workspace", "member", "user", "organization"]
      )
      assert.deepStrictEqual(cleanupOrder.slice(0, 4), [
        "workspace:workspace_123",
        `member:member_examples_int_${runId}`,
        `user:user_examples_int_${runId}`,
        `organization:org_examples_int_${runId}`,
      ])
    })
  )

  it.effect("continues cleanup and reports a partial resource failure", () =>
    Effect.gen(function* () {
      const projection = yield* createCleanupProjectionEffect()
      const executor: ArtifactWorkflowCleanupExecutor = {
        cleanupResourceEffect: ({ resource }) =>
          resource.resourceType === "member"
            ? Effect.fail(
                new ExampleCleanupResourceError({
                  cause: new Error("database unavailable"),
                  code: "EXAMPLES_CLEANUP_RESOURCE_DELETE_FAILED",
                  message: "Failed to delete a materialized example resource.",
                  resourceKey: resource.resourceKey,
                })
              )
            : Effect.succeed("deleted"),
      }
      const summary = yield* cleanupArtifactWorkflowProjectionEffect({
        executor,
        projection,
        runId,
        target,
      })

      assert.deepStrictEqual(summary.counts, {
        deleted: 3,
        failed: 1,
        skipped: 0,
      })
      assert.strictEqual(summary.failed[0]?.resourceType, "member")
      assert.strictEqual(summary.failed[0]?.code, "EXAMPLES_CLEANUP_RESOURCE_DELETE_FAILED")
    })
  )

  it.effect("rejects receipts whose identity resources do not match the run scope", () =>
    Effect.gen(function* () {
      const resolvedExample = createCleanupResolvedExample({
        organizationId: "org_outside_scope",
      })
      const projection = yield* projectResolvedExampleForMaterializationEffect(resolvedExample)
      const error = yield* Effect.flip(
        cleanupArtifactWorkflowProjectionEffect({
          executor: createMemoryCleanupExecutor(new Set()),
          projection,
          runId,
          target,
        })
      )

      assert.strictEqual(error._tag, "ExampleCleanupInputError")
      assert.strictEqual(error.code, "EXAMPLES_CLEANUP_SCOPE_INVALID")
    })
  )

  it.effect("rejects unsafe cleanup targets before calling the executor", () =>
    Effect.gen(function* () {
      const projection = yield* createCleanupProjectionEffect()
      const counter = createCountingCleanupExecutor()
      const unsafeTargets: readonly ArtifactWorkflowMaterializerTarget[] = [
        { ...target, nodeEnv: "production" },
        { ...target, vercelEnv: "preview" },
      ]

      for (const unsafeTarget of unsafeTargets) {
        const error = yield* Effect.flip(
          cleanupArtifactWorkflowProjectionEffect({
            executor: counter.executor,
            projection,
            runId,
            target: unsafeTarget,
          })
        )

        assert.strictEqual(error._tag, "ExampleMaterializerTargetError")
        assert.strictEqual(error.code, "EXAMPLES_MATERIALIZER_TARGET_UNSAFE")
      }

      assert.strictEqual(counter.getCallCount(), 0)
    })
  )

  it.effect("rejects unsupported cleanup operations before calling the executor", () =>
    Effect.gen(function* () {
      const projection = yield* createCleanupProjectionEffect()
      const counter = createCountingCleanupExecutor()
      const invalidProjection: ExampleMaterializationProjection = {
        ...projection,
        cleanupHints: projection.cleanupHints.map((hint, index) =>
          index === 0 ? { ...hint, operation: "archive" } : hint
        ),
      }
      const error = yield* Effect.flip(
        cleanupArtifactWorkflowProjectionEffect({
          executor: counter.executor,
          projection: invalidProjection,
          runId,
          target,
        })
      )

      assert.strictEqual(error._tag, "ExampleCleanupInputError")
      assert.strictEqual(error.code, "EXAMPLES_CLEANUP_OPERATION_UNSUPPORTED")
      assert.strictEqual(counter.getCallCount(), 0)
    })
  )

  it.effect("rejects mismatched resource owners before calling the executor", () =>
    Effect.gen(function* () {
      const projection = yield* createCleanupProjectionEffect()
      const counter = createCountingCleanupExecutor()
      const invalidProjection: ExampleMaterializationProjection = {
        ...projection,
        resources: projection.resources.map((resource) =>
          resource.resourceType === "workspace"
            ? { ...resource, ownerPackage: "@repo/auth" }
            : resource
        ),
      }
      const error = yield* Effect.flip(
        cleanupArtifactWorkflowProjectionEffect({
          executor: counter.executor,
          projection: invalidProjection,
          runId,
          target,
        })
      )

      assert.strictEqual(error._tag, "ExampleCleanupInputError")
      assert.strictEqual(error.code, "EXAMPLES_CLEANUP_RESOURCE_UNSUPPORTED")
      assert.strictEqual(counter.getCallCount(), 0)
    })
  )
})

function createMemoryCleanupExecutor(
  presentResourceKeys: Set<string>,
  cleanupOrder: string[] = []
): ArtifactWorkflowCleanupExecutor {
  return {
    cleanupResourceEffect: ({ resource }) =>
      Effect.sync(() => {
        cleanupOrder.push(resource.resourceKey)

        return presentResourceKeys.delete(resource.resourceKey) ? "deleted" : "skipped"
      }),
  }
}

function createCountingCleanupExecutor(): {
  readonly executor: ArtifactWorkflowCleanupExecutor
  readonly getCallCount: () => number
} {
  let callCount = 0

  return {
    executor: {
      cleanupResourceEffect: () =>
        Effect.sync(() => {
          callCount += 1

          return "deleted"
        }),
    },
    getCallCount: () => callCount,
  }
}

function createCleanupProjectionEffect() {
  return projectResolvedExampleForMaterializationEffect(createCleanupResolvedExample())
}

function createCleanupResolvedExample(options: { readonly organizationId?: string } = {}) {
  const organizationId = options.organizationId ?? `org_examples_int_${runId}`
  const resources = [
    {
      cleanupOrder: 1,
      ownerPackage: "@repo/workspaces",
      resourceId: "workspace_123",
      resourceType: "workspace",
    },
    {
      cleanupOrder: 2,
      ownerPackage: "@repo/auth",
      resourceId: `member_examples_int_${runId}`,
      resourceType: "member",
    },
    {
      cleanupOrder: 3,
      ownerPackage: "@repo/auth",
      resourceId: `user_examples_int_${runId}`,
      resourceType: "user",
    },
    {
      cleanupOrder: 4,
      ownerPackage: "@repo/auth",
      resourceId: organizationId,
      resourceType: "organization",
    },
  ]

  return createResolvedExample({
    cleanupHints: resources.map((resource) => ({
      operation: "delete",
      order: resource.cleanupOrder,
      resourceId: resource.resourceId,
      resourceType: resource.resourceType,
    })),
    createdAt: new Date("2026-07-10T00:00:00.000Z"),
    graph: {
      agentRunIds: [],
      chatIds: [],
      documentIds: [],
      evidenceClaimIds: [],
      exportArtifactIds: [],
      organizationId,
      resources: resources.map((resource) => ({
        ownerPackage: resource.ownerPackage,
        resourceId: resource.resourceId,
        resourceType: resource.resourceType,
      })),
      storageObjectIds: [],
      userIds: [`user_examples_int_${runId}`],
      workspaceId: "workspace_123",
    },
    id: `resolved_example_examples_int_${runId}`,
    name: "artifact-workflow",
  })
}
