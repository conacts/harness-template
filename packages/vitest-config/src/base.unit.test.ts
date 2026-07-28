import { describe, expect, it } from "vitest"

import { baseVitestTestConfig, createVitestConfig } from "./base.js"

describe("shared Vitest focused-test policy", () => {
  it("rejects focused tests independently of the ambient CI environment", () => {
    expect(baseVitestTestConfig.allowOnly).toBe(false)
    expect(createVitestConfig()).toMatchObject({
      test: {
        allowOnly: false,
      },
    })
  })

  it("cannot be overridden by a workspace config", () => {
    const config = createVitestConfig({
      // @ts-expect-error -- Shared profiles intentionally reject focused-test opt-ins.
      allowOnly: true,
    })

    expect(config).toMatchObject({
      test: {
        allowOnly: false,
      },
    })
  })
})
