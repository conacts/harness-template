import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleInputError } from "../errors.js"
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
      assert.ok(
        example.resolvedExample.graph.resources.some(
          (resource) =>
            resource.resourceType === "export_artifact" &&
            resource.resourceId === example.exportArtifact.exportArtifact.id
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
        resourceTypesWithoutCleanup: ["evidence_citation_source"],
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

function assertCleanupHintsCoverDurableResources(input: {
  readonly cleanupHints: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[]
  readonly resources: readonly {
    readonly resourceId: string
    readonly resourceType: string
  }[]
  readonly resourceTypesWithoutCleanup: readonly string[]
}): void {
  const cleanupKeys = new Set(
    input.cleanupHints.map((hint) => `${hint.resourceType}:${hint.resourceId}`)
  )

  for (const resource of input.resources) {
    if (input.resourceTypesWithoutCleanup.includes(resource.resourceType)) {
      continue
    }

    assert.ok(
      cleanupKeys.has(`${resource.resourceType}:${resource.resourceId}`),
      `expected cleanup hint for ${resource.resourceType}:${resource.resourceId}`
    )
  }
}
