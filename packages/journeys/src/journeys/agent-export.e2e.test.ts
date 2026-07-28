import { exportToolSurfaceIds } from "@repo/exports"
import { Effect } from "effect"

import {
  createAgentMarkdownExportToolFlow,
  expectAgentMarkdownExportForeignSourceDeniedFlow,
  expectAuditActionsFlow,
} from "../flows/index.js"
import { JourneyHttpError } from "../errors.js"
import { createOrganizationAdminWorkspaceJourney } from "../scenario.js"
import { createAgentProfileStep, startAgentRunStep } from "../steps/index.js"
import { describe, expect, test } from "../test.js"

describe("agent export tool journey", () => {
  test("creates a Markdown export through an agent tool invocation", async ({ scenario }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const agentExport = yield* createAgentMarkdownExportToolFlow({ scenario })
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "agent.artifact.recorded",
            "agent.profile.created",
            "agent.run.completed",
            "agent.run.started",
            "agent.run.step.recorded",
            "agent.tool.invoked",
            "export.completed",
            "export.created",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...agentExport,
          auditActions: audit.actions,
        }
      })
    )

    expect(result.profile.organizationId).toBe(scenario.organizationId)
    expect(result.startedRun.allowedToolIds).toEqual([exportToolSurfaceIds.createMarkdownExport])
    expect(result.pendingTool.status).toBe("pending")
    expect(result.completedTool.id).toBe(result.pendingTool.id)
    expect(result.completedTool.status).toBe("completed")
    expect(result.toolResultStep.toolInvocationId).toBe(result.completedTool.id)
    expect(result.toolResultStep.status).toBe("completed")
    expect(result.artifact.resourceType).toBe("export_artifact")
    expect(result.artifact.resourceId).toBe(result.exportArtifact.id)
    expect(result.artifact.storageObjectId).toBe(result.storageObject.id)
    expect(result.completedRun.status).toBe("completed")
    expect(result.listedRuns.runs.map((run) => run.id)).toContain(result.completedRun.id)
    expect(result.exportArtifact.organizationId).toBe(scenario.organizationId)
    expect(result.exportArtifact.workspaceId).toBe(scenario.workspaceId)
    expect(result.exportArtifact.status).toBe("completed")
    expect(result.exportArtifact.format).toBe("markdown")
    expect(result.exportArtifact.mimeType).toBe("text/markdown")
    expect(result.exportArtifact.sourceResource).toEqual({
      id: result.startedRun.id,
      type: "agent_run",
    })
    expect(result.exportArtifact.storageObjectId).toBe(result.storageObject.id)
    expect(result.exportArtifact.byteSize).toBe(result.storageObject.byteSize)
    expect(result.exportArtifact.checksumSha256).toBe(result.storageObject.checksumSha256)
    expect(result.storageObject.organizationId).toBe(scenario.organizationId)
    expect(result.storageObject.status).toBe("available")
    expect(result.storageObject.purpose).toBe("export")
    expect(result.storageObject.contentType).toBe("text/markdown")
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "agent.artifact.recorded",
        "agent.profile.created",
        "agent.run.completed",
        "agent.run.started",
        "agent.run.step.recorded",
        "agent.tool.invoked",
        "export.completed",
        "export.created",
        "workspace.created",
      ])
    )
  })

  test("denies a substituted foreign export artifact before recording the agent artifact", async ({
    scenario,
  }) => {
    const foreignScenario = await createOrganizationAdminWorkspaceJourney()

    try {
      const foreign = await Effect.runPromise(
        createAgentMarkdownExportToolFlow({ scenario: foreignScenario })
      )
      const profile = await createAgentProfileStep(scenario.api, {
        defaultModelProfile: "fast",
        name: "Link Validation Agent",
        slug: `link-validation-${scenario.organizationId.slice(-8)}`,
      })
      const run = await startAgentRunStep(scenario.api, {
        agentProfileId: profile.id,
        objective: "Validate a caller-supplied artifact link.",
        origin: "api",
        workspaceId: scenario.workspaceId,
      })

      const error = await scenario.api
        .recordAgentArtifact(
          { agentRunId: run.id },
          {
            artifactType: "markdown_export",
            resourceId: foreign.exportArtifact.id,
            resourceType: "export_artifact",
            storageObjectId: foreign.storageObject.id,
          }
        )
        .catch((cause: unknown) => cause)

      expect(error).toBeInstanceOf(JourneyHttpError)
      if (!(error instanceof JourneyHttpError)) {
        throw new Error("Expected a journey HTTP error for a foreign artifact link.")
      }
      expect(error.body).toContain('"code":"AGENT_ARTIFACT_LINK_NOT_FOUND"')
      expect(error.status).toBe(404)
    } finally {
      await foreignScenario.cleanup()
    }
  })

  test("denies a substituted foreign agent run before export side effects", async ({
    scenario,
  }) => {
    const foreignScenario = await createOrganizationAdminWorkspaceJourney()

    try {
      const foreignProfile = await createAgentProfileStep(foreignScenario.api, {
        defaultModelProfile: "fast",
        name: "Foreign Export Source Agent",
        slug: `foreign-export-source-${foreignScenario.organizationId.slice(-8)}`,
      })
      const foreignRun = await startAgentRunStep(foreignScenario.api, {
        agentProfileId: foreignProfile.id,
        objective: "Provide a foreign source resource for denial proof.",
        origin: "api",
        workspaceId: foreignScenario.workspaceId,
      })
      const result = await Effect.runPromise(
        expectAgentMarkdownExportForeignSourceDeniedFlow({
          foreignAgentRunId: foreignRun.id,
          scenario,
        })
      )

      expect(result.denialTag).toBe("ExportSourceResourceNotFoundError")
      expect(result.mutationState).toEqual({
        auditActions: [],
        exportArtifactIds: [],
        exportStorageObjectIds: [],
      })
    } finally {
      await foreignScenario.cleanup()
    }
  })
})
