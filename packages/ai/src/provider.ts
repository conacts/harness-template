import type { Effect } from "effect"
import type { z } from "zod"

import type { AiGenerationMetadata } from "@repo/db/schema"

import type { AiConfigurationError, AiProviderError } from "./errors.js"
import type { AiOperationMode } from "./operations.js"

export type AiTokenUsage = {
  readonly inputTokens?: number
  readonly outputTokens?: number
  readonly totalTokens?: number
}

export type AiProviderGenerateTextInput = {
  readonly generationId: string
  readonly model: string
  readonly modelProfile: string
  readonly prompt: string
}

export type AiProviderGenerateObjectInput<TOutput> = AiProviderGenerateTextInput & {
  readonly schema: AiObjectSchema<TOutput>
}

export type AiProviderGenerateTextResult = {
  readonly metadata?: AiGenerationMetadata
  readonly text: string
  readonly usage?: AiTokenUsage
}

export type AiProviderGenerateObjectResult = {
  readonly metadata?: AiGenerationMetadata
  readonly usage?: AiTokenUsage
  readonly value: unknown
}

export type AiProvider = {
  readonly mode: AiOperationMode
  readonly name: string
  readonly selectModelEffect: (input: {
    readonly modelProfile: string
  }) => Effect.Effect<string, AiConfigurationError | AiProviderError>
  readonly generateObjectEffect: <TOutput>(
    input: AiProviderGenerateObjectInput<TOutput>
  ) => Effect.Effect<AiProviderGenerateObjectResult, AiProviderError>
  readonly generateTextEffect: (
    input: AiProviderGenerateTextInput
  ) => Effect.Effect<AiProviderGenerateTextResult, AiProviderError>
}

export type AiObjectSchema<TOutput> = z.ZodType<TOutput>
