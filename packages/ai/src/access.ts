import { defineActionRegistry } from "@repo/actions"
import {
  AccessInputError,
  createAuthorizationAccessReaders,
  createAccessReadersLayer,
  createActionRegistryAccessReader,
  requireAuthorizedEffect,
  type AccessActionMetadataReader,
  type AccessPermissionGrant,
  type AccessReaders,
} from "@repo/access"
import { Effect } from "effect"

import { aiActionManifest } from "./actions.js"

export type AiGenerationActionId = "ai.generation.object.generate" | "ai.generation.text.generate"

export type AiAccessAuthorizationInput = {
  readonly actor: {
    readonly agentProfileId?: string | null
    readonly agentRunId?: string | null
    readonly apiKeyId?: string | null
    readonly configId?: string | null
    readonly environment?: string | null
    readonly organizationId?: string | null
    readonly systemId?: string | null
    readonly type: string
    readonly userId?: string | null
    readonly workflowId?: string | null
    readonly workflowRunId?: string | null
    readonly workspaceId?: string | null
  }
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

type RequireAiGenerationAccessInput = {
  readonly actionId: AiGenerationActionId
  readonly authorization: AiAccessAuthorizationInput | undefined
  readonly organizationId: string
  readonly workspaceId?: string | null
}

export const requireAiGenerationAccessEffect = Effect.fn("ai.service.requireAccess")(function* (
  input: RequireAiGenerationAccessInput
) {
  if (!input.authorization) {
    return yield* Effect.fail(
      new AccessInputError({
        field: "authorization",
        message: "AI generation authorization is required.",
      })
    )
  }
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const workspaceId = normalizeOptionalText(input.workspaceId)
  const registry = yield* defineActionRegistry({
    actions: aiActionManifest,
  }).pipe(Effect.orDie)
  const readers = createAiAccessReaders({
    actionMetadata: createActionRegistryAccessReader({ registry }),
    authorization: input.authorization,
    organizationId,
  })

  return yield* requireAuthorizedEffect({
    actionId: input.actionId,
    actor: input.authorization.actor,
    organizationId,
    resource: {
      id: null,
      organizationId,
      type: "ai_generation",
      workspaceId,
    },
    workspaceId,
  }).pipe(Effect.provide(createAccessReadersLayer(readers)))
})

function createAiAccessReaders(input: {
  readonly actionMetadata: AccessActionMetadataReader
  readonly authorization: AiAccessAuthorizationInput
  readonly organizationId: string
}): AccessReaders {
  return createAuthorizationAccessReaders({
    actionMetadata: input.actionMetadata,
    authorization: input.authorization,
    organizationId: input.organizationId,
    recordIdPrefix: "ai_access",
    workspaces: {
      findWorkspaceEffect: (query) =>
        Effect.succeed({
          id: query.workspaceId,
          name: null,
          organizationId: query.organizationId,
          slug: null,
        }),
    },
  })
}

const normalizeRequiredTextEffect = Effect.fn("ai.service.access.normalizeRequiredText")(function* (
  field: string,
  value: string
) {
  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new AccessInputError({
        field,
        message: `${field} is required.`,
      })
    )
  }

  return normalized
})

function normalizeOptionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? ""

  return normalized.length > 0 ? normalized : null
}
