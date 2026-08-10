import type { AuditActor, AuditContext } from "@repo/audit"
import {
  createRegisteredTool,
  defineTool,
  describeTool,
  type RegisteredTool,
  type ToolDefinition,
  type ToolExecutionContext,
} from "@repo/tools"
import { Effect } from "effect"
import { z } from "zod/v4"

import { exportToolSurfaceIds, exportToolSurfaceNames } from "../action-surfaces.js"
import { ExportInputError, type ExportsServiceError } from "../errors.js"
import type { ExportArtifactRecord } from "../repository/index.js"
import { createMarkdownExportRenderer } from "../renderers/index.js"
import type { ExportAccessAuthorizationInput, ExportsService } from "../service/index.js"

export const createMarkdownExportToolInputSchema = z.object({
  body: z.string().trim().min(1),
  fileName: z.string().trim().min(1).optional(),
  sourceResource: z.object({
    id: z.string().trim().min(1),
    type: z.string().trim().min(1),
  }),
  title: z.string().trim().min(1),
})

export type CreateMarkdownExportToolInput = z.infer<typeof createMarkdownExportToolInputSchema>

export const createMarkdownExportToolOutputSchema = z.object({
  byteSize: z.number().int().nonnegative(),
  checksumSha256: z.string().min(1),
  exportArtifactId: z.string().min(1),
  fileName: z.string().min(1),
  format: z.literal("markdown"),
  mimeType: z.literal("text/markdown"),
  organizationId: z.string().min(1),
  sourceResource: z.object({
    id: z.string().min(1),
    type: z.string().min(1),
  }),
  status: z.literal("completed"),
  storageObjectId: z.string().min(1),
  title: z.string().min(1),
  workspaceId: z.string().nullable(),
})

export type CreateMarkdownExportToolOutput = z.infer<typeof createMarkdownExportToolOutputSchema>

export type CreateMarkdownExportToolDefinition = ToolDefinition<
  CreateMarkdownExportToolInput,
  CreateMarkdownExportToolOutput,
  ExportsServiceError
>

const createMarkdownExportToolContract = {
  description: "Create a Markdown export artifact from prepared product content.",
  id: exportToolSurfaceIds.createMarkdownExport,
  inputSchema: createMarkdownExportToolInputSchema,
  needsApproval: false,
  outputSchema: createMarkdownExportToolOutputSchema,
  requiredActionIds: ["exports.create"],
  requiredPermissions: [{ permissions: ["create"], resource: "export_artifact" }],
  strict: true,
  toolName: exportToolSurfaceNames.createMarkdownExport,
} satisfies Pick<
  CreateMarkdownExportToolDefinition,
  | "description"
  | "id"
  | "inputSchema"
  | "needsApproval"
  | "outputSchema"
  | "requiredActionIds"
  | "requiredPermissions"
  | "strict"
  | "toolName"
>

export const createMarkdownExportToolDescriptor = describeTool(createMarkdownExportToolContract)

export function createMarkdownExportToolDefinition(
  service: ExportsService
): CreateMarkdownExportToolDefinition {
  return defineTool({
    ...createMarkdownExportToolContract,
    executeEffect: ({ context, input }) =>
      service
        .renderAndStoreExportEffect({
          actor: createToolAuditActor(context.actor),
          authorization: createToolAccessAuthorization(context),
          context: createToolAuditContext(context),
          createdByUserId: context.actor?.type === "user" ? (context.actor.id ?? null) : null,
          fileName: input.fileName,
          metadataJson: {
            toolId: exportToolSurfaceIds.createMarkdownExport,
            toolName: exportToolSurfaceNames.createMarkdownExport,
          },
          organizationId: context.organizationId,
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: input.body,
            title: input.title,
          },
          sourceResource: input.sourceResource,
          title: input.title,
          workspaceId: context.workspaceId ?? null,
        })
        .pipe(Effect.flatMap(createMarkdownExportToolOutputEffect)),
  })
}

export function createRegisteredMarkdownExportTool(service: ExportsService): RegisteredTool {
  return createRegisteredTool(createMarkdownExportToolDefinition(service))
}

const createMarkdownExportToolOutputEffect = Effect.fn("exports.tools.createMarkdownExport.output")(
  function* (record: ExportArtifactRecord) {
    if (
      record.status !== "completed" ||
      record.format !== "markdown" ||
      record.mimeType !== "text/markdown" ||
      record.storageObjectId === null ||
      record.storageObjectId.length === 0 ||
      record.checksumSha256 === null ||
      record.checksumSha256.length === 0 ||
      record.byteSize === null
    ) {
      return yield* Effect.fail(
        new ExportInputError({
          field: "exportArtifact",
          message: "Markdown export tool must return a completed markdown export artifact.",
        })
      )
    }

    return {
      byteSize: record.byteSize,
      checksumSha256: record.checksumSha256,
      exportArtifactId: record.id,
      fileName: record.fileName,
      format: record.format,
      mimeType: "text/markdown",
      organizationId: record.organizationId,
      sourceResource: {
        id: record.sourceResourceId,
        type: record.sourceResourceType,
      },
      status: record.status,
      storageObjectId: record.storageObjectId,
      title: record.title,
      workspaceId: record.workspaceId,
    } satisfies CreateMarkdownExportToolOutput
  }
)

function createToolAuditActor(actor: ToolExecutionContext["actor"]): AuditActor | undefined {
  if (!actor) {
    return undefined
  }

  return {
    id: actor.id ?? null,
    type: actor.type === "agent" ? "ai" : actor.type,
  }
}

function createToolAccessAuthorization(
  context: ToolExecutionContext
): ExportAccessAuthorizationInput {
  if (context.authorization) {
    return context.authorization
  }

  const actor = context.actor

  if (!actor) {
    return {
      actor: {
        systemId: "exports.tool",
        type: "system",
      },
      permissionGrants: [],
    }
  }

  return {
    actor: createToolAccessActor(actor, context),
    allowedActionIds: [],
    permissionGrants: [],
  }
}

function createToolAccessActor(
  actor: NonNullable<ToolExecutionContext["actor"]>,
  context: ToolExecutionContext
): ExportAccessAuthorizationInput["actor"] {
  switch (actor.type) {
    case "agent":
      return {
        agentProfileId: actor.id ?? null,
        agentRunId: context.agentRunId ?? actor.id ?? "",
        organizationId: context.organizationId,
        type: "agent",
        workspaceId: context.workspaceId ?? null,
      }
    case "api_key":
      return {
        apiKeyId: actor.id ?? "",
        organizationId: context.organizationId,
        type: "api_key",
        workspaceId: context.workspaceId ?? null,
      }
    case "system":
      return {
        organizationId: context.organizationId,
        systemId: actor.id ?? "exports.tool",
        type: "system",
        workspaceId: context.workspaceId ?? null,
      }
    case "user":
      return {
        organizationId: context.organizationId,
        type: "user",
        userId: actor.id ?? "",
        workspaceId: context.workspaceId ?? null,
      }
    case "workflow":
      return {
        organizationId: context.organizationId,
        type: "workflow",
        workflowId: actor.id ?? "",
        workflowRunId: context.workflowRunId ?? null,
        workspaceId: context.workspaceId ?? null,
      }
  }
}

function createToolAuditContext(context: ToolExecutionContext): AuditContext {
  return {
    correlationId: context.correlationId ?? null,
    idempotencyKey: context.idempotencyKey ?? null,
    requestId: context.requestId ?? null,
    workflowRunId: context.workflowRunId ?? null,
  }
}
