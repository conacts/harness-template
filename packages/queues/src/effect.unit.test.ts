import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { runPromiseEffectOrThrow, runSyncEffectOrThrow } from "./effect.js"

describe("runPromiseEffectOrThrow", () => {
  it("resolves successful Effects", async () => {
    await expect(runPromiseEffectOrThrow(Effect.succeed("ok"))).resolves.toBe("ok")
  })

  it("rejects with the original typed failure", async () => {
    const error = new Error("expected queue failure")

    await expect(runPromiseEffectOrThrow(Effect.fail(error))).rejects.toBe(error)
  })

  it("rejects with the original defect", async () => {
    const defect = new Error("queue defect")

    await expect(runPromiseEffectOrThrow(Effect.die(defect))).rejects.toBe(defect)
  })
})

describe("runSyncEffectOrThrow", () => {
  it("returns successful Effects", () => {
    expect(runSyncEffectOrThrow(Effect.succeed("ok"))).toBe("ok")
  })

  it("throws the original typed failure", () => {
    const error = new Error("expected sync queue failure")
    let thrown: unknown

    try {
      runSyncEffectOrThrow(Effect.fail(error))
    } catch (caught) {
      thrown = caught
    }

    expect(thrown).toBe(error)
  })

  it("throws the original defect", () => {
    const defect = new Error("sync queue defect")
    let thrown: unknown

    try {
      runSyncEffectOrThrow(Effect.die(defect))
    } catch (caught) {
      thrown = caught
    }

    expect(thrown).toBe(defect)
  })
})
