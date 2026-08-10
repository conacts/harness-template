import { describe, expect, it } from "vitest"

import { shouldAllowHttpInvitationLinks } from "./invitation-link-policy.js"

describe("shouldAllowHttpInvitationLinks", () => {
  it.each([
    ["local", true],
    ["self-hosted", true],
    ["vercel", false],
  ] as const)("allows HTTP for the %s runtime: %s", (kind, expected) => {
    expect(shouldAllowHttpInvitationLinks({ kind })).toBe(expected)
  })
})
