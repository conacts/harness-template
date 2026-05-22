import { createAgentsService } from "@repo/agents"
import { createAgentsApiService, type AgentsApiService } from "@repo/api"
import { createRegisteredTool, createToolsService, defineTool } from "@repo/tools"
import { Effect } from "effect"
import { z } from "zod"

const harnessEchoTool = createRegisteredTool(
  defineTool({
    description: "A non-mutating harness smoke-test tool for agent lifecycle journeys.",
    executeEffect: ({ input }) =>
      Effect.succeed({
        ok: input.message.length > 0,
      }),
    id: "harness.echo",
    inputSchema: z.object({
      message: z.string().min(1),
    }),
    outputSchema: z.object({
      ok: z.boolean(),
    }),
    requiredPermissions: [
      {
        permissions: ["write"],
        resource: "harness",
      },
    ],
    strict: true,
  })
)

export function createApiAgentsService(): AgentsApiService {
  return createAgentsApiService({
    agents: createAgentsService({
      tools: createToolsService({
        tools: [harnessEchoTool],
      }),
    }),
  })
}
