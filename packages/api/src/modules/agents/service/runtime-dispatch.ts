import { Effect } from "effect"

import { AgentRuntimeDispatchError } from "../errors.js"
import type { AgentPermissionSnapshotResponse, AgentRunResponse } from "../schemas.js"

export type AgentRunDispatchInput = {
  readonly permissionSnapshot: AgentPermissionSnapshotResponse
  readonly run: AgentRunResponse
}

export type AgentRunDispatcher = {
  readonly dispatchAgentRunEffect: (
    input: AgentRunDispatchInput
  ) => Effect.Effect<void, AgentRuntimeDispatchError>
}

export type CreateAgentRunDispatchClientOptions = {
  readonly baseUrl: string
  readonly fetch?: typeof fetch
  readonly serviceToken: string
}

export function createAgentRunDispatchClient(
  options: CreateAgentRunDispatchClientOptions
): AgentRunDispatcher {
  const baseUrl = options.baseUrl.replace(/\/+$/, "")
  const fetcher = options.fetch ?? globalThis.fetch

  return {
    dispatchAgentRunEffect: Effect.fn("api.agents.runtimeDispatch.dispatch")(function* (
      input: AgentRunDispatchInput
    ) {
      yield* Effect.tryPromise({
        try: async () => {
          const response = await fetcher(
            `${baseUrl}/internal/agent-runs/${encodeURIComponent(input.run.id)}/execute`,
            {
              body: JSON.stringify({
                agentRunId: input.run.id,
                allowedToolIds: input.permissionSnapshot.allowedToolIdsJson,
                correlationId: input.run.correlationId,
                modelProfile: input.run.modelProfile,
                objective: input.run.objective,
                organizationId: input.run.organizationId,
                origin: input.run.origin,
                permissions: input.permissionSnapshot.permissionsJson,
                requestId: input.run.requestId,
                requestedAt: new Date().toISOString(),
                workspaceId: input.run.workspaceId,
              }),
              headers: {
                authorization: `Bearer ${options.serviceToken}`,
                "content-type": "application/json",
              },
              method: "POST",
            }
          )

          if (response.status !== 202) {
            throw new AgentRuntimeDispatchError({
              agentRunId: input.run.id,
              cause: await readResponseBody(response),
              message: `Agent runtime dispatch failed with HTTP ${response.status}.`,
              status: response.status,
            })
          }
        },
        catch: (cause) =>
          cause instanceof AgentRuntimeDispatchError
            ? cause
            : new AgentRuntimeDispatchError({
                agentRunId: input.run.id,
                cause,
              }),
      })
    }),
  }
}

async function readResponseBody(response: Response): Promise<string | null> {
  try {
    const body = await response.text()

    return body || null
  } catch {
    return null
  }
}
