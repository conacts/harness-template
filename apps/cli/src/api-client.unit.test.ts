import { describe, expect, it } from "vitest"

import { ApiRequestError, buildApiUrl, createApiClient } from "./api-client.js"

describe("buildApiUrl", () => {
  it("joins API base URLs and paths", () => {
    expect(buildApiUrl("https://api.example.test", "/health")).toBe(
      "https://api.example.test/health"
    )
  })
})

describe("createApiClient", () => {
  it("returns JSON responses with request metadata", async () => {
    let requestInit: RequestInit | undefined
    const fetch = async (
      _input: string | URL | Request,
      init?: RequestInit
    ) => {
      requestInit = init

      return Response.json(
        {
          ok: true,
        },
        {
          status: 200,
        }
      )
    }
    const client = createApiClient({
      apiKey: "test-key",
      baseUrl: "https://api.example.test",
      fetch,
    })

    await expect(client.getJson("/health")).resolves.toEqual({
      data: {
        ok: true,
      },
      status: 200,
      target: "https://api.example.test/health",
    })

    const headers = requestInit?.headers

    expect(headers).toBeInstanceOf(Headers)
    expect((headers as Headers).get("x-api-key")).toBe("test-key")
  })

  it("preserves error response bodies", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: async () =>
        Response.json(
          {
            error: "Nope",
          },
          {
            status: 503,
          }
        ),
    })

    await expect(client.getJson("/ready")).rejects.toMatchObject({
      body: {
        error: "Nope",
      },
      status: 503,
      target: "https://api.example.test/ready",
    } satisfies Partial<ApiRequestError>)
  })
})
