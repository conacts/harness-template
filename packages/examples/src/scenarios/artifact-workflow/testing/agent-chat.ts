import { Effect } from "effect"

import type { AccessPermissionGrant } from "@repo/access"
import {
  createAgentsService,
  createAgentArtifactLinkValidator,
  type AgentOrganizationContext,
  type AgentArtifactRecord,
  type AgentPermissionSnapshotRecord,
  type AgentProfileRecord,
  type AgentRunRecord,
  type AgentRunStepRecord,
  type AgentToolInvocationRecord,
} from "@repo/agents"
import {
  createChatExecutionLinkValidator,
  createChatService,
  type ChatMessageRecord,
  type ChatOrganizationContext,
  type ChatParticipantRecord,
  type ChatRecord,
  type ChatStreamRecord,
} from "@repo/chat"
import {
  createExportsService,
  createRegisteredMarkdownExportTool,
  exportToolSurfaceIds,
  exportToolSurfaceNames,
} from "@repo/exports"
import type { StorageService } from "@repo/storage"
import { createToolsService } from "@repo/tools"

import type { MaterializedArtifactWorkflowExport } from "./export-artifact.js"
import type { ArtifactWorkflowActor, ArtifactWorkflowAuditContext } from "./types.js"
import { createSequenceIdFactory } from "./utilities.js"

export type MaterializedArtifactWorkflowAgentChat = {
  readonly agentArtifact: AgentArtifactRecord
  readonly agentPermissionSnapshot: AgentPermissionSnapshotRecord
  readonly agentProfile: AgentProfileRecord
  readonly agentRun: AgentRunRecord
  readonly agentRunStep: AgentRunStepRecord
  readonly agentToolInvocation: AgentToolInvocationRecord
  readonly chat: ChatRecord
  readonly chatAgentParticipant: ChatParticipantRecord
  readonly chatAssistantMessage: ChatMessageRecord
  readonly chatStream: ChatStreamRecord
  readonly chatUserMessage: ChatMessageRecord
  readonly chatUserParticipant: ChatParticipantRecord
  readonly context: {
    readonly agent: AgentOrganizationContext
    readonly chat: ChatOrganizationContext
  }
}

export const materializeArtifactWorkflowAgentChatEffect = Effect.fn(
  "examples.local.materializeArtifactWorkflowAgentChat"
)(function* (input: {
  readonly actor: ArtifactWorkflowActor
  readonly auditContext: ArtifactWorkflowAuditContext
  readonly exportResult: MaterializedArtifactWorkflowExport
  readonly organizationId: string
  readonly runId: string
  readonly storageService: StorageService
  readonly userId: string
  readonly workspaceId: string
}) {
  const agentToolsService = createToolsService({
    tools: [
      createRegisteredMarkdownExportTool(
        createExportsService({
          storage: input.storageService,
        })
      ),
    ],
  })
  const agentsService = createAgentsService({
    artifactLinks: createAgentArtifactLinkValidator({
      exportArtifact: (link) =>
        Effect.succeed(
          link.resourceId === input.exportResult.exportArtifact.id
            ? {
                organizationId: input.exportResult.exportArtifact.organizationId,
                workspaceId: input.exportResult.exportArtifact.workspaceId,
              }
            : null
        ),
      storageObject: (link) =>
        Effect.succeed(
          link.resourceId === input.exportResult.exportStorageObject.id
            ? { organizationId: input.organizationId }
            : null
        ),
    }),
    createArtifactId: createSequenceIdFactory(`agent_artifact_examples_int_${input.runId}`),
    createPermissionSnapshotId: createSequenceIdFactory(`agent_perm_examples_int_${input.runId}`),
    createProfileId: createSequenceIdFactory(`agent_profile_examples_int_${input.runId}`),
    createRunId: createSequenceIdFactory(`agent_run_examples_int_${input.runId}`),
    createStepId: createSequenceIdFactory(`agent_step_examples_int_${input.runId}`),
    createToolInvocationId: createSequenceIdFactory(`agent_tool_examples_int_${input.runId}`),
    tools: agentToolsService,
  })
  const agentContext = {
    actor: input.actor,
    authorization: {
      actor: {
        organizationId: input.organizationId,
        type: "user",
        userId: input.actor.id,
        workspaceId: input.workspaceId,
      },
      permissionGrants: createAgentPermissionGrants(),
    },
    correlationId: input.auditContext.correlationId,
    organizationId: input.organizationId,
    requestId: input.auditContext.requestId,
    workspaceId: input.workspaceId,
  } satisfies AgentOrganizationContext
  const profile = yield* agentsService.createAgentProfileEffect(agentContext, {
    defaultModelProfile: "fast",
    description: "Materialized artifact workflow test profile.",
    name: "Artifact Workflow Agent",
    slug: `artifact-workflow-${input.runId}`,
  })
  const chatService = createChatService({
    createChatId: createSequenceIdFactory(`chat_examples_int_${input.runId}`),
    createMessageId: createSequenceIdFactory(`chatmsg_examples_int_${input.runId}`),
    createParticipantId: createSequenceIdFactory(`chatpart_examples_int_${input.runId}`),
    createStreamId: createSequenceIdFactory(`chatstream_examples_int_${input.runId}`),
    executionLinks: createChatExecutionLinkValidator({
      agentRuns: {
        getAgentRunTargetEffect: ({ agentRunId, organizationId }) =>
          agentsService.getAgentResourceLinkTargetEffect({
            organizationId,
            resourceId: agentRunId,
            resourceType: "agent_run",
          }),
      },
    }),
  })
  const chatContext = {
    actor: input.actor,
    authorization: {
      actor: {
        organizationId: input.organizationId,
        type: "user",
        userId: input.actor.id,
      },
      permissionGrants: [
        { permissions: ["create", "read"], resource: "chat" },
        { permissions: ["create", "read"], resource: "chat_message" },
        { permissions: ["create"], resource: "chat_participant" },
        { permissions: ["create", "update"], resource: "chat_stream" },
      ],
    },
    context: input.auditContext,
    organizationId: input.organizationId,
    workspaceId: input.workspaceId,
  } satisfies ChatOrganizationContext
  const chat = yield* chatService.createChatEffect(chatContext, {
    ownerUserId: input.userId,
    title: "Evidence Packet Request",
    visibility: "private",
    workspaceId: input.workspaceId,
  })
  const chatUserParticipant = yield* chatService.addChatParticipantEffect(chatContext, {
    chatId: chat.id,
    participantType: "user",
    userId: input.userId,
    workspaceId: input.workspaceId,
  })
  const chatAgentParticipant = yield* chatService.addChatParticipantEffect(chatContext, {
    agentProfileId: profile.id,
    chatId: chat.id,
    displayName: "Artifact Workflow Agent",
    participantType: "agent",
    workspaceId: input.workspaceId,
  })
  const userMessage = yield* chatService.postChatMessageEffect(chatContext, {
    chatId: chat.id,
    parts: [
      {
        text: "Create an evidence packet.",
        type: "text",
      },
    ],
    role: "user",
    source: "human",
    workspaceId: input.workspaceId,
  })
  const startedRun = yield* agentsService.startAgentRunEffect(agentContext, {
    agentProfileId: profile.id,
    allowedToolIds: [exportToolSurfaceIds.createMarkdownExport],
    chatId: chat.id,
    modelProfile: "fast",
    objective: "Create a Markdown evidence packet.",
    origin: "chat",
    permissions: ["export_artifact:create"],
    triggerMessageId: userMessage.id,
    workspaceId: input.workspaceId,
  })
  const stream = yield* chatService.startChatStreamEffect(chatContext, {
    agentRunId: startedRun.run.id,
    chatId: chat.id,
    workspaceId: input.workspaceId,
  })
  const toolInvocation = yield* agentsService.recordAgentToolInvocationEffect(agentContext, {
    agentRunId: startedRun.run.id,
    output: {
      byteSize: input.exportResult.exportArtifact.byteSize,
      checksumSha256: input.exportResult.exportArtifact.checksumSha256,
      exportArtifactId: input.exportResult.exportArtifact.id,
      fileName: input.exportResult.exportArtifact.fileName,
      format: "markdown",
      mimeType: "text/markdown",
      organizationId: input.exportResult.exportArtifact.organizationId,
      sourceResource: {
        id: input.exportResult.exportArtifact.sourceResourceId,
        type: input.exportResult.exportArtifact.sourceResourceType,
      },
      status: "completed",
      storageObjectId: input.exportResult.exportStorageObject.id,
      title: input.exportResult.exportArtifact.title,
      workspaceId: input.exportResult.exportArtifact.workspaceId,
    },
    redactedOutputJson: {
      exportArtifactId: input.exportResult.exportArtifact.id,
      status: "completed",
    },
    status: "completed",
    toolCallId: `tool_call_examples_int_${input.runId}`,
    toolId: exportToolSurfaceIds.createMarkdownExport,
    toolName: exportToolSurfaceNames.createMarkdownExport,
  })
  const agentRunStep = yield* agentsService.recordAgentStepEffect(agentContext, {
    agentRunId: startedRun.run.id,
    kind: "tool_call",
    sequence: 0,
    status: "completed",
    summary: "Created Markdown evidence packet.",
    title: "Create Markdown export",
    toolInvocationId: toolInvocation.id,
  })
  const agentArtifact = yield* agentsService.recordAgentArtifactEffect(agentContext, {
    agentRunId: startedRun.run.id,
    artifactType: "export",
    label: input.exportResult.exportArtifact.title,
    resourceId: input.exportResult.exportArtifact.id,
    resourceType: "export_artifact",
    storageObjectId: input.exportResult.exportStorageObject.id,
  })
  const completedRun = yield* agentsService.completeAgentRunEffect(agentContext, {
    agentRunId: startedRun.run.id,
  })
  const assistantMessage = yield* chatService.postChatMessageEffect(chatContext, {
    agentRunId: completedRun.id,
    chatId: chat.id,
    parts: [
      {
        exportArtifactId: input.exportResult.exportArtifact.id,
        text: "I created the evidence packet.",
        type: "text",
      },
    ],
    role: "assistant",
    source: "agent",
    workspaceId: input.workspaceId,
  })
  const completedStream = yield* chatService.completeChatStreamEffect(chatContext, {
    chatId: chat.id,
    responseMessageId: assistantMessage.id,
    streamId: stream.id,
  })

  return {
    agentArtifact,
    agentPermissionSnapshot: startedRun.permissionSnapshot,
    agentProfile: profile,
    agentRun: completedRun,
    agentRunStep,
    agentToolInvocation: toolInvocation,
    chat,
    chatAgentParticipant,
    chatAssistantMessage: assistantMessage,
    chatStream: completedStream,
    chatUserMessage: userMessage,
    chatUserParticipant,
    context: {
      agent: agentContext,
      chat: chatContext,
    },
  } satisfies MaterializedArtifactWorkflowAgentChat
})

function createAgentPermissionGrants(): readonly AccessPermissionGrant[] {
  return [
    { permissions: ["create", "update"], resource: "agent_approval" },
    { permissions: ["create"], resource: "agent_artifact" },
    { permissions: ["create"], resource: "agent_profile" },
    { permissions: ["create", "read", "update"], resource: "agent_run" },
    { permissions: ["invoke"], resource: "agent_tool" },
    { permissions: ["create"], resource: "export_artifact" },
  ]
}
