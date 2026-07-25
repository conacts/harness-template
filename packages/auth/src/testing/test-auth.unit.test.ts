import { describe, expect, it } from "vitest"

import { createSignedBrowserSessionForTesting } from "./test-auth.js"

describe("Better Auth test sessions", () => {
  it("rejects an empty active organization before initializing a session", async () => {
    await expect(
      createSignedBrowserSessionForTesting({
        organizationId: "",
        userId: "user_test",
      })
    ).rejects.toThrow("Better Auth test session organizationId must be non-empty when provided.")
  })
})
