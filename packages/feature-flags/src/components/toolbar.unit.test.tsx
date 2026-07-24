import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toolbar } from "./toolbar.js"

const mocks = vi.hoisted(() => ({
  keys: vi.fn<() => { readonly FLAGS_SECRET: string | undefined }>(),
  vercelToolbar: vi.fn<({ nonce }: { readonly nonce?: string }) => null>(),
}))

vi.mock("@vercel/toolbar/next", () => ({
  VercelToolbar: mocks.vercelToolbar,
}))

vi.mock("@repo/feature-flags/keys", () => ({
  keys: mocks.keys,
}))

describe("Toolbar", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("does not render the toolbar when it is disabled", () => {
    mocks.keys.mockReturnValue({ FLAGS_SECRET: undefined })

    expect(Toolbar({ nonce: "browser-nonce-123" })).toBeNull()
  })

  it("forwards the request nonce to the Vercel Toolbar", () => {
    mocks.keys.mockReturnValue({ FLAGS_SECRET: "configured" })

    expect(Toolbar({ nonce: "browser-nonce-123" })).toMatchObject({
      props: {
        nonce: "browser-nonce-123",
      },
    })
  })

  it("omits the nonce prop when the proxy header is unavailable", () => {
    mocks.keys.mockReturnValue({ FLAGS_SECRET: "configured" })

    expect(Toolbar({})).toMatchObject({
      props: {
        nonce: undefined,
      },
    })
  })
})
