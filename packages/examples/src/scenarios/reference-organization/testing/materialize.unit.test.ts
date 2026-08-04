import { describe, expect, it } from "vitest"

import { settleReferenceOrganizationPasswordWrites } from "./materialize.js"

describe("reference organization password materialization", () => {
  it("waits for every password write before reporting a failure", async () => {
    const firstFailure = new Error("simulated credential write failure")
    let finishPendingWrite: (() => void) | undefined
    let pendingWriteSettled = false
    const pendingWrite = new Promise<void>((resolve) => {
      finishPendingWrite = resolve
    }).finally(() => {
      pendingWriteSettled = true
    })

    const result = settleReferenceOrganizationPasswordWrites([
      Promise.reject(firstFailure),
      pendingWrite,
      Promise.resolve(),
      Promise.resolve(),
    ])

    await Promise.resolve()
    expect(pendingWriteSettled).toBe(false)

    finishPendingWrite?.()

    await expect(result).rejects.toBe(firstFailure)
    expect(pendingWriteSettled).toBe(true)
  })
})
