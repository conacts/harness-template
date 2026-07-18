import { describe, expect, it } from "vitest"

import { getUserAvatarUrl, getUserInitials } from "./user-presentation"

describe("user presentation", () => {
  it("derives initials from the real account name", () => {
    expect(getUserInitials({ email: "member@example.test", name: "Harness Member" })).toBe("HM")
  })

  it("falls back to the email and safely encodes avatar URLs", () => {
    expect(getUserInitials({ email: "member@example.test", name: " " })).toBe("ME")
    expect(getUserAvatarUrl("member+admin@example.test")).toContain("member%2Badmin%40example.test")
  })
})
