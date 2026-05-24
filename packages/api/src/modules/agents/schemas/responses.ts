import { z } from "@hono/zod-openapi"
import {
  agentApprovalRequestStatuses,
  agentProfileStatuses,
  agentRunEventKinds,
  agentRunOrigins,
  agentRunStatuses,
  agentRunStepKinds,
  agentRunStepStatuses,
  agentToolInvocationStatuses,
} from "@repo/agents"

import { agentActorResponseSchema, agentJsonObjectSchema } from "./shared.js"

export const agentProfileResponseSchema = z
  .object({
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    defaultModelProfile: z.string().openapi({
      example: "fast",
    }),
    description: z.string().nullable().openapi({
      example: "Handles questionnaire preparation.",
    }),
    id: z.string().openapi({
      example: "agent_profile_123",
    }),
    instructionsVersion: z.string().nullable().openapi({
      example: "v1",
    }),
    metadataJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        owner: "security",
      },
    }),
    name: z.string().openapi({
      example: "Questionnaire Assistant",
    }),
    organizationId: z.string().nullable().openapi({
      example: "org_123",
    }),
    slug: z.string().openapi({
      example: "questionnaire-assistant",
    }),
    status: z.enum(agentProfileStatuses).openapi({
      example: "active",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
  })
  .openapi("AgentProfile")

export const agentRunResponseSchema = z
  .object({
    agentProfileId: z.string().nullable().openapi({
      example: "agent_profile_123",
    }),
    allowedToolIdsJson: z.array(z.string()).openapi({
      example: ["documents.parse"],
    }),
    budgetJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        maxSteps: 8,
      },
    }),
    canceledAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    chatId: z.string().nullable().openapi({
      example: "chat_123",
    }),
    chatStreamId: z.string().nullable().openapi({
      example: "chatstream_123",
    }),
    correlationId: z.string().nullable().openapi({
      example: "corr_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    errorCode: z.string().nullable().openapi({
      example: null,
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    failedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "agent_run_123",
    }),
    idempotencyKey: z.string().nullable().openapi({
      example: "request_123",
    }),
    initiatingActor: agentActorResponseSchema,
    modelProfile: z.string().openapi({
      example: "fast",
    }),
    objective: z.string().openapi({
      example: "Draft questionnaire answers.",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    origin: z.enum(agentRunOrigins).openapi({
      example: "api",
    }),
    policyJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        requireApprovalForWrites: true,
      },
    }),
    requestId: z.string().nullable().openapi({
      example: "req_123",
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(agentRunStatuses).openapi({
      example: "running",
    }),
    triggerMessageId: z.string().nullable().openapi({
      example: "chatmsg_123",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    workflowRunId: z.string().nullable().openapi({
      example: null,
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentRun")

export const agentPermissionSnapshotResponseSchema = z
  .object({
    actor: agentActorResponseSchema,
    agentRunId: z.string().openapi({
      example: "agent_run_123",
    }),
    allowedToolIdsJson: z.array(z.string()).openapi({
      example: ["documents.parse"],
    }),
    approvalPolicyJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        requireApprovalForWrites: true,
      },
    }),
    budgetJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        maxSteps: 8,
      },
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "agent_perm_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    permissionsJson: z.array(z.string()).openapi({
      example: ["documents:read"],
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentPermissionSnapshot")

export const startAgentRunResponseSchema = z
  .object({
    permissionSnapshot: agentPermissionSnapshotResponseSchema,
    run: agentRunResponseSchema,
  })
  .openapi("StartAgentRunResponse")

export const agentRunStepResponseSchema = z
  .object({
    agentRunId: z.string().openapi({
      example: "agent_run_123",
    }),
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    approvalRequestId: z.string().nullable().openapi({
      example: null,
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    errorCode: z.string().nullable().openapi({
      example: null,
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    failedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "agent_step_123",
    }),
    kind: z.enum(agentRunStepKinds).openapi({
      example: "tool_call",
    }),
    metadataJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        provider: "fake",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    sequence: z.number().int().nonnegative().openapi({
      example: 1,
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(agentRunStepStatuses).openapi({
      example: "completed",
    }),
    summary: z.string().nullable().openapi({
      example: "Fetched document chunks.",
    }),
    title: z.string().openapi({
      example: "Fetch evidence",
    }),
    toolInvocationId: z.string().nullable().openapi({
      example: "agent_tool_123",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentRunStep")

export const agentToolInvocationResponseSchema = z
  .object({
    agentRunId: z.string().openapi({
      example: "agent_run_123",
    }),
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    approvalRequired: z.boolean().openapi({
      example: true,
    }),
    canceledAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    deniedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    errorCode: z.string().nullable().openapi({
      example: null,
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    failedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "agent_tool_123",
    }),
    inputHash: z.string().nullable().openapi({
      example: "sha256:input",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    outputHash: z.string().nullable().openapi({
      example: "sha256:output",
    }),
    redactedInputJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        documentId: "doc_123",
      },
    }),
    redactedOutputJson: agentJsonObjectSchema.nullable().openapi({
      example: null,
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(agentToolInvocationStatuses).openapi({
      example: "waiting_for_approval",
    }),
    toolCallId: z.string().nullable().openapi({
      example: "call_123",
    }),
    toolId: z.string().openapi({
      example: "documents.parse",
    }),
    toolName: z.string().openapi({
      example: "parseDocument",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentToolInvocation")

export const agentApprovalRequestResponseSchema = z
  .object({
    agentRunId: z.string().openapi({
      example: "agent_run_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    expiresAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "agent_approval_123",
    }),
    metadataJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        channel: "api",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    reason: z.string().openapi({
      example: "Tool modifies external state.",
    }),
    requestedByActor: agentActorResponseSchema,
    resolvedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    resolvedByUserId: z.string().nullable().openapi({
      example: null,
    }),
    status: z.enum(agentApprovalRequestStatuses).openapi({
      example: "pending",
    }),
    toolInvocationId: z.string().nullable().openapi({
      example: "agent_tool_123",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentApprovalRequest")

export const agentArtifactResponseSchema = z
  .object({
    agentRunId: z.string().openapi({
      example: "agent_run_123",
    }),
    artifactType: z.string().openapi({
      example: "document_summary",
    }),
    chatMessageId: z.string().nullable().openapi({
      example: "chatmsg_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    documentId: z.string().nullable().openapi({
      example: "doc_123",
    }),
    id: z.string().openapi({
      example: "agent_artifact_123",
    }),
    label: z.string().nullable().openapi({
      example: "Draft answers",
    }),
    metadataJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        source: "agent",
      },
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    resourceId: z.string().openapi({
      example: "doc_123",
    }),
    resourceType: z.string().openapi({
      example: "document",
    }),
    storageObjectId: z.string().nullable().openapi({
      example: "stobj_123",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentArtifact")

export const requestAgentToolApprovalResponseSchema = z
  .object({
    approval: agentApprovalRequestResponseSchema,
    toolInvocation: agentToolInvocationResponseSchema,
  })
  .openapi("RequestAgentToolApprovalResponse")

export const agentRunEventResponseSchema = z
  .object({
    agentRunId: z.string().openapi({
      example: "agent_run_123",
    }),
    id: z.string().openapi({
      example: "agent_step_123:recorded",
    }),
    kind: z.enum(agentRunEventKinds).openapi({
      example: "step.recorded",
    }),
    metadataJson: agentJsonObjectSchema.nullable().openapi({
      example: {
        runtime: "apps/ai",
      },
    }),
    occurredAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    resourceId: z.string().openapi({
      example: "agent_step_123",
    }),
    resourceType: z.string().openapi({
      example: "agent_run_step",
    }),
    sequence: z.number().int().nonnegative().openapi({
      example: 1,
    }),
    status: z.string().nullable().openapi({
      example: "completed",
    }),
    summary: z.string().nullable().openapi({
      example: "Fake execution completed.",
    }),
    title: z.string().nullable().openapi({
      example: "fake execution completed",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("AgentRunEvent")

export const agentRunEventListResponseSchema = z
  .object({
    events: z.array(agentRunEventResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("AgentRunEventListResponse")

export const agentRunStepListResponseSchema = z
  .object({
    steps: z.array(agentRunStepResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("AgentRunStepListResponse")

export const agentToolInvocationListResponseSchema = z
  .object({
    toolInvocations: z.array(agentToolInvocationResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("AgentToolInvocationListResponse")

export const agentArtifactListResponseSchema = z
  .object({
    artifacts: z.array(agentArtifactResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("AgentArtifactListResponse")

export const agentRunListResponseSchema = z
  .object({
    runs: z.array(agentRunResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("AgentRunListResponse")

export type AgentApprovalRequestResponse = z.infer<typeof agentApprovalRequestResponseSchema>
export type AgentArtifactListResponse = z.infer<typeof agentArtifactListResponseSchema>
export type AgentArtifactResponse = z.infer<typeof agentArtifactResponseSchema>
export type AgentPermissionSnapshotResponse = z.infer<typeof agentPermissionSnapshotResponseSchema>
export type AgentProfileResponse = z.infer<typeof agentProfileResponseSchema>
export type AgentRunEventListResponse = z.infer<typeof agentRunEventListResponseSchema>
export type AgentRunEventResponse = z.infer<typeof agentRunEventResponseSchema>
export type AgentRunListResponse = z.infer<typeof agentRunListResponseSchema>
export type AgentRunResponse = z.infer<typeof agentRunResponseSchema>
export type AgentRunStepListResponse = z.infer<typeof agentRunStepListResponseSchema>
export type AgentRunStepResponse = z.infer<typeof agentRunStepResponseSchema>
export type AgentToolInvocationListResponse = z.infer<typeof agentToolInvocationListResponseSchema>
export type AgentToolInvocationResponse = z.infer<typeof agentToolInvocationResponseSchema>
export type RequestAgentToolApprovalResponse = z.infer<
  typeof requestAgentToolApprovalResponseSchema
>
export type StartAgentRunResponse = z.infer<typeof startAgentRunResponseSchema>
