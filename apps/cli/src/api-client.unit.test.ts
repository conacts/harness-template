import { assert, describe, expect, it } from "@effect/vitest"
import type { OperationResponse } from "@repo/api-client"
import { readFetchInputUrl, readRequestBodyText } from "@repo/vitest-config/fetch"
import { Effect } from "effect"

import { buildApiUrl, createApiClient, type ApiClientResponse } from "./api-client.js"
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
            service: "api",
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

      const response = yield* client.getJsonEffect<OperationResponse<"getHealth", 200>>("/health")

      assert.deepStrictEqual(response, {
        data: {
          ok: true,
          service: "api",
        },
        status: 200,
        target: "https://api.example.test/health",
      })

      const headers = requestInit?.headers

      expect(headers).toBeInstanceOf(Headers)
      expect(new Headers(headers).get("x-api-key")).toBe("test-key")
    })
  )

  it.effect("sends JSON bodies for write requests", () =>
    Effect.gen(function* () {
      const requests: Array<{
        body?: string | null
        method?: string
        target: string
      }> = []
      const client = createApiClient({
        apiKey: "test-key",
        baseUrl: "https://api.example.test",
        fetch: async (input, init) => {
          const target = readFetchInputUrl(input)
          requests.push({
            body: readRequestBodyText(init?.body),
            method: init?.method,
            target,
          })

          if (init?.method === "DELETE") {
            return Response.json({
              deleted: true,
              workspaceId: "workspace_123",
            })
          }

          return Response.json(
            {
              createdAt: "2026-05-19T00:00:00.000Z",
              description: null,
              id: "workspace_123",
              name: "Control Plane",
              organizationId: "org_123",
              slug: "control-plane",
              updatedAt: "2026-05-19T00:00:00.000Z",
            },
            {
              status: init?.method === "POST" ? 201 : 200,
            }
          )
        },
      })

      yield* client.postJsonEffect("/workspaces", {
        name: "Control Plane",
      })
      yield* client.patchJsonEffect("/workspaces/workspace_123", {
        name: "Updated Workspace",
      })
      yield* client.deleteJsonEffect("/workspaces/workspace_123")

      assert.deepStrictEqual(requests, [
        {
          body: JSON.stringify({
            name: "Control Plane",
          }),
          method: "POST",
          target: "https://api.example.test/workspaces",
        },
        {
          body: JSON.stringify({
            name: "Updated Workspace",
          }),
          method: "PATCH",
          target: "https://api.example.test/workspaces/workspace_123",
        },
        {
          body: undefined,
          method: "DELETE",
          target: "https://api.example.test/workspaces/workspace_123",
        },
      ])
    })
  )

  it.effect("keeps Effect methods safe to call unbound", () =>
    Effect.gen(function* () {
      const { getJsonEffect } = createApiClient({
        baseUrl: "https://api.example.test",
        fetch: async () =>
          Response.json(
            {
              ok: true,
              service: "api",
            },
            {
              status: 200,
            }
          ),
      })

      const response = yield* getJsonEffect<OperationResponse<"getHealth", 200>>("/health")

      assert.deepStrictEqual(response.data, {
        ok: true,
        service: "api",
      })
      assert.strictEqual(response.target, "https://api.example.test/health")
    })
  )

  it.effect("preserves error response bodies", () =>
    Effect.gen(function* () {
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

      const error = yield* expectApiClientError(client.getJsonEffect("/ready"))

      assert.instanceOf(error, ApiResponseStatusError)
      assert.deepStrictEqual(error.body, {
        error: "Nope",
      })
      assert.strictEqual(error.status, 503)
      assert.strictEqual(error.target, "https://api.example.test/ready")
    })
  )

  it.effect("truncates large non-JSON error response bodies", () =>
    Effect.gen(function* () {
      const largeHtmlBody = `<html>${"x".repeat(1_200)}</html>`
      const client = createApiClient({
        baseUrl: "https://api.example.test",
        fetch: async () =>
          new Response(largeHtmlBody, {
            headers: {
              "content-type": "text/html",
            },
            status: 404,
          }),
      })

      const error = yield* expectApiClientError(client.getJsonEffect("/health"))

      assert.instanceOf(error, ApiResponseStatusError)
      if (typeof error.body !== "string") {
        assert.fail("Expected a string response body.")
      }
      expect(error.body).not.toBe(largeHtmlBody)
      expect(error.body).toContain("[truncated ")
      expect(error.body.length).toBeLessThan(1_100)
    })
  )

  it.effect("returns malformed JSON success responses as typed errors", () =>
    Effect.gen(function* () {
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

      const error = yield* expectApiClientError(client.getJsonEffect("/health"))

      assert.instanceOf(error, ApiInvalidJsonResponseError)
      assert.strictEqual(error.body, "{")
      assert.strictEqual(error.message, "Invalid JSON response.")
      assert.strictEqual(error.status, 200)
      assert.strictEqual(error.target, "https://api.example.test/health")
    })
  )

  it.effect("returns fetch failures as typed errors", () =>
    Effect.gen(function* () {
      const client = createApiClient({
        baseUrl: "https://api.example.test",
        fetch: async () => {
          throw new Error("connect ECONNREFUSED")
        },
      })

      const error = yield* expectApiClientError(client.getJsonEffect("/health"))

      assert.instanceOf(error, ApiFetchError)
      assert.strictEqual(error.message, "connect ECONNREFUSED")
      assert.strictEqual(error.target, "https://api.example.test/health")
    })
  )

  it.effect("returns response read failures as typed errors", () =>
    Effect.gen(function* () {
      const client = createApiClient({
        baseUrl: "https://api.example.test",
        fetch: async () =>
          new UnreadableResponse(null, {
            headers: new Headers({
              "content-type": "application/json",
            }),
            status: 200,
          }),
      })

      const error = yield* expectApiClientError(client.getJsonEffect("/health"))

      assert.instanceOf(error, ApiResponseReadError)
      assert.strictEqual(error.message, "Failed to read API response.")
      assert.strictEqual(error.target, "https://api.example.test/health")
    })
  )
})

class UnreadableResponse extends Response {
  override async text(): Promise<string> {
    throw new Error("read failed")
  }
}

function expectApiClientError<T>(
  effect: Effect.Effect<ApiClientResponse<T>, ApiClientError>
): Effect.Effect<ApiClientError, ApiClientResponse<T>> {
  return Effect.flip(effect)
}
