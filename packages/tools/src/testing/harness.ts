import { Effect } from "effect"
import { z } from "zod/v4"

import { createToolsService, type ToolsService } from "../service.js"
import { createRegisteredTool, defineTool, type RegisteredTool } from "../tool.js"

export const harnessEchoTool: RegisteredTool = createRegisteredTool(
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

export function createHarnessDevTools(): readonly RegisteredTool[] {
  return [harnessEchoTool]
}

export function createHarnessDevToolsService(): ToolsService {
  return createToolsService({
    packageName: "@repo/tools/testing",
    tools: createHarnessDevTools(),
  })
}
