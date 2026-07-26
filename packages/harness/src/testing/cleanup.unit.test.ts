import { describe, expect, it } from "vitest"

import { createRetryableCleanupSlot } from "./cleanup.js"

describe("retryable test cleanup", () => {
  it("retains a failed cleanup until a later attempt succeeds", async () => {
    const slot = createRetryableCleanupSlot()
    const cleanupFailure = new Error("transient cleanup failure")
    let attempts = 0

    slot.register(async () => {
      attempts += 1

      if (attempts === 1) {
        throw cleanupFailure
      }
    })

    await expect(slot.run()).rejects.toBe(cleanupFailure)
    expect(slot.hasPendingCleanup()).toBe(true)

    await expect(slot.run()).resolves.toBeUndefined()
    expect(slot.hasPendingCleanup()).toBe(false)

    await expect(slot.run()).resolves.toBeUndefined()
    expect(attempts).toBe(2)
  })

  it("rejects replacing a cleanup that still needs to run", () => {
    const slot = createRetryableCleanupSlot()
    slot.register(async () => undefined)

    expect(() => {
      slot.register(async () => undefined)
    }).toThrow("Cannot replace a pending test cleanup.")
  })

  it("requires the retained cleanup to succeed before the next test can register", async () => {
    const slot = createRetryableCleanupSlot()
    const cleanupFailure = new Error("afterEach cleanup failed")
    let cleanupCanSucceed = false
    let replacementRan = false

    slot.register(async () => {
      if (!cleanupCanSucceed) {
        throw cleanupFailure
      }
    })

    await expect(slot.run()).rejects.toBe(cleanupFailure)
    expect(() => {
      slot.register(async () => {
        replacementRan = true
      })
    }).toThrow("Cannot replace a pending test cleanup.")

    cleanupCanSucceed = true
    await expect(slot.run()).resolves.toBeUndefined()

    slot.register(async () => {
      replacementRan = true
    })
    await expect(slot.run()).resolves.toBeUndefined()
    expect(replacementRan).toBe(true)
  })
})
