import { describe, expect, it } from "vitest"

import { ConnectorsProviderError } from "./errors.js"
import { classifyConnectorProviderError } from "./providers/retry.js"

describe("connector provider errors", () => {
  it("classifies retry and backoff behavior from stable provider error codes", () => {
    const rateLimit = classifyConnectorProviderError(
      new ConnectorsProviderError({
        code: "GOOGLE_DRIVE_RATE_LIMITED",
        message: "Rate limit exceeded.",
        operation: "sync",
        providerId: "google_drive",
        retryable: true,
      })
    )
    const cursorInvalid = classifyConnectorProviderError(
      new ConnectorsProviderError({
        code: "GOOGLE_DRIVE_CURSOR_INVALID",
        message: "Cursor is invalid.",
        operation: "sync",
        providerId: "google_drive",
      })
    )
    const capacity = classifyConnectorProviderError(
      new ConnectorsProviderError({
        code: "CONNECTOR_ARTIFACT_TOO_LARGE",
        message: "Artifact is too large.",
        operation: "fetch_artifact",
        providerId: "mock",
      })
    )

    expect(rateLimit).toEqual({
      backoffStrategy: "provider_retry_after",
      category: "rate_limit",
      maxAttempts: 5,
      retryable: true,
    })
    expect(cursorInvalid).toEqual({
      backoffStrategy: "none",
      category: "cursor_invalid",
      maxAttempts: 1,
      retryable: false,
    })
    expect(capacity).toEqual({
      backoffStrategy: "none",
      category: "capacity",
      maxAttempts: 1,
      retryable: false,
    })
  })
})
