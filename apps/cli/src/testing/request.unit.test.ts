import {
  parseJsonRequestBody,
  parseOptionalJsonRequestBody,
  readFetchInputUrl,
  readRequestBodyText,
} from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

describe("request test helpers", () => {
  it("reads every supported fetch input without implicit object stringification", () => {
    expect(readFetchInputUrl("https://api.example.test/string")).toBe(
      "https://api.example.test/string"
    )
    expect(readFetchInputUrl(new URL("https://api.example.test/url"))).toBe(
      "https://api.example.test/url"
    )
    expect(readFetchInputUrl(new Request("https://api.example.test/request"))).toBe(
      "https://api.example.test/request"
    )
  })

  it("reads string bodies and rejects non-string bodies", () => {
    expect(readRequestBodyText(undefined)).toBeUndefined()
    expect(readRequestBodyText(null)).toBeUndefined()
    expect(readRequestBodyText("body")).toBe("body")
    expect(() => readRequestBodyText(new URLSearchParams())).toThrow(
      "Expected the request body to be a string."
    )
  })

  it("parses required and optional JSON request bodies", () => {
    expect(parseJsonRequestBody('{"ok":true}')).toEqual({ ok: true })
    expect(parseOptionalJsonRequestBody('{"ok":true}')).toEqual({ ok: true })
    expect(parseOptionalJsonRequestBody(undefined)).toBeUndefined()
    expect(parseOptionalJsonRequestBody("")).toBeUndefined()
    expect(() => parseJsonRequestBody(undefined)).toThrow("Expected a JSON request body.")
  })
})
