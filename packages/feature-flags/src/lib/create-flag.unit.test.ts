import type { Adapter } from "flags"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { createFlag, type FeatureFlagActor } from "./create-flag.js"

const decisionContext = {
  cookies: {} as never,
  headers: {} as never,
}

describe("createFlag", () => {
  it("decides providerless flags from their declared default", async () => {
    const disabledFlag = createFlag("disabled")
    const enabledFlag = createFlag("enabled", { defaultValue: true })

    expect(await decideFlag(disabledFlag, decisionContext)).toBe(false)
    expect(await decideFlag(enabledFlag, decisionContext)).toBe(true)
  })

  it("delegates configured decisions to an explicit adapter", async () => {
    const decide = vi.fn<Adapter<boolean, FeatureFlagActor>["decide"]>(() => true)
    const adapter = {
      decide,
    }
    const configuredFlag = createFlag("configured", {
      adapter,
      defaultValue: false,
      identify: async () => ({ key: "actor-1" }),
    })
    const entities = { key: "actor-1" } satisfies FeatureFlagActor

    expect(
      await decideFlag(configuredFlag, {
        ...decisionContext,
        entities,
      })
    ).toBe(true)
    expect(decide).toHaveBeenCalledWith({
      ...decisionContext,
      entities,
      key: "configured",
    })
  })
})

function decideFlag(
  featureFlag: ReturnType<typeof createFlag>,
  context: Parameters<NonNullable<ReturnType<typeof createFlag>["decide"]>>[0]
) {
  if (featureFlag.decide === undefined) {
    throw new Error("Expected a feature flag decision function.")
  }

  return Promise.resolve(featureFlag.decide(context))
}
