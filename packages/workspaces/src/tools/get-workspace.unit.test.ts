import { assert, describe, it } from "@effect/vitest"
import { describeTool, executeToolEffect, type ToolExecutionContext } from "@repo/tools"
import { toAiSdkTool } from "@repo/tools/ai-sdk"
import { Effect } from "effect"

import { createWorkspacesService } from "../service.js"
import { buildWorkspaceRecord, createInMemoryWorkspaceRepository } from "../testing/index.js"

import { createGetWorkspaceToolDefinition } from "./get-workspace.js"

const workspace = buildWorkspaceRecord({
  description: "Workspace used by agent runtime tool tests.",
  id: "workspace_tool_123",
  name: "Agent Workspace",
  organizationId: "org_tool_test",
  slug: "agent-workspace",
})

const toolContext = {
  actor: {
    id: "agent_run_123",
    type: "agent",
  },
  agentRunId: "agent_run_123",
  organizationId: workspace.organizationId,
  workspaceId: workspace.id,
} satisfies ToolExecutionContext

const toolExecutionOptions = {
  context: toolContext,
  messages: [],
  toolCallId: "tool_call_test",
}

describe("createGetWorkspaceToolDefinition", () => {
  it.effect("exposes a stable workspace read tool descriptor", () =>
    Effect.sync(() => {
      const tool = createGetWorkspaceToolDefinition(createTestWorkspacesService())

      assert.deepStrictEqual(describeTool(tool), {
        description: "Read a workspace record the agent is allowed to reference.",
        id: "workspaces.get",
        needsApproval: false,
        requiredPermissions: [
          {
            permissions: ["read"],
            resource: "workspace",
          },
        ],
        strict: true,
        toolName: "workspaces_get",
      })
    })
  )

  it.effect("loads the requested workspace through the workspace service", () =>
    Effect.gen(function* () {
      const tool = createGetWorkspaceToolDefinition(createTestWorkspacesService())
      const output = yield* executeToolEffect(tool, {
        context: toolContext,
        input: {
          workspaceId: workspace.id,
        },
      })

      assert.deepStrictEqual(output, {
        createdAt: workspace.createdAt.toISOString(),
        description: workspace.description,
        id: workspace.id,
        name: workspace.name,
        organizationId: workspace.organizationId,
        slug: workspace.slug,
        updatedAt: workspace.updatedAt.toISOString(),
      })
    })
  )

  it.effect("adapts to an executable AI SDK tool", () =>
    Effect.gen(function* () {
      const tool = createGetWorkspaceToolDefinition(createTestWorkspacesService())
      const aiTool = toAiSdkTool(tool, {
        getExecutionContext: () => toolContext,
      })
      const execute = aiTool.execute

      assert.ok(execute)
      assert.strictEqual(aiTool.strict, true)
      assert.strictEqual(aiTool.needsApproval, false)

      const output = yield* Effect.promise(() =>
        Promise.resolve(
          execute(
            {
              workspaceId: workspace.id,
            },
            toolExecutionOptions
          )
        )
      )

      assert.deepStrictEqual(output, {
        createdAt: workspace.createdAt.toISOString(),
        description: workspace.description,
        id: workspace.id,
        name: workspace.name,
        organizationId: workspace.organizationId,
        slug: workspace.slug,
        updatedAt: workspace.updatedAt.toISOString(),
      })
    })
  )
})

function createTestWorkspacesService() {
  const { repository } = createInMemoryWorkspaceRepository([workspace])

  return createWorkspacesService({
    getRepository: () => repository,
  })
}
