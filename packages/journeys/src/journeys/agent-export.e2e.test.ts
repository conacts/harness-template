import { exportToolSurfaceIds } from "@repo/exports"
import { Effect } from "effect"

import { createAgentMarkdownExportToolFlow, expectAuditActionsFlow } from "../flows/index.js"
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
})
