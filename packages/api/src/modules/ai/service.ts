import type { AuditActor, AuditContext } from "@repo/audit"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import {
  createAiService,
  type AiAccessAuthorizationInput,
  type AiService,
  type GenerateTextResult,
} from "@repo/ai"
import { Effect } from "effect"

import { AiOrganizationForbiddenError, type AiApiServiceError } from "./errors.js"
import type {
  AiGenerationResponse,
  GenerateAiTextRequest,
  GenerateAiTextResponse,
} from "./schemas.js"

export type AiApiServiceEffect<T> = Effect.Effect<T, AiApiServiceError>

export type AiApiService = {
  readonly generateTextEffect: (
    actor: ApiActorContext,
    input: GenerateAiTextRequest
  ) => AiApiServiceEffect<GenerateAiTextResponse>
}

export type CreateAiApiServiceOptions = {
  readonly ai?: AiService
}

export function createAiApiService(options: CreateAiApiServiceOptions = {}): AiApiService {
  const ai = options.ai ?? createAiService()

  return {
    generateTextEffect: (actor, input) => generateTextEffect(ai, actor, input),
  }
}

const generateTextEffect = Effect.fn("api.ai.service.generateText")(function* (
  ai: AiService,
  actor: ApiActorContext,
  input: GenerateAiTextRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)

  const context = createAuditContext(input)
  const result = yield* ai.generateTextEffect({
    actor: createAuditActor(actor),
    authorization: createAccessAuthorization(actor),
    context,
    correlationId: input.correlationId ?? null,
    modelProfile: input.modelProfile,
    organizationId: input.organizationId,
    prompt: input.prompt,
    requestId: input.requestId ?? null,
    workspaceId: input.workspaceId ?? null,
  })

  return serializeGenerateTextResult(result)
})

const assertOrganizationAccessEffect = Effect.fn("api.ai.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new AiOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createAccessAuthorization(actor: ApiActorContext): AiAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: createAccessPermissionGrants(actor.permissions),
  }
}

function createAccessPermissionGrants(
  permissions: ApiPermissionSet
): AiAccessAuthorizationInput["permissionGrants"] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function createAuditContext(input: GenerateAiTextRequest): AuditContext | undefined {
  const context = {
    correlationId: input.correlationId ?? undefined,
    requestId: input.requestId ?? undefined,
  } satisfies AuditContext

  return (context.correlationId !== undefined && context.correlationId.length > 0) ||
    (context.requestId !== undefined && context.requestId.length > 0)
    ? context
    : undefined
}

function serializeGenerateTextResult(result: GenerateTextResult): GenerateAiTextResponse {
  return {
    generation: serializeGeneration(result.generation),
    text: result.text,
  }
}

function serializeGeneration(generation: GenerateTextResult["generation"]): AiGenerationResponse {
  return {
    completedAt: generation.completedAt?.toISOString() ?? null,
    createdAt: generation.createdAt.toISOString(),
    id: generation.id,
    inputHash: generation.inputHash,
    inputTokens: generation.inputTokens,
    latencyMs: generation.latencyMs,
    mode: generation.mode,
    model: generation.model,
    modelProfile: generation.modelProfile,
    operationKind: generation.operationKind,
    organizationId: generation.organizationId,
    outputHash: generation.outputHash,
    outputTokens: generation.outputTokens,
    provider: generation.provider,
    startedAt: generation.startedAt?.toISOString() ?? null,
    status: generation.status,
    totalTokens: generation.totalTokens,
    workspaceId: generation.workspaceId,
  }
}
