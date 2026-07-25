import { describe, expect, it } from "vitest"

import { readFormDataString } from "./form-data"

describe("readFormDataString", () => {
  it("returns text values and rejects missing or file values", () => {
    expect(readFormDataString("value")).toBe("value")
    expect(readFormDataString(null)).toBe("")
    expect(readFormDataString(new File(["contents"], "upload.txt"))).toBe("")
  })
})
