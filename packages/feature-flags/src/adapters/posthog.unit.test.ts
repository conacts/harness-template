import { RequestCookies } from "@edge-runtime/cookies"
import { HeadersAdapter, RequestCookiesAdapter } from "flags"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@repo/analytics/server", () => ({ analytics: undefined }))

import {
  createPostHogFeatureFlagAdapter,
  requirePostHogFeatureFlagAdapter,
  type PostHogFlagClient,
  type PostHogFlagEvaluation,
} from "./posthog.js"

const decisionContext = {
  cookies: RequestCookiesAdapter.seal(new RequestCookies(new Headers())),
  defaultValue: false,
  headers: HeadersAdapter.seal(new Headers()),
  key: "show-beta-feature",
}

describe("createPostHogFeatureFlagAdapter", () => {
  it("returns the declared default without an actor", async () => {
    const evaluateFlags = vi.fn<PostHogFlagClient["evaluateFlags"]>()
    const adapter = createPostHogFeatureFlagAdapter({ evaluateFlags })

    await expect(
      adapter.decide({
        ...decisionContext,
        entities: undefined,
      })
    ).resolves.toBe(false)
    expect(evaluateFlags).not.toHaveBeenCalled()
  })

  it("fails when an application explicitly requires an unconfigured adapter", () => {
    expect(() => requirePostHogFeatureFlagAdapter()).toThrow(
      "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is required when the PostHog feature flag adapter is selected."
    )
  })

  it("preserves configured PostHog boolean decisions", async () => {
    const getFlag = vi.fn<PostHogFlagEvaluation["getFlag"]>(() => true)
    const evaluateFlags = vi.fn<PostHogFlagClient["evaluateFlags"]>(async () => ({
      getFlag,
    }))
    const client = { evaluateFlags } satisfies PostHogFlagClient
    const adapter = createPostHogFeatureFlagAdapter(client)

    await expect(
      adapter.decide({
        ...decisionContext,
        entities: { key: "actor-1" },
      })
    ).resolves.toBe(true)
    expect(evaluateFlags).toHaveBeenCalledWith("actor-1", {
      flagKeys: ["show-beta-feature"],
    })
    expect(getFlag).toHaveBeenCalledWith("show-beta-feature")
  })

  it("falls back when PostHog returns a non-boolean value", async () => {
    const adapter = createPostHogFeatureFlagAdapter({
      evaluateFlags: vi.fn<PostHogFlagClient["evaluateFlags"]>(async () => ({
        getFlag: () => "unexpected",
      })),
    })

    await expect(
      adapter.decide({
        ...decisionContext,
        defaultValue: true,
        entities: { key: "actor-1" },
      })
    ).resolves.toBe(true)
  })
})
