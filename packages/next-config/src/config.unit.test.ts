import { describe, expect, it } from "vitest"

import { createNextConfig } from "./index.js"

describe("shared Next.js config", () => {
  it("adds standalone output only when a deployment opts into it", () => {
    expect(createNextConfig()).not.toHaveProperty("output")
    expect(
      createNextConfig({
        standalone: {
          outputFileTracingRoot: "/workspace",
        },
      })
    ).toMatchObject({
      output: "standalone",
      outputFileTracingRoot: "/workspace",
    })
  })
})
