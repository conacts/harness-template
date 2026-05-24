import { randomUUID } from "node:crypto"

import { Effect } from "effect"

import { createAuditService, type AuditService } from "@repo/audit"
import type { AiGenerationMetadata } from "@repo/db/schema"

import {
  recordAiGenerationCompletedAuditEffect,
  recordAiGenerationFailedAuditEffect,
  recordAiGenerationStartedAuditEffect,
  type AiAuditContext,
} from "./audit/index.js"
import {
  executeAiGenerationLifecycleEffect,
  type AiGenerationLifecycleCompletion,
  type NormalizedGenerationInput,
} from "./generation-lifecycle.js"
import { aiModelProfileSchema, env, type AiEnv } from "./env.js"
import {
  AiConfigurationError,
  AiGenerationNotFoundError,
  AiInputError,
  AiOutputValidationError,
  AiProviderError,
  AiRepositoryError,
  type AiServiceError,
} from "./errors.js"
import { createSha256Hash, createUnknownHash } from "./hash.js"
import type { AiOperationKind, AiOperationMode } from "./operations.js"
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

export type StartExternalGenerationInput = AiGenerationContext & {
  readonly model: string
  readonly operationKind?: AiOperationKind
  readonly prompt: string
  readonly provider: string
  readonly providerMetadata?: AiGenerationMetadata | null
}

export type CompleteExternalGenerationInput = AiAuditContext & {
  readonly generationId: string
  readonly organizationId: string
  readonly outputText: string
  readonly providerMetadata?: AiGenerationMetadata | null
  readonly redactedOutputMetadata?: AiGenerationMetadata | null
  readonly startedAt: Date
  readonly usage?: AiTokenUsage
}

export type FailExternalGenerationInput = AiAuditContext & {
  readonly error?: unknown
  readonly generationId: string
  readonly organizationId: string
  readonly provider?: string | null
  readonly providerMetadata?: AiGenerationMetadata | null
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

export type StartExternalGenerationResult = {
  readonly generation: AiGenerationRecord
}

export type CompleteExternalGenerationResult = {
  readonly generation: AiGenerationRecord
}

export type FailExternalGenerationResult = {
  readonly generation: AiGenerationRecord
}

export type AiServiceEffect<T, E = AiServiceError> = Effect.Effect<T, E>

export type AiService = {
  readonly checkHealthEffect: () => Effect.Effect<AiHealth>
  readonly completeExternalGenerationEffect: (
    input: CompleteExternalGenerationInput
  ) => AiServiceEffect<CompleteExternalGenerationResult>
  readonly failExternalGenerationEffect: (
    input: FailExternalGenerationInput
  ) => AiServiceEffect<FailExternalGenerationResult>
  readonly generateObjectEffect: <TOutput>(
    input: GenerateObjectInput<TOutput>
  ) => AiServiceEffect<GenerateObjectResult<TOutput>>
  readonly generateTextEffect: (input: GenerateTextInput) => AiServiceEffect<GenerateTextResult>
  readonly getRuntimeConfigEffect: () => Effect.Effect<AiRuntimeConfig>
  readonly startExternalGenerationEffect: (
    input: StartExternalGenerationInput
  ) => AiServiceEffect<StartExternalGenerationResult>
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
  const startExternalGenerationEffect = Effect.fn("ai.service.startExternalGeneration")(function* (
    input: StartExternalGenerationInput
  ) {
    const normalized = yield* normalizeGenerationInputEffect({
      defaultModelProfile: runtimeConfig.defaultModelProfile,
      input,
    })
    const model = yield* normalizeRequiredTextEffect("model", input.model)
    const provider = yield* normalizeRequiredTextEffect("provider", input.provider)
    const repository = yield* resolveRepositoryEffect()
    yield* requireWorkspaceOwnedByOrganizationEffect(repository, normalized)
    const generationId = yield* normalizeRequiredTextEffect("generationId", createGenerationId())
    const startedAt = now()
    const generation = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const record = yield* repository.createGenerationEffect({
          correlationId: normalized.correlationId,
          createdAt: startedAt,
          createdByUserId: normalized.createdByUserId,
          id: generationId,
          idempotencyKey: normalized.idempotencyKey,
          inputHash: normalized.inputHash,
          mode: runtimeConfig.defaultMode,
          model,
          modelProfile: normalized.modelProfile,
          operationKind: input.operationKind ?? "generate_text",
          organizationId: normalized.organizationId,
          promptId: normalized.promptId,
          promptVersion: normalized.promptVersion,
          provider,
          providerMetadataJson: input.providerMetadata ?? null,
          redactedInputJson: normalized.redactedInputJson,
          requestId: normalized.requestId,
          startedAt,
          status: "pending",
          updatedAt: startedAt,
          workflowRunId: normalized.workflowRunId,
          workspaceId: normalized.workspaceId,
        })

        yield* recordAiGenerationStartedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          generation: record,
        })

        return record
      })
    )

    return {
      generation,
    } satisfies StartExternalGenerationResult
  })
  const completeExternalGenerationEffect = Effect.fn("ai.service.completeExternalGeneration")(
    function* (input: CompleteExternalGenerationInput) {
      const generationId = yield* normalizeRequiredTextEffect("generationId", input.generationId)
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const completedAt = now()
      const outputMetadata = createOutputMetadata(input.redactedOutputMetadata, input.outputText)
      const generation = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          const record = yield* repository.completeGenerationEffect({
            generationId,
            organizationId,
            values: {
              completedAt,
              inputTokens: input.usage?.inputTokens ?? null,
              latencyMs: Math.max(0, completedAt.getTime() - input.startedAt.getTime()),
              outputHash: createSha256Hash(input.outputText),
              outputTokens: input.usage?.outputTokens ?? null,
              providerMetadataJson: input.providerMetadata ?? null,
              redactedOutputJson: outputMetadata,
              totalTokens: input.usage?.totalTokens ?? null,
            },
          })

          if (!record) {
            return yield* Effect.fail(new AiGenerationNotFoundError({ generationId }))
          }

          yield* recordAiGenerationCompletedAuditEffect(auditService, {
            actor: input.actor,
            context: input.context,
            generation: record,
          })

          return record
        })
      )

      return {
        generation,
      } satisfies CompleteExternalGenerationResult
    }
  )
  const failExternalGenerationEffect = Effect.fn("ai.service.failExternalGeneration")(function* (
    input: FailExternalGenerationInput
  ) {
    const generationId = yield* normalizeRequiredTextEffect("generationId", input.generationId)
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const provider = normalizeOptionalText(input.provider) ?? "external"
    const providerError = new AiProviderError({
      cause: input.error ?? new Error("External AI generation failed."),
      operation: "externalGeneration",
      provider,
    })
    const failedAt = now()
    const generation = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const record = yield* repository.failGenerationEffect({
          generationId,
          organizationId,
          values: {
            errorCode: providerError._tag,
            errorMessage: providerError.message,
            failedAt,
            providerMetadataJson: input.providerMetadata ?? null,
          },
        })

        if (!record) {
          return yield* Effect.fail(new AiGenerationNotFoundError({ generationId }))
        }

        yield* recordAiGenerationFailedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          generation: record,
        })

        return record
      })
    )

    return {
      generation,
    } satisfies FailExternalGenerationResult
  })
  const generateTextEffect = Effect.fn("ai.service.generateText")(function* (
    input: GenerateTextInput
  ) {
    const normalized = yield* normalizeGenerationInputEffect({
      defaultModelProfile: runtimeConfig.defaultModelProfile,
      input,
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
    completeExternalGenerationEffect,
    failExternalGenerationEffect,
    generateObjectEffect,
    generateTextEffect,
    getRuntimeConfigEffect,
    startExternalGenerationEffect,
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

function createOutputMetadata(
  metadata: AiGenerationMetadata | null | undefined,
  text: string
): AiGenerationMetadata {
  return {
    ...metadata,
    ...createTextOutputMetadata(text),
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
