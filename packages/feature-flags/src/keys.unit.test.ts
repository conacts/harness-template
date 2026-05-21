import { describe, expect, it } from "vitest"

import { createFeatureFlagsEnv, flagsSecretGenerateCommand } from "./keys.js"

describe("createFeatureFlagsEnv", () => {
  it("accepts missing FLAGS_SECRET for non-toolbar environments", () => {
    expect(createFeatureFlagsEnv({}).FLAGS_SECRET).toBeUndefined()
  })

  it("accepts a 32-byte base64url FLAGS_SECRET", () => {
    expect(
      createFeatureFlagsEnv({
        FLAGS_SECRET: "v3vLSBlORc73uiGB5QdtUvDZ7LgogroPC--Vt3YgrBQ",
      }).FLAGS_SECRET
    ).toBe("v3vLSBlORc73uiGB5QdtUvDZ7LgogroPC--Vt3YgrBQ")
  })

  it("rejects malformed FLAGS_SECRET values with the generation command", () => {
    expect(() =>
      createFeatureFlagsEnv({
        FLAGS_SECRET: "not-secret-enough",
      })
    ).toThrow(flagsSecretGenerateCommand)
  })
})
