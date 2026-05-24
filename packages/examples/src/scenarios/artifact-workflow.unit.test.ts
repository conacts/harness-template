import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleInputError } from "../errors.js"
import { createArtifactWorkflowExampleScenarioEffect } from "./index.js"

describe("artifact workflow example scenario", () => {
  it.effect("creates the full artifact-workflow graph and manifest", () =>
    Effect.gen(function* () {
      const scenario = yield* createArtifactWorkflowExampleScenarioEffect()

      assert.strictEqual(scenario.organization.id, "org_demo_artifact_workflow")
      assert.strictEqual(scenario.workspace.organizationId, scenario.organization.id)
      assert.strictEqual(scenario.adminMembership.role, "admin")
      assert.strictEqual(scenario.document.document.organizationId, scenario.organization.id)
      assert.strictEqual(scenario.document.parseRun.status, "completed")
      assert.strictEqual(scenario.evidence.claim.supportStatus, "supported")
      assert.strictEqual(
        scenario.evidence.citation.documentChunkId,
        scenario.document.chunks[0]?.id
      )
      assert.strictEqual(scenario.exportArtifact.exportArtifact.status, "completed")
      if (!scenario.agentTrail || !scenario.chatTrail) {
        assert.fail("Expected the default artifact workflow to include agent and chat trails.")
      }
      assert.strictEqual(
        scenario.agentTrail.artifact.resourceId,
        scenario.exportArtifact.exportArtifact.id
      )
      assert.strictEqual(scenario.chatTrail.stream.agentRunId, scenario.agentTrail.completedRun.id)
      assert.deepStrictEqual(scenario.manifest.documentIds, [scenario.document.document.id])
      assert.deepStrictEqual(scenario.manifest.evidenceClaimIds, [scenario.evidence.claim.id])
      assert.deepStrictEqual(scenario.manifest.exportArtifactIds, [
        scenario.exportArtifact.exportArtifact.id,
      ])
      assert.deepStrictEqual(scenario.manifest.agentRunIds, [scenario.agentTrail.completedRun.id])
      assert.deepStrictEqual(scenario.manifest.chatIds, [scenario.chatTrail.chat.id])
      assert.ok(
        scenario.manifest.resources.some(
          (resource) =>
            resource.resourceType === "export_artifact" &&
            resource.resourceId === scenario.exportArtifact.exportArtifact.id
        )
      )
      assert.ok(
        scenario.manifest.cleanupHints.some(
          (hint) =>
            hint.resourceType === "organization" && hint.resourceId === scenario.organization.id
        )
      )
    })
  )

  it.effect("can omit optional chat and agent trails", () =>
    Effect.gen(function* () {
      const scenario = yield* createArtifactWorkflowExampleScenarioEffect({
        includeAgentTrail: false,
        includeChatTrail: false,
      })

      assert.strictEqual(scenario.agentTrail, null)
      assert.strictEqual(scenario.chatTrail, null)
      assert.deepStrictEqual(scenario.manifest.agentRunIds, [])
      assert.deepStrictEqual(scenario.manifest.chatIds, [])
      assert.strictEqual(scenario.manifest.metadataJson.includesAgentTrail, false)
      assert.strictEqual(scenario.manifest.metadataJson.includesChatTrail, false)
    })
  )

  it.effect("fails with a typed input error when no parsed chunks are available", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createArtifactWorkflowExampleScenarioEffect({
          documentChunks: [],
        })
      )

      assert.instanceOf(error, ExampleInputError)
      assert.strictEqual(error.field, "documentChunks")
    })
  )
})
