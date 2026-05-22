import { Effect } from "effect"
import { afterEach, describe, expect, test, vi } from "vitest"

import {
  createJourneyApiClient,
  createJourneyEffectApiClient,
  JourneyApiError,
} from "./api-client.js"
import { JourneyDecodeError, JourneyHttpError } from "./errors.js"

describe("journey Effect API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test("exposes the same method surface as the promise client", () => {
    const options = createClientOptions()

    expect(Object.keys(createJourneyEffectApiClient(options)).sort()).toEqual(
      Object.keys(createJourneyApiClient(options)).sort()
    )
  })

  test("returns parsed JSON through Effect", async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
      })
    )
    const client = createJourneyEffectApiClient(createClientOptions())
    const response = await Effect.runPromise(client.health())

    expect(response).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/health",
      expect.objectContaining({
        method: "GET",
      })
    )
  })

  test("fails with a typed HTTP error for non-OK responses", async () => {
    stubFetch(
      new Response(JSON.stringify({ code: "CONFLICT" }), {
        headers: {
          "x-request-id": "req_journey",
        },
        status: 409,
      })
    )
    const client = createJourneyEffectApiClient(createClientOptions())
    const error = await Effect.runPromise(Effect.flip(client.health()))

    expect(error).toBeInstanceOf(JourneyHttpError)

    if (!(error instanceof JourneyHttpError)) {
      throw error
    }

    expect(error.status).toBe(409)
    expect(error.requestId).toBe("req_journey")
    expect(error.details).toEqual({
      body: '{"code":"CONFLICT"}',
      method: "GET",
      requestId: "req_journey",
      status: 409,
      url: "https://api.example.test/health",
    })
  })

  test("fails with a typed HTTP error when fetch cannot receive a response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("connection refused")
      })
    )
    const client = createJourneyEffectApiClient(createClientOptions())
    const error = await Effect.runPromise(Effect.flip(client.health()))

    expect(error).toBeInstanceOf(JourneyHttpError)

    if (!(error instanceof JourneyHttpError)) {
      throw error
    }

    expect(error.status).toBe(0)
    expect(error.message).toBe(
      "GET https://api.example.test/health failed before receiving an HTTP response."
    )
  })

  test("fails with a typed decode error for invalid JSON responses", async () => {
    stubFetch(
      new Response("{", {
        status: 200,
      })
    )
    const client = createJourneyEffectApiClient(createClientOptions())
    const error = await Effect.runPromise(Effect.flip(client.ready()))

    expect(error).toBeInstanceOf(JourneyDecodeError)

    if (!(error instanceof JourneyDecodeError)) {
      throw error
    }

    expect(error.label).toBe("GET https://api.example.test/ready response")
  })

  test("keeps promise client HTTP errors compatible while using typed internals", async () => {
    stubFetch(
      new Response("nope", {
        status: 503,
      })
    )
    const client = createJourneyApiClient(createClientOptions())

    try {
      await client.health()
      throw new Error("Expected promise client request to fail.")
    } catch (error) {
      expect(error).toBeInstanceOf(JourneyApiError)

      if (!(error instanceof JourneyApiError)) {
        throw error
      }

      expect(error.details.status).toBe(503)
    }
  })
})

function createClientOptions() {
  return {
    apiKey: "journey_test_key",
    baseUrl: "https://api.example.test",
  }
}

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async () => response)

  vi.stubGlobal("fetch", fetchMock)

  return fetchMock
}
