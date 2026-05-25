import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleInputError } from "../../errors.js"
import { createArtifactWorkflowExampleEffect } from "./index.js"

describe("artifact workflow example", () => {
  it.effect("creates the full artifact-workflow graph and resolved example", () =>
    Effect.gen(function* () {
      const example = yield* createArtifactWorkflowExampleEffect()

      assert.strictEqual(example.organization.id, "org_example_artifact_workflow")
      assert.strictEqual(example.workspace.organizationId, example.organization.id)
      assert.strictEqual(example.adminMembership.role, "admin")
      assert.strictEqual(example.document.document.organizationId, example.organization.id)
      assert.strictEqual(example.document.parseRun.status, "completed")
      assert.strictEqual(example.evidence.claim.supportStatus, "supported")
      assert.strictEqual(example.evidence.citation.documentChunkId, example.document.chunks[0]?.id)
      assert.strictEqual(example.exportArtifact.exportArtifact.status, "completed")
      if (!example.agentTrail || !example.chatTrail) {
        assert.fail("Expected the default artifact workflow to include agent and chat trails.")
      }
      assert.strictEqual(
        example.agentTrail.artifact.resourceId,
        example.exportArtifact.exportArtifact.id
      )
      assert.strictEqual(example.chatTrail.stream.agentRunId, example.agentTrail.completedRun.id)
      assert.deepStrictEqual(example.resolvedExample.graph.documentIds, [
        example.document.document.id,
      ])
      assert.deepStrictEqual(example.resolvedExample.graph.evidenceClaimIds, [
        example.evidence.claim.id,
      ])
      assert.deepStrictEqual(example.resolvedExample.graph.exportArtifactIds, [
        example.exportArtifact.exportArtifact.id,
      ])
      assert.deepStrictEqual(example.resolvedExample.graph.agentRunIds, [
        example.agentTrail.completedRun.id,
      ])
      assert.deepStrictEqual(example.resolvedExample.graph.chatIds, [example.chatTrail.chat.id])
      assert.strictEqual(
        example.resolvedExample.graph.primaryResourceKey,
        `workspace:${example.workspace.id}`
      )
      assert.ok(
        isSortedAscending(example.resolvedExample.graph.resourceKeys),
        "expected sorted resource keys"
      )
      assert.ok(
        example.resolvedExample.graph.resources.some(
          (resource) =>
            resource.resourceType === "export_artifact" &&
            resource.resourceId === example.exportArtifact.exportArtifact.id &&
            resource.ownerPackage === "@repo/exports"
        )
      )
      assert.ok(
        example.resolvedExample.graph.resources.some(
          (resource) =>
            resource.resourceType === "evidence_citation_source" &&
            resource.lifecycle === "referenced"
        )
      )
      assert.ok(
        example.resolvedExample.metadata.cleanupHints.some(
          (hint) =>
            hint.resourceType === "organization" && hint.resourceId === example.organization.id
        )
      )
      assertCleanupHintsCoverDurableResources({
        cleanupHints: example.resolvedExample.metadata.cleanupHints,
        resources: example.resolvedExample.graph.resources,
      })
      assertCleanupHintBefore({
        cleanupHints: example.resolvedExample.metadata.cleanupHints,
        laterResourceId: example.exportArtifact.storageObject.id,
        laterResourceType: "storage_object",
        earlierResourceId: example.exportArtifact.exportArtifact.id,
        earlierResourceType: "export_artifact",
      })
    })
  )

  it.effect("can omit optional chat and agent trails", () =>
    Effect.gen(function* () {
      const example = yield* createArtifactWorkflowExampleEffect({
        includeAgentTrail: false,
      })

      assert.strictEqual(example.agentTrail, null)
      assert.strictEqual(example.chatTrail, null)
      assert.deepStrictEqual(example.resolvedExample.graph.agentRunIds, [])
      assert.deepStrictEqual(example.resolvedExample.graph.chatIds, [])
      assert.strictEqual(example.resolvedExample.metadata.values.includesAgentTrail, false)
      assert.strictEqual(example.resolvedExample.metadata.values.includesChatTrail, false)
    })
  )

  it.effect("fails with a typed input error when chat trail is requested without agent trail", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createArtifactWorkflowExampleEffect({
          includeAgentTrail: false,
          includeChatTrail: true,
        })
      )

      assert.instanceOf(error, ExampleInputError)
      assert.strictEqual(error.field, "includeChatTrail")
    })
  )

  it.effect("fails with a typed input error when no parsed chunks are available", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createArtifactWorkflowExampleEffect({
          documentChunks: [],
        })
      )

      assert.instanceOf(error, ExampleInputError)
      assert.strictEqual(error.field, "documentChunks")
    })
  )
})

function isSortedAscending(values: readonly string[]): boolean {
  return values.every((value, index) => {
    if (index === 0) {
      return true
    }

    const previousValue = values[index - 1]

    return previousValue === undefined || previousValue.localeCompare(value) <= 0
  })
}

function assertCleanupHintsCoverDurableResources(input: {
  readonly cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[]
  readonly resources: readonly {
    readonly lifecycle: "created" | "referenced"
    readonly resourceId: string
    readonly resourceType: string
  }[]
}): void {
  const cleanupKeys = new Set(
    input.cleanupHints.map((hint) => `${hint.resourceType}:${hint.resourceId}`)
  )

  for (const resource of input.resources) {
    if (resource.lifecycle === "referenced") {
      continue
    }

    assert.ok(
      cleanupKeys.has(`${resource.resourceType}:${resource.resourceId}`),
      `expected cleanup hint for ${resource.resourceType}:${resource.resourceId}`
    )
  }
}

function assertCleanupHintBefore(input: {
  readonly cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[]
  readonly earlierResourceId: string
  readonly earlierResourceType: string
  readonly laterResourceId: string
  readonly laterResourceType: string
}): void {
  const earlierIndex = findCleanupHintIndex(input.cleanupHints, {
    resourceId: input.earlierResourceId,
    resourceType: input.earlierResourceType,
  })
  const laterIndex = findCleanupHintIndex(input.cleanupHints, {
    resourceId: input.laterResourceId,
    resourceType: input.laterResourceType,
  })

  assert.ok(earlierIndex >= 0, `expected cleanup hint for ${input.earlierResourceType}`)
  assert.ok(laterIndex >= 0, `expected cleanup hint for ${input.laterResourceType}`)
  assert.ok(earlierIndex < laterIndex, "expected export artifact cleanup before storage cleanup")
}

function findCleanupHintIndex(
  cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[],
  target: {
    readonly resourceId: string
    readonly resourceType: string
  }
): number {
  return cleanupHints.findIndex(
    (hint) => hint.resourceType === target.resourceType && hint.resourceId === target.resourceId
  )
}
