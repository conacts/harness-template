import { afterEach, describe, expect, it, vi } from "vitest"

import { providerRequest } from "./http.js"

describe("providerRequest", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("redacts credentials, URLs, and provider response bodies from failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response('{"secret":"provider-detail"}', { status: 503, statusText: "Unavailable" })
      )
    )

    const failure = providerRequest({
      init: { headers: { Authorization: "Bearer secret-token" } },
      operation: "Create preview resource",
      parse: () => undefined,
      url: new URL("https://provider.invalid/resource?credential=secret-query"),
    })

    await expect(failure).rejects.toMatchObject({
      code: "provider_request_failed",
      message: "Create preview resource failed with provider status 503.",
      retryable: true,
    })
    await expect(failure).rejects.not.toThrow(/secret-token|secret-query|provider-detail/u)
  })

  it("treats an explicitly idempotent delete miss as success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 }))
    )

    await expect(
      providerRequest({
        init: { method: "DELETE" },
        notFoundIsSuccess: true,
        operation: "Delete preview resource",
        parse: () => undefined,
        url: new URL("https://provider.invalid/resource"),
      })
    ).resolves.toBeUndefined()
  })
})
