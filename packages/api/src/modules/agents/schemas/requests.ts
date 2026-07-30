import { z } from "@hono/zod-openapi"
import {
  agentRunOrigins,
  agentRunStatuses,
  agentRunStepKinds,
  agentRunStepStatuses,
  agentToolInvocationStatuses,
} from "@repo/agents"

import {
  agentJsonObjectSchema,
  agentJsonValueSchema,
  nonBlankStringSchema,
  nullableDateTimeStringSchema,
  resolvedApprovalStatuses,
} from "./shared.js"

export const createAgentProfileRequestSchema = z
  .object({
    defaultModelProfile: nonBlankStringSchema.openapi({
      example: "fast",
    }),
    description: nonBlankStringSchema.nullable().optional().openapi({
      example: "Handles questionnaire preparation.",
    }),
    instructionsVersion: nonBlankStringSchema.nullable().optional().openapi({
      example: "v1",
    }),
    metadataJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          owner: "security",
        },
      }),
    name: nonBlankStringSchema.openapi({
      example: "Questionnaire Assistant",
    }),
    slug: nonBlankStringSchema.openapi({
      example: "questionnaire-assistant",
    }),
  })
  .openapi("CreateAgentProfileRequest")

export const startAgentRunRequestSchema = z
  .object({
    agentProfileId: nonBlankStringSchema.nullable().optional().openapi({
      example: "agent_profile_123",
    }),
    allowedToolIds: z
      .array(nonBlankStringSchema)
      .optional()
      .openapi({
        example: ["documents.parse"],
      }),
    approvalPolicyJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          requireApprovalForWrites: true,
        },
      }),
    budgetJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          maxSteps: 8,
        },
      }),
    chatId: nonBlankStringSchema.nullable().optional().openapi({
      example: "chat_123",
    }),
    chatStreamId: nonBlankStringSchema.nullable().optional().openapi({
      example: "chatstream_123",
    }),
    correlationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "corr_123",
    }),
    idempotencyKey: nonBlankStringSchema.nullable().optional().openapi({
      example: "request_123",
    }),
    modelProfile: nonBlankStringSchema.nullable().optional().openapi({
      example: "fast",
    }),
    objective: nonBlankStringSchema.openapi({
      example: "Draft questionnaire answers.",
    }),
    origin: z.enum(agentRunOrigins).openapi({
      example: "api",
    }),
    permissions: z
      .array(nonBlankStringSchema)
      .optional()
      .openapi({
        example: ["documents:read"],
      }),
    policyJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          mode: "read_only",
        },
      }),
    requestId: nonBlankStringSchema.nullable().optional().openapi({
      example: "req_123",
    }),
    triggerMessageId: nonBlankStringSchema.nullable().optional().openapi({
      example: "chatmsg_123",
    }),
    workflowRunId: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("StartAgentRunRequest")

export const recordAgentStepRequestSchema = z
  .object({
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    approvalRequestId: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    completedAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    errorMessage: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    failedAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    kind: z.enum(agentRunStepKinds).openapi({
      example: "tool_call",
    }),
    metadataJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          provider: "fake",
        },
      }),
    sequence: z.number().int().nonnegative().openapi({
      example: 1,
    }),
    startedAt: nullableDateTimeStringSchema.optional().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(agentRunStepStatuses).openapi({
      example: "completed",
    }),
    summary: nonBlankStringSchema.nullable().optional().openapi({
      example: "Fetched document chunks.",
    }),
    title: nonBlankStringSchema.openapi({
      example: "Fetch evidence",
    }),
    toolInvocationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "agent_tool_123",
    }),
  })
  .openapi("RecordAgentStepRequest")

export const recordAgentToolInvocationRequestSchema = z
  .object({
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    approvalRequired: z.boolean().optional().openapi({
      example: true,
    }),
    canceledAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    completedAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    deniedAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    errorMessage: nonBlankStringSchema.nullable().optional().openapi({
      example: null,
    }),
    failedAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    input: agentJsonValueSchema.optional().openapi({
      example: {
        documentId: "doc_123",
      },
    }),
    inputHash: nonBlankStringSchema.nullable().optional().openapi({
      example: "sha256:input",
    }),
    output: agentJsonValueSchema.optional().openapi({
      example: {
        ok: true,
      },
    }),
    outputHash: nonBlankStringSchema.nullable().optional().openapi({
      example: "sha256:output",
    }),
    redactedInputJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          documentId: "doc_123",
        },
      }),
    redactedOutputJson: agentJsonObjectSchema.nullable().optional().openapi({
      example: null,
    }),
    startedAt: nullableDateTimeStringSchema.optional().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(agentToolInvocationStatuses).optional().openapi({
      example: "waiting_for_approval",
    }),
    toolCallId: nonBlankStringSchema.nullable().optional().openapi({
      example: "call_123",
    }),
    toolId: nonBlankStringSchema.openapi({
      example: "documents.parse",
    }),
    toolName: nonBlankStringSchema.optional().openapi({
      example: "parseDocument",
    }),
  })
  .openapi("RecordAgentToolInvocationRequest")

export const requestAgentApprovalRequestSchema = z
  .object({
    expiresAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    metadataJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          channel: "api",
        },
      }),
    reason: nonBlankStringSchema.openapi({
      example: "Tool modifies external state.",
    }),
    toolInvocationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "agent_tool_123",
    }),
  })
  .openapi("RequestAgentApprovalRequest")

export const requestAgentToolApprovalRequestSchema = z
  .object({
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    expiresAt: nullableDateTimeStringSchema.optional().openapi({
      example: null,
    }),
    input: agentJsonValueSchema.optional().openapi({
      example: {
        documentId: "doc_123",
      },
    }),
    inputHash: nonBlankStringSchema.nullable().optional().openapi({
      example: "sha256:input",
    }),
    metadataJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          channel: "api",
        },
      }),
    reason: nonBlankStringSchema.openapi({
      example: "Tool modifies external state.",
    }),
    redactedInputJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          documentId: "doc_123",
        },
      }),
    toolCallId: nonBlankStringSchema.openapi({
      example: "call_123",
    }),
    toolId: nonBlankStringSchema.openapi({
      example: "documents.parse",
    }),
    toolName: nonBlankStringSchema.optional().openapi({
      example: "parseDocument",
    }),
  })
  .openapi("RequestAgentToolApprovalRequest")

export const resolveAgentApprovalRequestSchema = z
  .object({
    resolvedByUserId: nonBlankStringSchema.nullable().optional().openapi({
      example: "user_123",
    }),
    status: z.enum(resolvedApprovalStatuses).openapi({
      example: "approved",
    }),
  })
  .openapi("ResolveAgentApprovalRequest")

export const recordAgentArtifactRequestSchema = z
  .object({
    artifactType: nonBlankStringSchema.openapi({
      example: "document_summary",
    }),
    chatMessageId: nonBlankStringSchema.nullable().optional().openapi({
      example: "chatmsg_123",
    }),
    documentId: nonBlankStringSchema.nullable().optional().openapi({
      example: "doc_123",
    }),
    label: nonBlankStringSchema.nullable().optional().openapi({
      example: "Draft answers",
    }),
    metadataJson: agentJsonObjectSchema
      .nullable()
      .optional()
      .openapi({
        example: {
          source: "agent",
        },
      }),
    resourceId: nonBlankStringSchema.openapi({
      example: "doc_123",
    }),
    resourceType: nonBlankStringSchema.openapi({
      example: "document",
    }),
    storageObjectId: nonBlankStringSchema.nullable().optional().openapi({
      example: "stobj_123",
    }),
  })
  .openapi("RecordAgentArtifactRequest")

export const failAgentRunRequestSchema = z
  .object({
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: "provider_error",
    }),
    errorMessage: nonBlankStringSchema.openapi({
      example: "Provider failed.",
    }),
  })
  .openapi("FailAgentRunRequest")

export const cancelAgentRunRequestSchema = z
  .object({
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: "user_canceled",
    }),
    errorMessage: nonBlankStringSchema.nullable().optional().openapi({
      example: "User canceled run.",
    }),
  })
  .openapi("CancelAgentRunRequest")

export const agentRunParamsSchema = z.object({
  agentRunId: nonBlankStringSchema.openapi({
    example: "agent_run_123",
    param: {
      in: "path",
      name: "agentRunId",
    },
  }),
})

export const agentApprovalParamsSchema = z.object({
  approvalRequestId: nonBlankStringSchema.openapi({
    example: "agent_approval_123",
    param: {
      in: "path",
      name: "approvalRequestId",
    },
  }),
})

export const agentRunListQuerySchema = z.object({
  cursor: nonBlankStringSchema.optional().openapi({
    example: "eyJ2ZXJzaW9uIjoxfQ.digest",
    param: {
      in: "query",
      name: "cursor",
    },
  }),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(500)
    .optional()
    .openapi({
      example: 100,
      param: {
        in: "query",
        name: "limit",
      },
    }),
  status: z
    .enum(agentRunStatuses)
    .optional()
    .openapi({
      example: "running",
      param: {
        in: "query",
        name: "status",
      },
    }),
  workspaceId: nonBlankStringSchema.optional().openapi({
    example: "workspace_123",
    param: {
      in: "query",
      name: "workspaceId",
    },
  }),
})

export type AgentRunListQuery = z.infer<typeof agentRunListQuerySchema>
export type CancelAgentRunRequest = z.infer<typeof cancelAgentRunRequestSchema>
export type CreateAgentProfileRequest = z.infer<typeof createAgentProfileRequestSchema>
export type FailAgentRunRequest = z.infer<typeof failAgentRunRequestSchema>
export type RecordAgentArtifactRequest = z.infer<typeof recordAgentArtifactRequestSchema>
export type RecordAgentStepRequest = z.infer<typeof recordAgentStepRequestSchema>
export type RecordAgentToolInvocationRequest = z.infer<
  typeof recordAgentToolInvocationRequestSchema
>
export type RequestAgentApprovalRequest = z.infer<typeof requestAgentApprovalRequestSchema>
export type RequestAgentToolApprovalRequest = z.infer<typeof requestAgentToolApprovalRequestSchema>
export type ResolveAgentApprovalRequest = z.infer<typeof resolveAgentApprovalRequestSchema>
export type StartAgentRunRequest = z.infer<typeof startAgentRunRequestSchema>
