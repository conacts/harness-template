import { exportToolSurfaceIds, exportToolSurfaceNames } from "@repo/exports"
import { Effect } from "effect"

import { JourneyAssertionError, JourneySetupError, type JourneyError } from "../errors.js"
import type { OrganizationAdminWorkspaceJourney } from "../scenario.js"
import {
  completeAgentRunStep,
  createAgentProfileStep,
  executeMarkdownExportToolStep,
  getExportStep,
  getStorageObjectStep,
  getExportMutationStateStep,
  listAgentRunsStep,
  recordAgentArtifactStep,
  recordAgentStepStep,
  recordAgentToolInvocationStep,
  startAgentRunStep,
  type AgentArtifactJourneyStep,
  type AgentProfileJourneyStep,
  type AgentRunJourneyStep,
  type AgentRunListJourneyStep,
  type AgentRunStepJourneyStep,
  type AgentToolInvocationJourneyStep,
  type ExportArtifactJourneyStep,
  type ExportMutationStateJourneyStep,
  type StorageObjectJourneyStep,
} from "../steps/index.js"
import { expectRejectedJourneyStepEffect } from "./api-failure.js"
import { runJourneyStepEffect } from "./effect.js"

export type CreateAgentMarkdownExportToolFlowInput = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type CreateAgentMarkdownExportToolFlowResult = {
  readonly artifact: AgentArtifactJourneyStep
  readonly completedRun: AgentRunJourneyStep
  readonly completedTool: AgentToolInvocationJourneyStep
  readonly exportArtifact: ExportArtifactJourneyStep
  readonly listedRuns: AgentRunListJourneyStep
  readonly pendingTool: AgentToolInvocationJourneyStep
  readonly profile: AgentProfileJourneyStep
  readonly startedRun: AgentRunJourneyStep
  readonly storageObject: StorageObjectJourneyStep
  readonly toolResultStep: AgentRunStepJourneyStep
}

export type CreateAgentMarkdownExportToolFlow = (
  input: CreateAgentMarkdownExportToolFlowInput
) => Effect.Effect<CreateAgentMarkdownExportToolFlowResult, JourneyError>

export type ExpectAgentMarkdownExportForeignSourceDeniedFlowInput = {
  readonly foreignAgentRunId: string
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export type ExpectAgentMarkdownExportForeignSourceDeniedFlowResult = {
  readonly denialTag: "ExportSourceResourceNotFoundError"
  readonly mutationState: ExportMutationStateJourneyStep
}

const exportToolCallId = "journey_export_tool_1"

export const createAgentMarkdownExportToolFlow: CreateAgentMarkdownExportToolFlow = Effect.fn(
  "journeys.flows.createAgentMarkdownExportTool"
)(function* (input: CreateAgentMarkdownExportToolFlowInput) {
  const { scenario } = input
  const profile = yield* runJourneyStepEffect("create export agent profile", () =>
    createAgentProfileStep(scenario.api, {
      defaultModelProfile: "fast",
      description: "Creates Markdown export artifacts through a product tool.",
      name: "Export Tool Agent",
      slug: `export-tool-agent-${scenario.organizationId.slice(-8)}`,
    })
  )
  const startedRun = yield* runJourneyStepEffect("start export tool agent run", () =>
    startAgentRunStep(scenario.api, {
      agentProfileId: profile.id,
      allowedToolIds: [exportToolSurfaceIds.createMarkdownExport],
      objective: "Create a Markdown export artifact from prepared agent content.",
      origin: "api",
      permissions: ["export_artifact:create"],
      workspaceId: scenario.workspaceId,
    })
  )
  const toolInput = {
    body: [
      "## Agent Export",
      "",
      "This Markdown artifact was produced through the exports.create_markdown tool.",
    ].join("\n"),
    sourceResource: {
      id: startedRun.id,
      type: "agent_run",
    },
    title: "Agent Markdown Export",
  }
  const pendingTool = yield* runJourneyStepEffect("preflight export tool invocation", () =>
    recordAgentToolInvocationStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        input: toolInput,
        redactedInputJson: {
          present: true,
          toolCallId: exportToolCallId,
          toolId: exportToolSurfaceIds.createMarkdownExport,
        },
        status: "pending",
        toolCallId: exportToolCallId,
        toolId: exportToolSurfaceIds.createMarkdownExport,
        toolName: exportToolSurfaceNames.createMarkdownExport,
      },
    })
  )
  const toolOutput = yield* runJourneyStepEffect("execute markdown export tool", () =>
    executeMarkdownExportToolStep({
      context: {
        actor: {
          id: startedRun.id,
          type: "agent",
        },
        agentRunId: startedRun.id,
        authorization: {
          actor: {
            agentProfileId: profile.id,
            agentRunId: startedRun.id,
            organizationId: scenario.organizationId,
            type: "agent",
            workspaceId: scenario.workspaceId,
          },
          allowedActionIds: ["exports.create"],
          permissionGrants: [{ permissions: ["create"], resource: "export_artifact" }],
        },
        chatId: null,
        correlationId: `journey-${startedRun.id}`,
        idempotencyKey: null,
        messageId: null,
        organizationId: scenario.organizationId,
        requestId: null,
        workspaceId: scenario.workspaceId,
        workflowRunId: null,
      },
      input: toolInput,
    })
  )

  scenario.trackStorageObjectId(toolOutput.storageObjectId)

  const completedTool = yield* runJourneyStepEffect("record completed export tool invocation", () =>
    recordAgentToolInvocationStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        input: toolInput,
        output: toolOutput,
        redactedInputJson: {
          present: true,
          toolCallId: exportToolCallId,
          toolId: exportToolSurfaceIds.createMarkdownExport,
        },
        redactedOutputJson: {
          exportArtifactId: toolOutput.exportArtifactId,
          storageObjectId: toolOutput.storageObjectId,
          toolCallId: exportToolCallId,
          toolId: exportToolSurfaceIds.createMarkdownExport,
        },
        status: "completed",
        toolCallId: exportToolCallId,
        toolId: exportToolSurfaceIds.createMarkdownExport,
        toolName: exportToolSurfaceNames.createMarkdownExport,
      },
    })
  )
  const toolResultStep = yield* runJourneyStepEffect("record export tool result step", () =>
    recordAgentStepStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        kind: "tool_result",
        sequence: 0,
        status: "completed",
        title: "Created Markdown export artifact",
        toolInvocationId: completedTool.id,
      },
    })
  )
  const artifact = yield* runJourneyStepEffect("record export agent artifact", () =>
    recordAgentArtifactStep(scenario.api, {
      agentRunId: startedRun.id,
      values: {
        artifactType: "markdown_export",
        label: "Agent Markdown Export",
        metadataJson: {
          toolId: exportToolSurfaceIds.createMarkdownExport,
          toolName: exportToolSurfaceNames.createMarkdownExport,
        },
        resourceId: toolOutput.exportArtifactId,
        resourceType: "export_artifact",
        storageObjectId: toolOutput.storageObjectId,
      },
    })
  )
  const completedRun = yield* runJourneyStepEffect("complete export tool agent run", () =>
    completeAgentRunStep(scenario.api, {
      agentRunId: startedRun.id,
    })
  )
  const exportArtifact = yield* runJourneyStepEffect("get agent-created markdown export", () =>
    getExportStep(scenario.api, {
      exportId: toolOutput.exportArtifactId,
      query: {
        organizationId: scenario.organizationId,
      },
    })
  )
  const storageObject = yield* runJourneyStepEffect("get agent-created export storage object", () =>
    getStorageObjectStep({
      organizationId: scenario.organizationId,
      storageObjectId: toolOutput.storageObjectId,
    })
  )
  const listedRuns = yield* runJourneyStepEffect("list export tool agent runs", () =>
    listAgentRunsStep(scenario.api, {
      limit: 10,
      status: "completed",
      workspaceId: scenario.workspaceId,
    })
  )

  return {
    artifact,
    completedRun,
    completedTool,
    exportArtifact,
    listedRuns,
    pendingTool,
    profile,
    startedRun,
    storageObject,
    toolResultStep,
  }
})

export const expectAgentMarkdownExportForeignSourceDeniedFlow = Effect.fn(
  "journeys.flows.expectAgentMarkdownExportForeignSourceDenied"
)(function* (input: ExpectAgentMarkdownExportForeignSourceDeniedFlowInput) {
  const profile = yield* runJourneyStepEffect("create foreign-source export agent profile", () =>
    createAgentProfileStep(input.scenario.api, {
      defaultModelProfile: "fast",
      name: "Foreign Source Export Agent",
      slug: `foreign-source-export-${input.scenario.organizationId.slice(-8)}`,
    })
  )
  const run = yield* runJourneyStepEffect("start foreign-source export agent run", () =>
    startAgentRunStep(input.scenario.api, {
      agentProfileId: profile.id,
      allowedToolIds: [exportToolSurfaceIds.createMarkdownExport],
      objective: "Attempt to export a caller-supplied foreign agent run.",
      origin: "api",
      permissions: ["export_artifact:create"],
      workspaceId: input.scenario.workspaceId,
    })
  )
  const denied = yield* expectRejectedJourneyStepEffect(
    "reject markdown export tool with foreign agent run",
    () =>
      executeMarkdownExportToolStep({
        context: {
          actor: { id: run.id, type: "agent" },
          agentRunId: run.id,
          authorization: {
            actor: {
              agentProfileId: profile.id,
              agentRunId: run.id,
              organizationId: input.scenario.organizationId,
              type: "agent",
              workspaceId: input.scenario.workspaceId,
            },
            allowedActionIds: ["exports.create"],
            permissionGrants: [{ permissions: ["create"], resource: "export_artifact" }],
          },
          chatId: null,
          correlationId: `journey-${run.id}`,
          idempotencyKey: null,
          messageId: null,
          organizationId: input.scenario.organizationId,
          requestId: null,
          workspaceId: input.scenario.workspaceId,
          workflowRunId: null,
        },
        input: {
          body: "## Foreign Agent Run\n\nThis request must not create export state.",
          sourceResource: { id: input.foreignAgentRunId, type: "agent_run" },
          title: "Foreign Agent Run Export",
        },
      })
  )

  if (
    !(denied instanceof JourneySetupError) ||
    !isTaggedError(denied.cause, "ExportSourceResourceNotFoundError")
  ) {
    return yield* Effect.fail(
      new JourneyAssertionError({
        actual: denied,
        expectation: "ExportSourceResourceNotFoundError",
        label: "foreign agent export source denial",
      })
    )
  }

  const mutationState = yield* runJourneyStepEffect(
    "read foreign agent source export mutation state",
    () => getExportMutationStateStep({ organizationId: input.scenario.organizationId })
  )

  return {
    denialTag: "ExportSourceResourceNotFoundError",
    mutationState,
  }
})

function isTaggedError(value: unknown, tag: string): value is { readonly _tag: string } {
  return typeof value === "object" && value !== null && "_tag" in value && value._tag === tag
}
