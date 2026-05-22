import { randomUUID } from "node:crypto"

import { Effect } from "effect"

import { createAuditService, type AuditService } from "@repo/audit"
import type { AiGenerationMetadata } from "@repo/db/schema"

import type { AiAuditContext } from "./audit/index.js"
import {
  recordAiGenerationCompletedAuditEffect,
  recordAiGenerationFailedAuditEffect,
  recordAiGenerationStartedAuditEffect,
} from "./audit/index.js"
import { aiModelProfileSchema, env, type AiEnv } from "./env.js"
import {
  AiConfigurationError,
  AiGenerationNotFoundError,
  AiInputError,
  AiOutputValidationError,
  AiRepositoryError,
  type AiServiceError,
} from "./errors.js"
import { createSha256Hash, createUnknownHash } from "./hash.js"
import type { AiOperationMode } from "./operations.js"
import type { AiObjectSchema, AiProvider, AiTokenUsage } from "./provider.js"
import { createFakeAiProvider } from "./providers/fake.js"
import type { AiGenerationRecord, AiGenerationRepository } from "./repository.js"
import { createDefaultAiGenerationRepositoryEffect } from "./repository.js"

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

type NormalizedGenerationInput = {
  readonly correlationId: string | null
  readonly createdByUserId: string | null
  readonly idempotencyKey: string | null
  readonly inputHash: string
  readonly modelProfile: string
  readonly organizationId: string
  readonly prompt: string
  readonly promptId: string | null
  readonly promptVersion: string | null
  readonly redactedInputJson: AiGenerationMetadata
  readonly requestId: string | null
  readonly workflowRunId: string | null
  readonly workspaceId: string | null
}

export function createAiService(options: CreateAiServiceOptions = {}): AiService {
  const aiEnv = options.aiEnv ?? env
  const auditService = options.audit ?? createAuditService()
  const packageName = options.packageName ?? "@repo/ai"
  const createGenerationId = options.createGenerationId ?? createDefaultAiGenerationId
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const runtimeConfig = {
    defaultMode: aiEnv.AI_MODE,
    defaultModelProfile: aiEnv.AI_MODEL_PROFILE,
  } satisfies AiRuntimeConfig
  const resolveRepositoryEffect = Effect.fn("ai.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultAiGenerationRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new AiRepositoryError({
          cause,
          operation: "resolveAiGenerationRepository",
        }),
    })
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
    const provider = yield* resolveProviderEffect()
    const model = yield* provider.selectModelEffect({
      modelProfile: normalized.modelProfile,
    })
    const repository = yield* resolveRepositoryEffect()
    const generationId = yield* normalizeRequiredTextEffect("generationId", createGenerationId())
    const startedAt = now()
    const pendingGeneration = yield* repository.createGenerationEffect({
      ...createBaseGenerationRecordInput({
        generationId,
        input: normalized,
        model,
        provider,
        startedAt,
      }),
      operationKind: "generate_text",
    })
    yield* recordAiGenerationStartedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      generation: pendingGeneration,
    })
    const providerResult = yield* provider
      .generateTextEffect({
        generationId: pendingGeneration.id,
        model,
        modelProfile: normalized.modelProfile,
        prompt: normalized.prompt,
      })
      .pipe(
        Effect.catch((error) =>
          markGenerationFailedEffect(repository, {
            auditContext: input,
            auditService,
            error,
            generationId: pendingGeneration.id,
            organizationId: normalized.organizationId,
            now,
            providerMetadata: null,
          })
        )
      )
    const completedGeneration = yield* completeGenerationEffect(repository, {
      generationId: pendingGeneration.id,
      organizationId: normalized.organizationId,
      outputHash: createSha256Hash(providerResult.text),
      outputMetadata: createTextOutputMetadata(providerResult.text),
      providerMetadata: providerResult.metadata ?? null,
      startedAt,
      now,
      usage: providerResult.usage,
    })
    yield* recordAiGenerationCompletedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      generation: completedGeneration,
    })

    return {
      generation: completedGeneration,
      text: providerResult.text,
      usage: providerResult.usage,
    } satisfies GenerateTextResult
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
    const generationId = yield* normalizeRequiredTextEffect("generationId", createGenerationId())
    const startedAt = now()
    const pendingGeneration = yield* repository.createGenerationEffect({
      ...createBaseGenerationRecordInput({
        generationId,
        input: normalized,
        model,
        provider,
        startedAt,
      }),
      operationKind: "generate_object",
    })
    yield* recordAiGenerationStartedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      generation: pendingGeneration,
    })
    const providerResult = yield* provider
      .generateObjectEffect({
        generationId: pendingGeneration.id,
        model,
        modelProfile: normalized.modelProfile,
        prompt: normalized.prompt,
        schema: input.schema,
      })
      .pipe(
        Effect.catch((error) =>
          markGenerationFailedEffect(repository, {
            auditContext: input,
            auditService,
            error,
            generationId: pendingGeneration.id,
            organizationId: normalized.organizationId,
            now,
            providerMetadata: null,
          })
        )
      )
    const parsed = input.schema.safeParse(providerResult.value)

    if (!parsed.success) {
      const validationError = new AiOutputValidationError({
        generationId: pendingGeneration.id,
        reason: parsed.error.message,
      })

      return yield* markGenerationFailedEffect(repository, {
        auditContext: input,
        auditService,
        error: validationError,
        generationId: pendingGeneration.id,
        organizationId: normalized.organizationId,
        now,
        providerMetadata: providerResult.metadata ?? null,
      })
    }

    const completedGeneration = yield* completeGenerationEffect(repository, {
      generationId: pendingGeneration.id,
      organizationId: normalized.organizationId,
      outputHash: createUnknownHash(parsed.data),
      outputMetadata: createObjectOutputMetadata(parsed.data),
      providerMetadata: providerResult.metadata ?? null,
      startedAt,
      now,
      usage: providerResult.usage,
    })
    yield* recordAiGenerationCompletedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      generation: completedGeneration,
    })

    return {
      generation: completedGeneration,
      usage: providerResult.usage,
      value: parsed.data,
    } satisfies GenerateObjectResult<TOutput>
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
    const moduleSpecifier = "./providers/vercel-gateway.js"

    return yield* Effect.tryPromise({
      try: () => import(moduleSpecifier) as Promise<typeof import("./providers/vercel-gateway.js")>,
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

function createBaseGenerationRecordInput(args: {
  readonly generationId: string
  readonly input: NormalizedGenerationInput
  readonly model: string
  readonly provider: AiProvider
  readonly startedAt: Date
}) {
  return {
    correlationId: args.input.correlationId,
    createdAt: args.startedAt,
    createdByUserId: args.input.createdByUserId,
    id: args.generationId,
    idempotencyKey: args.input.idempotencyKey,
    inputHash: args.input.inputHash,
    mode: args.provider.mode,
    model: args.model,
    modelProfile: args.input.modelProfile,
    organizationId: args.input.organizationId,
    promptId: args.input.promptId,
    promptVersion: args.input.promptVersion,
    provider: args.provider.name,
    redactedInputJson: args.input.redactedInputJson,
    requestId: args.input.requestId,
    startedAt: args.startedAt,
    status: "pending",
    updatedAt: args.startedAt,
    workflowRunId: args.input.workflowRunId,
    workspaceId: args.input.workspaceId,
  } satisfies Omit<Parameters<AiGenerationRepository["createGenerationEffect"]>[0], "operationKind">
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

function completeGenerationEffect(
  repository: AiGenerationRepository,
  args: {
    readonly generationId: string
    readonly now: () => Date
    readonly organizationId: string
    readonly outputHash: string
    readonly outputMetadata: AiGenerationMetadata
    readonly providerMetadata: AiGenerationMetadata | null
    readonly startedAt: Date
    readonly usage: AiTokenUsage | undefined
  }
): Effect.Effect<AiGenerationRecord, AiGenerationNotFoundError | AiRepositoryError> {
  const completedAt = args.now()

  return repository
    .completeGenerationEffect({
      generationId: args.generationId,
      organizationId: args.organizationId,
      values: {
        completedAt,
        inputTokens: args.usage?.inputTokens ?? null,
        latencyMs: Math.max(0, completedAt.getTime() - args.startedAt.getTime()),
        outputHash: args.outputHash,
        outputTokens: args.usage?.outputTokens ?? null,
        providerMetadataJson: args.providerMetadata,
        redactedOutputJson: args.outputMetadata,
        totalTokens: args.usage?.totalTokens ?? null,
      },
    })
    .pipe(
      Effect.flatMap((generation) =>
        generation
          ? Effect.succeed(generation)
          : Effect.fail(new AiGenerationNotFoundError({ generationId: args.generationId }))
      )
    )
}

function markGenerationFailedEffect(
  repository: AiGenerationRepository,
  args: {
    readonly auditContext: AiAuditContext
    readonly auditService: AuditService
    readonly error: AiServiceError
    readonly generationId: string
    readonly now: () => Date
    readonly organizationId: string
    readonly providerMetadata: AiGenerationMetadata | null
  }
): Effect.Effect<never, AiGenerationNotFoundError | AiRepositoryError | AiServiceError> {
  return repository
    .failGenerationEffect({
      generationId: args.generationId,
      organizationId: args.organizationId,
      values: {
        errorCode: args.error._tag,
        errorMessage: args.error.message,
        failedAt: args.now(),
        providerMetadataJson: args.providerMetadata,
      },
    })
    .pipe(
      Effect.flatMap((generation) =>
        generation
          ? recordAiGenerationFailedAuditEffect(args.auditService, {
              actor: args.auditContext.actor,
              context: args.auditContext.context,
              generation,
            }).pipe(Effect.flatMap(() => Effect.fail(args.error)))
          : Effect.fail(new AiGenerationNotFoundError({ generationId: args.generationId }))
      )
    )
}
