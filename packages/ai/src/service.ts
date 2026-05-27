import { randomUUID } from "node:crypto"

import { Effect } from "effect"

import { createAuditService, type AuditService } from "@repo/audit"
import type { AiGenerationMetadata } from "@repo/db/schema"

import type { AiAuditContext } from "./audit/index.js"
import { requireAiGenerationAccessEffect, type AiAccessAuthorizationInput } from "./access.js"
import {
  executeAiGenerationLifecycleEffect,
  type AiGenerationLifecycleCompletion,
  type NormalizedGenerationInput,
} from "./generation-lifecycle.js"
import { aiModelProfileSchema, env, type AiEnv } from "./env.js"
import {
  AiConfigurationError,
  AiInputError,
  AiOutputValidationError,
  AiRepositoryError,
  type AiServiceError,
} from "./errors.js"
import { createSha256Hash, createUnknownHash } from "./hash.js"
import type { AiOperationMode } from "./operations.js"
import type {
  AiObjectSchema,
  AiProvider,
  AiProviderGenerateObjectResult,
  AiProviderGenerateTextResult,
  AiTokenUsage,
} from "./provider.js"
import { createFakeAiProvider } from "./providers/fake.js"
import type { AiGenerationRecord, AiGenerationRepository } from "./repository.js"
import { createDefaultAiGenerationRepositoryEffect } from "./repository.js"
import { createAiLifecycleTransactionRunner } from "./service/transactions/index.js"

export type AiHealth = {
  readonly defaultMode: AiOperationMode
  readonly defaultModelProfile: string
  readonly ok: true
  readonly packageName: string
}

export type AiRuntimeConfig = {
  readonly defaultMode: AiOperationMode
  readonly defaultModelProfile: string
}

export type AiGenerationContext = {
  readonly authorization: AiAccessAuthorizationInput
  readonly correlationId?: string | null
  readonly createdByUserId?: string | null
  readonly idempotencyKey?: string | null
  readonly modelProfile?: string
  readonly organizationId: string
  readonly promptId?: string | null
  readonly promptVersion?: string | null
  readonly redactedInputMetadata?: AiGenerationMetadata | null
  readonly requestId?: string | null
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
} & AiAuditContext

export type GenerateTextInput = AiGenerationContext & {
  readonly prompt: string
}

export type GenerateObjectInput<TOutput> = AiGenerationContext & {
  readonly prompt: string
  readonly schema: AiObjectSchema<TOutput>
}

export type GenerateTextResult = {
  readonly generation: AiGenerationRecord
  readonly text: string
  readonly usage?: AiTokenUsage
}

export type GenerateObjectResult<TOutput> = {
  readonly generation: AiGenerationRecord
  readonly usage?: AiTokenUsage
  readonly value: TOutput
}

export type AiServiceEffect<T, E = AiServiceError> = Effect.Effect<T, E>

export type AiService = {
  readonly checkHealthEffect: () => Effect.Effect<AiHealth>
  readonly generateObjectEffect: <TOutput>(
    input: GenerateObjectInput<TOutput>
  ) => AiServiceEffect<GenerateObjectResult<TOutput>>
  readonly generateTextEffect: (input: GenerateTextInput) => AiServiceEffect<GenerateTextResult>
  readonly getRuntimeConfigEffect: () => Effect.Effect<AiRuntimeConfig>
}

export type CreateAiServiceOptions = {
  readonly aiEnv?: AiEnv
  readonly audit?: AuditService
  readonly createGenerationId?: () => string
  readonly getRepository?: () => Promise<AiGenerationRepository> | AiGenerationRepository
  readonly now?: () => Date
  readonly packageName?: string
  readonly provider?: AiProvider
}

export function createAiService(options: CreateAiServiceOptions = {}): AiService {
  const aiEnv = options.aiEnv ?? env
  const auditService = options.audit ?? createAuditService()
  const packageName = options.packageName ?? "@repo/ai"
  const createGenerationId = options.createGenerationId ?? createDefaultAiGenerationId
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  let resolvedCustomRepository: AiGenerationRepository | null = null
  const runtimeConfig = {
    defaultMode: aiEnv.AI_MODE,
    defaultModelProfile: aiEnv.AI_MODEL_PROFILE,
  } satisfies AiRuntimeConfig
  const resolveRepositoryEffect = Effect.fn("ai.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultAiGenerationRepositoryEffect()
    }

    if (resolvedCustomRepository) {
      return resolvedCustomRepository
    }

    const repository = yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "resolveAiGenerationRepository",
        }),
    })

    resolvedCustomRepository = repository

    return repository
  })
  const runLifecycleTransactionEffect = createAiLifecycleTransactionRunner({
    auditService,
    resolveRepositoryEffect,
    useDefaultTransaction: !getRepository && !options.audit,
  })
  const resolveProviderEffect = Effect.fn("ai.service.resolveProvider")(function* () {
    if (options.provider) {
      return options.provider
    }

    if (runtimeConfig.defaultMode === "fake") {
      return createFakeAiProvider()
    }

    if (runtimeConfig.defaultMode === "live") {
      const { createVercelAiGatewayProvider } = yield* loadVercelAiGatewayProviderEffect()

      return createVercelAiGatewayProvider({ aiEnv })
    }

    return yield* Effect.fail(
      new AiConfigurationError({
        reason: `AI_MODE=${runtimeConfig.defaultMode} requires an explicit provider adapter`,
      })
    )
  })
  const getRuntimeConfigEffect = Effect.fn("ai.service.getRuntimeConfig")(() =>
    Effect.succeed(runtimeConfig)
  )
  const checkHealthEffect = Effect.fn("ai.service.checkHealth")(() =>
    Effect.succeed({
      ...runtimeConfig,
      ok: true,
      packageName,
    } satisfies AiHealth)
  )
  const generateTextEffect = Effect.fn("ai.service.generateText")(function* (
    input: GenerateTextInput
  ) {
    const normalized = yield* normalizeGenerationInputEffect({
      defaultModelProfile: runtimeConfig.defaultModelProfile,
      input,
    })
    yield* requireAiGenerationAccessEffect({
      actionId: "ai.generation.text.generate",
      authorization: input.authorization,
      organizationId: normalized.organizationId,
      workspaceId: normalized.workspaceId,
    })
    const provider = yield* resolveProviderEffect()
    const model = yield* provider.selectModelEffect({
      modelProfile: normalized.modelProfile,
    })
    const repository = yield* resolveRepositoryEffect()
    yield* requireWorkspaceOwnedByOrganizationEffect(repository, normalized)
    const generationId = yield* normalizeRequiredTextEffect("generationId", createGenerationId())

    return yield* executeAiGenerationLifecycleEffect<
      GenerateTextResult,
      AiProviderGenerateTextResult
    >({
      auditContext: input,
      createCompletionEffect: (providerResult) =>
        Effect.succeed({
          createResult: (generation) =>
            ({
              generation,
              text: providerResult.text,
              usage: providerResult.usage,
            }) satisfies GenerateTextResult,
          outputHash: createSha256Hash(providerResult.text),
          outputMetadata: createTextOutputMetadata(providerResult.text),
          providerMetadata: providerResult.metadata ?? null,
          usage: providerResult.usage,
        } satisfies AiGenerationLifecycleCompletion<GenerateTextResult>),
      generationId,
      getProviderMetadata: (providerResult) => providerResult.metadata ?? null,
      input: normalized,
      model,
      now,
      operationKind: "generate_text",
      provider,
      runLifecycleTransactionEffect,
      runProviderEffect: ({ generation }) =>
        provider.generateTextEffect({
          generationId: generation.id,
          model,
          modelProfile: normalized.modelProfile,
          prompt: normalized.prompt,
        }),
    })
  })
  const generateObjectEffect = Effect.fn("ai.service.generateObject")(function* <TOutput>(
    input: GenerateObjectInput<TOutput>
  ) {
    const normalized = yield* normalizeGenerationInputEffect({
      defaultModelProfile: runtimeConfig.defaultModelProfile,
      input,
    })
    yield* requireAiGenerationAccessEffect({
      actionId: "ai.generation.object.generate",
      authorization: input.authorization,
      organizationId: normalized.organizationId,
      workspaceId: normalized.workspaceId,
    })
    const provider = yield* resolveProviderEffect()
    const model = yield* provider.selectModelEffect({
      modelProfile: normalized.modelProfile,
    })
    const repository = yield* resolveRepositoryEffect()
    yield* requireWorkspaceOwnedByOrganizationEffect(repository, normalized)
    const generationId = yield* normalizeRequiredTextEffect("generationId", createGenerationId())

    return yield* executeAiGenerationLifecycleEffect<
      GenerateObjectResult<TOutput>,
      AiProviderGenerateObjectResult
    >({
      auditContext: input,
      createCompletionEffect: (providerResult) => {
        const parsed = input.schema.safeParse(providerResult.value)

        if (!parsed.success) {
          return Effect.fail(
            new AiOutputValidationError({
              generationId,
              reason: parsed.error.message,
            })
          )
        }

        return Effect.succeed({
          createResult: (generation) =>
            ({
              generation,
              usage: providerResult.usage,
              value: parsed.data,
            }) satisfies GenerateObjectResult<TOutput>,
          outputHash: createUnknownHash(parsed.data),
          outputMetadata: createObjectOutputMetadata(parsed.data),
          providerMetadata: providerResult.metadata ?? null,
          usage: providerResult.usage,
        } satisfies AiGenerationLifecycleCompletion<GenerateObjectResult<TOutput>>)
      },
      generationId,
      getProviderMetadata: (providerResult) => providerResult.metadata ?? null,
      input: normalized,
      model,
      now,
      operationKind: "generate_object",
      provider,
      runLifecycleTransactionEffect,
      runProviderEffect: ({ generation }) =>
        provider.generateObjectEffect({
          generationId: generation.id,
          model,
          modelProfile: normalized.modelProfile,
          prompt: normalized.prompt,
          schema: input.schema,
        }),
    })
  })

  return {
    checkHealthEffect,
    generateObjectEffect,
    generateTextEffect,
    getRuntimeConfigEffect,
  }
}

function createDefaultAiGenerationId(): string {
  return `ai_gen_${randomUUID()}`
}

const loadVercelAiGatewayProviderEffect = Effect.fn("ai.service.loadVercelAiGatewayProvider")(
  function* () {
    return yield* Effect.tryPromise({
      try: () => import("./providers/vercel-gateway.js"),
      catch: (cause) =>
        new AiConfigurationError({
          reason: `Failed to load the Vercel AI Gateway provider adapter: ${formatUnknownCause(
            cause
          )}`,
        }),
    })
  }
)

function formatUnknownCause(cause: unknown): string {
  if (cause instanceof Error) {
    return cause.message
  }

  if (typeof cause === "string") {
    return cause
  }

  return "Unknown error"
}

const normalizeGenerationInputEffect = Effect.fn("ai.service.normalizeGenerationInput")(
  function* (args: { readonly defaultModelProfile: string; readonly input: GenerateTextInput }) {
    const prompt = yield* normalizeRequiredTextEffect("prompt", args.input.prompt)
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      args.input.organizationId
    )
    const modelProfile = yield* normalizeModelProfileEffect(
      args.input.modelProfile ?? args.defaultModelProfile
    )
    const inputHash = createSha256Hash(prompt)

    return {
      correlationId: normalizeOptionalText(args.input.correlationId),
      createdByUserId: normalizeOptionalText(args.input.createdByUserId),
      idempotencyKey: normalizeOptionalText(args.input.idempotencyKey),
      inputHash,
      modelProfile,
      organizationId,
      prompt,
      promptId: normalizeOptionalText(args.input.promptId),
      promptVersion: normalizeOptionalText(args.input.promptVersion),
      redactedInputJson: createInputMetadata(
        args.input.redactedInputMetadata,
        inputHash,
        prompt.length
      ),
      requestId: normalizeOptionalText(args.input.requestId),
      workflowRunId: normalizeOptionalText(args.input.workflowRunId),
      workspaceId: normalizeOptionalText(args.input.workspaceId),
    } satisfies NormalizedGenerationInput
  }
)

const requireWorkspaceOwnedByOrganizationEffect = Effect.fn(
  "ai.service.requireWorkspaceOwnedByOrganization"
)(function* (repository: AiGenerationRepository, input: NormalizedGenerationInput) {
  if (!input.workspaceId) {
    return
  }

  const belongsToOrganization = yield* repository.aiWorkspaceBelongsToOrganizationEffect({
    id: input.workspaceId,
    organizationId: input.organizationId,
  })

  if (!belongsToOrganization) {
    return yield* Effect.fail(
      new AiInputError({
        field: "workspaceId",
        message: "workspaceId must reference a workspace owned by organizationId.",
      })
    )
  }
})

function normalizeModelProfileEffect(value: string): Effect.Effect<string, AiInputError> {
  const normalized = value.trim()

  if (!normalized) {
    return Effect.fail(
      new AiInputError({
        field: "modelProfile",
        message: "modelProfile is required.",
      })
    )
  }

  const result = aiModelProfileSchema.safeParse(normalized)

  if (!result.success) {
    return Effect.fail(
      new AiInputError({
        field: "modelProfile",
        message: result.error.issues[0]?.message ?? "Expected a valid lowercase AI model profile.",
      })
    )
  }

  return Effect.succeed(result.data)
}

function normalizeRequiredTextEffect(
  field: string,
  value: string
): Effect.Effect<string, AiInputError> {
  const normalized = value.trim()

  if (!normalized) {
    return Effect.fail(
      new AiInputError({
        field,
        message: `${field} is required.`,
      })
    )
  }

  return Effect.succeed(normalized)
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim()

  return normalized ? normalized : null
}

function createTextOutputMetadata(text: string): AiGenerationMetadata {
  return {
    outputHash: createSha256Hash(text),
    outputKind: "text",
    outputLength: text.length,
  }
}

function createInputMetadata(
  metadata: AiGenerationMetadata | null | undefined,
  promptHash: string,
  promptLength: number
): AiGenerationMetadata {
  if (!metadata) {
    return {
      promptHash,
      promptLength,
    }
  }

  return {
    ...metadata,
    promptHash,
    promptLength,
  }
}

function createObjectOutputMetadata(value: unknown): AiGenerationMetadata {
  return {
    outputHash: createUnknownHash(value),
    outputKind: "object",
  }
}
