import { afterEach, describe, expect, it } from "vitest"

import { createProgram } from "./index.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

describe("CLI entrypoint", () => {
  afterEach(() => {
    process.exitCode = undefined
  })

  it("accepts API options before the command", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async () =>
          Response.json({
            ok: true,
            service: "api",
          }),
      },
      stdout,
    })

    await program.parseAsync(["--direct", "health"], {
      from: "user",
    })

    expect(JSON.parse(getOutput())).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/health",
    })
    expect(process.exitCode).toBe(0)
  })

  it("accepts API options after the command", async () => {
    const { getOutput, stdout } = createWritableStream()
    const program = createProgram({
      commandOptions: {
        env,
        fetch: async () =>
          Response.json({
            ok: true,
            service: "api",
          }),
      },
      stdout,
    })

    await program.parseAsync(["health", "--direct"], {
      from: "user",
    })

    expect(JSON.parse(getOutput())).toMatchObject({
      ok: true,
      target: "http://127.0.0.1:4000/health",
    })
    expect(process.exitCode).toBe(0)
  })
})

function createWritableStream() {
  let output = ""

  return {
    getOutput: () => output,
    stdout: {
      write: (chunk: string) => {
        output += chunk
      },
    },
  }
}
