import type { GenerateAiTextRequest, JourneyApiClient } from "../api-client.js"
import { Effect } from "effect"

import {
  decodeRecordEffect,
  readRecordFieldEffect,
  readStringFieldEffect,
  type JsonRecord,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type AiTextGenerationJourneyStep = {
  readonly generationId: string
  readonly modelProfile: string
  readonly status: string
  readonly text: string
}

export async function generateAiTextStep(
  api: JourneyApiClient,
  input: GenerateAiTextRequest
): Promise<AiTextGenerationJourneyStep> {
  const response = await api.generateAiText(input)

  return Effect.runPromise(parseAiTextGenerationEffect(response))
}

function parseAiTextGenerationEffect(
  value: unknown
): Effect.Effect<AiTextGenerationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "generateAiText response")
    const generation = yield* readRecordFieldEffect(response, "generation", "generateAiText")

    return yield* decodeAiTextGenerationRecordEffect(response, generation)
  })
}

function decodeAiTextGenerationRecordEffect(
  response: JsonRecord,
  generation: JsonRecord
): Effect.Effect<AiTextGenerationJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      generationId: yield* readStringFieldEffect(generation, "id", "aiGeneration"),
      modelProfile: yield* readStringFieldEffect(generation, "modelProfile", "aiGeneration"),
      status: yield* readStringFieldEffect(generation, "status", "aiGeneration"),
      text: yield* readStringFieldEffect(response, "text", "generateAiText"),
    }
  })
}
