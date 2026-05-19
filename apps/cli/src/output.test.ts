import { describe, expect, it } from "vitest"

import {
  exitCodeForResult,
  failure,
  formatCliResult,
  success,
} from "./output.js"

describe("CLI output", () => {
  it("formats successful command envelopes as JSON", () => {
    const result = success({
      command: "health",
      data: {
        ok: true,
      },
      status: 200,
      target: "https://api.example.test/health",
    })

    expect(JSON.parse(formatCliResult(result))).toEqual({
      command: "health",
      data: {
        ok: true,
      },
      ok: true,
      status: 200,
      target: "https://api.example.test/health",
    })
    expect(exitCodeForResult(result)).toBe(0)
  })

  it("formats failed command envelopes as JSON", () => {
    const result = failure({
      command: "ready",
      error: {
        body: {
          ok: false,
        },
        message: "Request failed.",
      },
      status: 503,
      target: "https://api.example.test/ready",
    })

    expect(JSON.parse(formatCliResult(result))).toEqual({
      command: "ready",
      error: {
        body: {
          ok: false,
        },
        message: "Request failed.",
      },
      ok: false,
      status: 503,
      target: "https://api.example.test/ready",
    })
    expect(exitCodeForResult(result)).toBe(1)
  })
})
