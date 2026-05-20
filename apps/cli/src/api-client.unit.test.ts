import { assert, describe, expect, it } from "@effect/vitest"
import { Result } from "better-result"
import { Effect } from "effect"

import {
  buildApiUrl,
  createApiClient,
  type ApiClientResponse,
  type ApiClientResult,
} from "./api-client.js"
import {
  ApiFetchError,
  ApiInvalidJsonResponseError,
  ApiResponseReadError,
  ApiResponseStatusError,
  type ApiClientError,
} from "./errors.js"

describe("buildApiUrl", () => {
  it("joins API base URLs and paths", () => {
    expect(buildApiUrl("https://api.example.test", "/health")).toBe(
      "https://api.example.test/health"
    )
  })
})

describe("createApiClient", () => {
  it.effect("returns JSON responses with request metadata", () =>
    Effect.gen(function* () {
      let requestInit: RequestInit | undefined
      const fetch = async (_input: string | URL | Request, init?: RequestInit) => {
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

      const response = yield* client.getJsonEffect<{ ok: true }>("/health")

      assert.deepStrictEqual(response, {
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
  )

  it("sends JSON bodies for write requests", async () => {
    const requests: Array<{
      body?: string | null
      method?: string
      target: string
    }> = []
    const client = createApiClient({
      apiKey: "test-key",
      baseUrl: "https://api.example.test",
      fetch: async (input, init) => {
        requests.push({
          body: init?.body?.toString(),
          method: init?.method,
          target: input.toString(),
        })

        return Response.json(
          {
            ok: true,
          },
          {
            status: 200,
          }
        )
      },
    })

    await unwrapOk(
      client.postJson("/projects", {
        name: "Control Plane",
      })
    )
    await unwrapOk(
      client.patchJson("/projects/project_123", {
        name: "Updated Project",
      })
    )
    await unwrapOk(client.deleteJson("/projects/project_123"))

    expect(requests).toEqual([
      {
        body: JSON.stringify({
          name: "Control Plane",
        }),
        method: "POST",
        target: "https://api.example.test/projects",
      },
      {
        body: JSON.stringify({
          name: "Updated Project",
        }),
        method: "PATCH",
        target: "https://api.example.test/projects/project_123",
      },
      {
        body: undefined,
        method: "DELETE",
        target: "https://api.example.test/projects/project_123",
      },
    ])
  })

  it("keeps compatibility methods safe to call unbound", async () => {
    const { getJson } = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: async () =>
        Response.json(
          {
            ok: true,
          },
          {
            status: 200,
          }
        ),
    })

    await expect(unwrapOk(getJson<{ ok: true }>("/health"))).resolves.toMatchObject({
      data: {
        ok: true,
      },
      target: "https://api.example.test/health",
    })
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

    const error = await unwrapErr(client.getJson("/ready"))

    expect(error).toBeInstanceOf(ApiResponseStatusError)
    expect(error).toMatchObject({
      body: {
        error: "Nope",
      },
      status: 503,
      target: "https://api.example.test/ready",
    })
  })

  it("returns malformed JSON success responses as typed errors", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: async () =>
        new Response("{", {
          headers: {
            "content-type": "application/json",
          },
          status: 200,
        }),
    })

    const error = await unwrapErr(client.getJson("/health"))

    expect(error).toBeInstanceOf(ApiInvalidJsonResponseError)
    expect(error).toMatchObject({
      body: "{",
      message: "Invalid JSON response.",
      status: 200,
      target: "https://api.example.test/health",
    })
  })

  it("returns fetch failures as typed errors", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: async () => {
        throw new Error("connect ECONNREFUSED")
      },
    })

    const error = await unwrapErr(client.getJson("/health"))

    expect(error).toBeInstanceOf(ApiFetchError)
    expect(error).toMatchObject({
      message: "connect ECONNREFUSED",
      target: "https://api.example.test/health",
    })
  })

  it("returns response read failures as typed errors", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.test",
      fetch: async () =>
        ({
          headers: new Headers({
            "content-type": "application/json",
          }),
          ok: true,
          status: 200,
          text: async () => {
            throw new Error("read failed")
          },
        }) as unknown as Response,
    })

    const error = await unwrapErr(client.getJson("/health"))

    expect(error).toBeInstanceOf(ApiResponseReadError)
    expect(error).toMatchObject({
      message: "Failed to read API response.",
      target: "https://api.example.test/health",
    })
  })
})

async function unwrapOk<T>(
  resultPromise: Promise<ApiClientResult<T>>
): Promise<ApiClientResponse<T>> {
  const result = await resultPromise

  if (Result.isError(result)) {
    throw result.error
  }

  return result.value
}

async function unwrapErr<T>(resultPromise: Promise<ApiClientResult<T>>): Promise<ApiClientError> {
  const result = await resultPromise

  if (!Result.isError(result)) {
    throw new Error("Expected API client response to fail.")
  }

  return result.error
}
