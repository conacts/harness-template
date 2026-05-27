import { describe, expect, it } from "vitest"
import { Effect } from "effect"
import type { ApiActorContext } from "@repo/auth"

import { createAgentContextEffect } from "./context.js"

const actor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    agent_run: ["create", "read"],
    agent_tool: ["invoke"],
  },
} satisfies ApiActorContext

describe("createAgentContextEffect", () => {
  it("threads API key permissions into the agents access authorization context", async () => {
    const context = await Effect.runPromise(createAgentContextEffect(actor))

    expect(context.authorization).toEqual({
      actor: {
        apiKeyId: "key_123",
        configId: "org_test",
        environment: "test",
        organizationId: "org_123",
        type: "api_key",
      },
      permissionGrants: [
        {
          permissions: ["create", "read"],
          resource: "agent_run",
        },
        {
          permissions: ["invoke"],
          resource: "agent_tool",
        },
      ],
    })
  })
})
