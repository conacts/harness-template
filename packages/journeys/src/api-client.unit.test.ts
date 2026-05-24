import { Effect } from "effect"
import { afterEach, describe, expect, test, vi } from "vitest"

import {
  createJourneyApiClient,
  createJourneyEffectApiClient,
  JourneyApiError,
  requestJourneyApiJson,
  requestJourneyApiJsonEffect,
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

  test("exposes a shared request helper for generated journey operation adapters", async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify({ id: "starter_123" }), {
        status: 200,
      })
    )
    const response = await requestJourneyApiJson(createClientOptions(), {
      body: {
        name: "Starter",
      },
      method: "POST",
      path: "/starter-domain",
    })

    expect(response).toEqual({ id: "starter_123" })
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/starter-domain",
      expect.objectContaining({
        method: "POST",
      })
    )
  })

  test("exposes the shared request helper as typed Effect", async () => {
    stubFetch(
      new Response("nope", {
        status: 500,
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        requestJourneyApiJsonEffect(createClientOptions(), {
          method: "GET",
          path: "/starter-domain",
        })
      )
    )

    expect(error).toBeInstanceOf(JourneyHttpError)
  })

  test("builds evidence claim bundle requests", async () => {
    const fetchMock = stubFetch(
      new Response(
        JSON.stringify({
          citationCount: 0,
          citations: [],
          claim: {
            aiGenerationId: null,
            claimKey: null,
            claimText: "Customer data is encrypted at rest.",
            confidenceScore: null,
            createdAt: "2026-05-21T00:00:00.000Z",
            createdByUserId: null,
            id: "eclaim_123",
            organizationId: "org_123",
            sourceResource: null,
            supportStatus: "unassessed",
            updatedAt: "2026-05-21T00:00:00.000Z",
            workspaceId: null,
          },
          sourceResource: null,
          supportStatus: "unassessed",
        }),
        {
          status: 200,
        }
      )
    )
    const client = createJourneyApiClient(createClientOptions())
    const response = await client.getEvidenceClaimBundle(
      {
        evidenceClaimId: "eclaim_123",
      },
      {
        organizationId: "org_123",
      }
    )

    expect(response).toMatchObject({
      citationCount: 0,
      supportStatus: "unassessed",
    })
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/evidence/claims/eclaim_123/bundle?organizationId=org_123",
      expect.objectContaining({
        method: "GET",
      })
    )
  })

  test("builds uploaded text document requests", async () => {
    const fetchMock = stubFetch(
      new Response(
        JSON.stringify({
          storageObject: {
            byteSize: 10,
            checksumSha256: null,
            contentType: "text/markdown",
            createdAt: "2026-05-21T00:00:00.000Z",
            id: "obj_123",
            objectKey: "orgs/org_123/documents/obj_123/policy.txt",
            organizationId: "org_123",
            originalFilename: "policy.md",
            status: "available",
            updatedAt: "2026-05-21T00:00:00.000Z",
          },
          version: {
            byteSize: 10,
            checksumSha256: null,
            contentType: "text/markdown",
            createdAt: "2026-05-21T00:00:00.000Z",
            documentId: "doc_123",
            id: "docver_123",
            organizationId: "org_123",
            originalFilename: "policy.md",
            sourceType: "upload",
            status: "available",
            storageObjectId: "obj_123",
            versionNumber: 1,
          },
        }),
        {
          status: 201,
        }
      )
    )
    const client = createJourneyApiClient(createClientOptions())
    const response = await client.createUploadedTextDocumentVersion(
      {
        documentId: "doc_123",
      },
      {
        contentText: "Alpha beta",
        contentType: "text/markdown",
        organizationId: "org_123",
        originalFilename: "policy.md",
      }
    )

    expect(response).toMatchObject({
      storageObject: {
        id: "obj_123",
      },
      version: {
        sourceType: "upload",
        storageObjectId: "obj_123",
      },
    })
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/documents/doc_123/versions/uploads/text",
      expect.objectContaining({
        body: JSON.stringify({
          contentText: "Alpha beta",
          contentType: "text/markdown",
          organizationId: "org_123",
          originalFilename: "policy.md",
        }),
        method: "POST",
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

    const error = await client.health().then(
      () => undefined,
      (cause: unknown) => cause
    )

    expect(error).toBeInstanceOf(JourneyApiError)

    if (!(error instanceof JourneyApiError)) {
      throw error
    }

    expect(error.details.status).toBe(503)
  })
})

function createClientOptions() {
  return {
    apiKey: "journey_test_key",
    baseUrl: "https://api.example.test",
  }
}

function stubFetch(response: Response) {
  const fetchMock = vi.fn<() => Promise<Response>>(async () => response)

  vi.stubGlobal("fetch", fetchMock)

  return fetchMock
}
