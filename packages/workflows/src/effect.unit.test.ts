import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "./effect.js"

describe("runPromiseEffectOrThrow", () => {
  it("resolves successful Effects", async () => {
    await expect(runPromiseEffectOrThrow(Effect.succeed("ok"))).resolves.toBe("ok")
  })

  it("rejects with the original typed failure", async () => {
    const error = new Error("expected workflow failure")

    await expect(runPromiseEffectOrThrow(Effect.fail(error))).rejects.toBe(error)
  })

  it("rejects with the original defect", async () => {
    const defect = new Error("workflow defect")

    await expect(runPromiseEffectOrThrow(Effect.die(defect))).rejects.toBe(defect)
  })
})
