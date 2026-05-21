import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { runPromiseEffectOrThrow } from "./effect.js"

describe("runPromiseEffectOrThrow", () => {
  it("resolves successful effects", async () => {
    await expect(runPromiseEffectOrThrow(Effect.succeed("ok"))).resolves.toBe("ok")
  })

  it("rejects typed failures with the original failure value", async () => {
    const error = new Error("expected failure")

    await expect(runPromiseEffectOrThrow(Effect.fail(error))).rejects.toBe(error)
  })

  it("rejects defects with the original defect", async () => {
    const defect = new Error("unexpected defect")

    await expect(runPromiseEffectOrThrow(Effect.die(defect))).rejects.toBe(defect)
  })
})
