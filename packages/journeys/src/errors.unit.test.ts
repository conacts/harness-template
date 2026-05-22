import { describe, expect, test } from "vitest"

import { JourneyApiError } from "./api-client.js"
import {
  isJourneyError,
  JourneyAssertionError,
  JourneyCleanupError,
  JourneyDecodeError,
  JourneyHttpError,
  JourneySetupError,
} from "./errors.js"

describe("journey errors", () => {
  test("preserves HTTP failure details for current promise-based client callers", () => {
    const error = new JourneyApiError("POST https://api.test failed with 409.", {
      body: '{"code":"CONFLICT"}',
      method: "POST",
      requestId: "req_test",
      status: 409,
      url: "https://api.test/chats",
    })

    expect(error).toBeInstanceOf(JourneyHttpError)
    expect(error._tag).toBe("JourneyHttpError")
    expect(error.message).toBe("POST https://api.test failed with 409.")
    expect(error.details).toEqual({
      body: '{"code":"CONFLICT"}',
      method: "POST",
      requestId: "req_test",
      status: 409,
      url: "https://api.test/chats",
    })
  })

  test("identifies the typed journey error vocabulary", () => {
    const errors = [
      new JourneyAssertionError({
        actual: "missing",
        expectation: "audit action should exist",
        label: "audit actions",
      }),
      new JourneyCleanupError({
        cause: new Error("cleanup failed"),
        operation: "delete test resources",
      }),
      new JourneyDecodeError({
        cause: new Error("missing id"),
        field: "id",
        label: "conversation",
      }),
      new JourneySetupError({
        cause: new Error("setup failed"),
        operation: "create organization fixture",
      }),
    ]

    expect(errors.every(isJourneyError)).toBe(true)
    expect(isJourneyError(new Error("plain"))).toBe(false)
  })
})
