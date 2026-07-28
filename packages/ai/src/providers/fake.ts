import { Effect } from "effect"

import { AiProviderError } from "../errors.js"
import { createSha256Hash } from "../hash.js"
import type {
  AiProvider,
  AiProviderGenerateObjectInput,
  AiProviderGenerateTextInput,
} from "../provider.js"

export type FakeAiTextResolver = (input: AiProviderGenerateTextInput) => string

export type FakeAiObjectResolver = (input: AiProviderGenerateObjectInput<unknown>) => unknown

export type CreateFakeAiProviderOptions = {
  readonly model?: string
  readonly object?: unknown
  readonly text?: FakeAiTextResolver | string
}

export function createFakeAiProvider(options: CreateFakeAiProviderOptions = {}): AiProvider {
  const provider = "fake"
  const model = options.model ?? "fake-model"

  return {
    mode: "fake",
    name: provider,
    selectModelEffect: Effect.fn("ai.provider.fake.selectModel")(() => Effect.succeed(model)),
    generateObjectEffect: Effect.fn("ai.provider.fake.generateObject")(function* (
      input: AiProviderGenerateObjectInput<unknown>
    ) {
      return yield* Effect.try({
        try: () => {
          const value = resolveObject(options.object, input)

          return {
            metadata: {
              fake: true,
              promptHash: createSha256Hash(input.prompt),
            },
            usage: createTokenUsage(input.prompt, serializeFakeObject(value)),
            value,
          }
        },
        catch: (cause) =>
          new AiProviderError({
            cause,
            operation: "generateObject",
            provider,
          }),
      })
    }),
    generateTextEffect: Effect.fn("ai.provider.fake.generateText")(function* (
      input: AiProviderGenerateTextInput
    ) {
      return yield* Effect.try({
        try: () => {
          const text = resolveText(options.text, input)

          return {
            metadata: {
              fake: true,
              promptHash: createSha256Hash(input.prompt),
            },
            text,
            usage: createTokenUsage(input.prompt, text),
          }
        },
        catch: (cause) =>
          new AiProviderError({
            cause,
            operation: "generateText",
            provider,
          }),
      })
    }),
  }
}

function resolveText(
  text: FakeAiTextResolver | string | undefined,
  input: AiProviderGenerateTextInput
) {
  if (typeof text === "function") {
    return text(input)
  }

  if (typeof text === "string") {
    return text
  }

  return `Fake AI response (${input.modelProfile}): ${createSha256Hash(input.prompt).slice(0, 19)}`
}

function resolveObject(object: unknown, input: AiProviderGenerateObjectInput<unknown>) {
  if (isFakeAiObjectResolver(object)) {
    return object(input)
  }

  if (object !== undefined) {
    return object
  }

  return {
    modelProfile: input.modelProfile,
    promptHash: createSha256Hash(input.prompt),
    result: "fake",
  }
}

function isFakeAiObjectResolver(value: unknown): value is FakeAiObjectResolver {
  return typeof value === "function"
}

function createTokenUsage(input: string, output: string) {
  const inputTokens = estimateTokens(input)
  const outputTokens = estimateTokens(output)

  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
  }
}

function estimateTokens(value: string): number {
  const trimmed = value.trim()

  if (!trimmed) {
    return 0
  }

  return trimmed.split(/\s+/).length
}

function serializeFakeObject(value: unknown): string {
  const serialized: unknown = JSON.stringify(value)

  return typeof serialized === "string" ? serialized : String(value)
}
