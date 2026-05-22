import { Effect } from "effect"
import { describe, expect, test } from "vitest"

import { JourneyHttpError, JourneySetupError } from "../errors.js"
import { runJourneyStepEffect } from "./effect.js"

describe("journey flow step bridge", () => {
  test("returns the promised step value", async () => {
    const value = await Effect.runPromise(
      runJourneyStepEffect("successful step", async () => ({
        ok: true,
      }))
    )

    expect(value).toEqual({
      ok: true,
    })
  })

  test("preserves existing typed journey failures", async () => {
    const original = new JourneyHttpError({
      body: "nope",
      method: "GET",
      status: 503,
      url: "https://api.example.test/health",
    })
    const error = await Effect.runPromise(
      Effect.flip(
        runJourneyStepEffect("typed failing step", async () => {
          throw original
        })
      )
    )

    expect(error).toBe(original)
  })

  test("wraps unknown thrown errors as setup failures", async () => {
    const error = await Effect.runPromise(
      Effect.flip(
        runJourneyStepEffect("unknown failing step", async () => {
          throw new Error("boom")
        })
      )
    )

    expect(error).toBeInstanceOf(JourneySetupError)

    if (!(error instanceof JourneySetupError)) {
      throw error
    }

    expect(error.operation).toBe("unknown failing step")
  })
})
