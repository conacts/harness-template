import { describe, expect, it } from "vitest"

import { getPasswordAuthReturnTo } from "./password-auth-errors"

describe("password auth return targets", () => {
  it("rejects malformed URLs instead of throwing", () => {
    expect(getPasswordAuthReturnTo("http://[")).toBeUndefined()
  })
})
