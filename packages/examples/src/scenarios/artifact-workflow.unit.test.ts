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
      assert.deepStrictEqual(example.resolvedExample.documentIds, [example.document.document.id])
      assert.deepStrictEqual(example.resolvedExample.evidenceClaimIds, [example.evidence.claim.id])
      assert.deepStrictEqual(example.resolvedExample.exportArtifactIds, [
        example.exportArtifact.exportArtifact.id,
      ])
      assert.deepStrictEqual(example.resolvedExample.agentRunIds, [
        example.agentTrail.completedRun.id,
      ])
      assert.deepStrictEqual(example.resolvedExample.chatIds, [example.chatTrail.chat.id])
      assert.ok(
        example.resolvedExample.resources.some(
          (resource) =>
            resource.resourceType === "export_artifact" &&
            resource.resourceId === example.exportArtifact.exportArtifact.id
        )
      )
      assert.ok(
        example.resolvedExample.cleanupHints.some(
          (hint) =>
            hint.resourceType === "organization" && hint.resourceId === example.organization.id
        )
      )
    })
  )

  it.effect("can omit optional chat and agent trails", () =>
    Effect.gen(function* () {
      const example = yield* createArtifactWorkflowExampleEffect({
        includeAgentTrail: false,
        includeChatTrail: false,
      })

      assert.strictEqual(example.agentTrail, null)
      assert.strictEqual(example.chatTrail, null)
      assert.deepStrictEqual(example.resolvedExample.agentRunIds, [])
      assert.deepStrictEqual(example.resolvedExample.chatIds, [])
      assert.strictEqual(example.resolvedExample.metadataJson.includesAgentTrail, false)
      assert.strictEqual(example.resolvedExample.metadataJson.includesChatTrail, false)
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
