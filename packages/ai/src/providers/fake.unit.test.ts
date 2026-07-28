import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod"

import { createSha256Hash } from "../hash.js"
import { createFakeAiProvider, type FakeAiObjectResolver } from "./fake.js"

describe("createFakeAiProvider", () => {
  it.effect("returns stable text for the same prompt and profile", () =>
    Effect.gen(function* () {
      const provider = createFakeAiProvider()
      const model = yield* provider.selectModelEffect({
        modelProfile: "default",
      })
      const input = {
        generationId: "ai_gen_1",
        model,
        modelProfile: "default",
        prompt: "Summarize this document.",
      }
      const first = yield* provider.generateTextEffect(input)
      const second = yield* provider.generateTextEffect(input)

      assert.deepStrictEqual(first, second)
      assert.strictEqual(
        first.text,
        `Fake AI response (default): ${createSha256Hash(input.prompt).slice(0, 19)}`
      )
      assert.deepStrictEqual(first.metadata, {
        fake: true,
        promptHash: createSha256Hash(input.prompt),
      })
    })
  )

  it.effect("returns stable objects for the same prompt and profile", () =>
    Effect.gen(function* () {
      const provider = createFakeAiProvider()
      const model = yield* provider.selectModelEffect({
        modelProfile: "document-ocr",
      })
      const input = {
        generationId: "ai_gen_1",
        model,
        modelProfile: "document-ocr",
        prompt: "Extract title.",
        schema: z.object({
          modelProfile: z.string(),
          promptHash: z.string(),
          result: z.string(),
        }),
      }
      const first = yield* provider.generateObjectEffect(input)
      const second = yield* provider.generateObjectEffect(input)

      assert.deepStrictEqual(first, second)
      assert.deepStrictEqual(first.value, {
        modelProfile: "document-ocr",
        promptHash: createSha256Hash(input.prompt),
        result: "fake",
      })
    })
  )

  it.effect("resolves input-dependent fake objects", () =>
    Effect.gen(function* () {
      const resolveObject: FakeAiObjectResolver = (input) => ({
        generationId: input.generationId,
        modelProfile: input.modelProfile,
        prompt: input.prompt,
      })
      const provider = createFakeAiProvider({
        object: resolveObject,
      })
      const model = yield* provider.selectModelEffect({
        modelProfile: "document-ocr",
      })
      const result = yield* provider.generateObjectEffect({
        generationId: "ai_gen_resolver",
        model,
        modelProfile: "document-ocr",
        prompt: "Extract the resolver input.",
        schema: z.object({
          generationId: z.string(),
          modelProfile: z.string(),
          prompt: z.string(),
        }),
      })

      assert.deepStrictEqual(result.value, {
        generationId: "ai_gen_resolver",
        modelProfile: "document-ocr",
        prompt: "Extract the resolver input.",
      })
    })
  )
})
