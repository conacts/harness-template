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

import { workspaceToolSurfaceIds, workspaceToolSurfaceNames } from "../action-surfaces.js"
import type { WorkspaceActorContext } from "../actors.js"
import type { WorkspaceServiceError } from "../errors.js"
import type { WorkspaceRecord } from "../repository.js"
import type { WorkspacesService } from "../service.js"

export const getWorkspaceToolInputSchema = z.object({
  workspaceId: z.string().trim().min(1),
})

export type GetWorkspaceToolInput = z.infer<typeof getWorkspaceToolInputSchema>

export const getWorkspaceToolOutputSchema = z.object({
  createdAt: z.iso.datetime(),
  description: z.string().nullable(),
  id: z.string().min(1),
  name: z.string().min(1),
  organizationId: z.string().min(1),
  slug: z.string().min(1),
  updatedAt: z.iso.datetime(),
})

export type GetWorkspaceToolOutput = z.infer<typeof getWorkspaceToolOutputSchema>

export type GetWorkspaceToolDefinition = ToolDefinition<
  GetWorkspaceToolInput,
  GetWorkspaceToolOutput,
  WorkspaceServiceError
>

const getWorkspaceToolContract = {
  description: "Read a workspace record the agent is allowed to reference.",
  id: workspaceToolSurfaceIds.getWorkspace,
  inputSchema: getWorkspaceToolInputSchema,
  needsApproval: false,
  outputSchema: getWorkspaceToolOutputSchema,
  requiredPermissions: [{ permissions: ["read"], resource: "workspace" }],
  strict: true,
  toolName: workspaceToolSurfaceNames.getWorkspace,
} satisfies Pick<
  GetWorkspaceToolDefinition,
  | "description"
  | "id"
  | "inputSchema"
  | "needsApproval"
  | "outputSchema"
  | "requiredPermissions"
  | "strict"
  | "toolName"
>

export const getWorkspaceToolDescriptor = describeTool(getWorkspaceToolContract)

export function createGetWorkspaceToolDefinition(
  service: WorkspacesService
): GetWorkspaceToolDefinition {
  return defineTool({
    ...getWorkspaceToolContract,
    executeEffect: ({ context, input }) =>
      service
        .getWorkspaceEffect(createWorkspaceToolActorContext(context), {
          workspaceId: input.workspaceId,
        })
        .pipe(Effect.map(serializeWorkspaceToolOutput)),
  })
}

export function createRegisteredGetWorkspaceTool(service: WorkspacesService): RegisteredTool {
  return createRegisteredTool(createGetWorkspaceToolDefinition(service))
}

function serializeWorkspaceToolOutput(record: WorkspaceRecord): GetWorkspaceToolOutput {
  return {
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    name: record.name,
    organizationId: record.organizationId,
    slug: record.slug,
    updatedAt: record.updatedAt.toISOString(),
  }
}

function createWorkspaceToolActorContext(context: ToolExecutionContext): WorkspaceActorContext {
  const actor = context.actor

  return {
    actorId: actor?.id ?? null,
    actorType: actor?.type === "agent" ? "ai" : (actor?.type ?? "system"),
    configId: context.agentRunId ?? context.chatId ?? context.messageId ?? null,
    environment: "agent-runtime",
    organizationId: context.organizationId,
  }
}
