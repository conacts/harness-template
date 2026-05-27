import { describe, expect, it } from "vitest"

import { createApiOperationsClient } from "./client.js"

describe("createApiOperationsClient", () => {
  it("lists workspaces with generated operation inputs and API key auth", async () => {
    let requestInit: RequestInit | undefined
    const client = createApiOperationsClient({
      apiKey: "test-key",
      baseUrl: "https://api.example.test",
      fetch: async (input, init) => {
        requestInit = init

        expect(input.toString()).toBe("https://api.example.test/workspaces?organizationId=org_123")

        return Response.json({
          total: 1,
          workspaces: [
            {
              createdAt: "2026-05-19T00:00:00.000Z",
              description: null,
              id: "workspace_123",
              name: "Control Plane",
              organizationId: "org_123",
              slug: "control-plane",
              updatedAt: "2026-05-19T00:00:00.000Z",
            },
          ],
        })
      },
    })

    const result = await client.workspaces.list({
      organizationId: "org_123",
    })

    expect(result).toMatchObject({
      data: {
        total: 1,
      },
      ok: true,
      status: 200,
      target: "https://api.example.test/workspaces?organizationId=org_123",
    })
    expect(requestInit?.method).toBe("GET")
    expect((requestInit?.headers as Headers).get("x-api-key")).toBe("test-key")
  })

  it("creates document text versions without callers rebuilding paths or bodies", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const client = createApiOperationsClient({
      baseUrl: "https://api.example.test",
      fetch: async (input, init) => {
        requests.push({
          body: init?.body ? JSON.parse(init.body.toString()) : undefined,
          method: init?.method,
          target: input.toString(),
        })

        return Response.json(
          {
            checksumSha256: "sha256:abc",
            contentType: "text/plain",
            createdAt: "2026-05-19T00:00:00.000Z",
            documentId: "doc_123",
            id: "docver_123",
            metadata: {},
            originalFilename: "policy.txt",
            sourceType: "pasted_text",
            status: "created",
            updatedAt: "2026-05-19T00:00:00.000Z",
          },
          {
            status: 201,
          }
        )
      },
    })

    const result = await client.documents.createTextVersion({
      contentText: "Plain text source.",
      documentId: "doc_123",
      organizationId: "org_123",
      originalFilename: "policy.txt",
    })

    expect(result).toMatchObject({
      ok: true,
      status: 201,
      target: "https://api.example.test/documents/doc_123/versions/text",
    })
    expect(requests).toEqual([
      {
        body: {
          contentText: "Plain text source.",
          organizationId: "org_123",
          originalFilename: "policy.txt",
        },
        method: "POST",
        target: "https://api.example.test/documents/doc_123/versions/text",
      },
    ])
  })

  it("returns non-2xx API bodies as a stable result error", async () => {
    const client = createApiOperationsClient({
      baseUrl: "https://api.example.test",
      fetch: async () =>
        Response.json(
          {
            code: "WORKSPACE_NOT_FOUND",
            error: "Workspace not found.",
          },
          {
            status: 404,
          }
        ),
    })

    const result = await client.workspaces.get({
      workspaceId: "missing_workspace",
    })

    expect(result).toMatchObject({
      error: {
        body: {
          code: "WORKSPACE_NOT_FOUND",
          error: "Workspace not found.",
        },
        message: "Request failed.",
        status: 404,
        target: "https://api.example.test/workspaces/missing_workspace",
        type: "ApiClientRuntimeResponseStatusError",
      },
      ok: false,
      status: 404,
      target: "https://api.example.test/workspaces/missing_workspace",
    })
  })

  it("returns malformed JSON success bodies as a stable result error", async () => {
    const client = createApiOperationsClient({
      baseUrl: "https://api.example.test",
      fetch: async () =>
        new Response("{", {
          headers: {
            "content-type": "application/json",
          },
          status: 200,
        }),
    })

    const result = await client.workspaces.list()

    expect(result).toMatchObject({
      error: {
        body: "{",
        message: "Invalid JSON response.",
        status: 200,
        target: "https://api.example.test/workspaces",
        type: "ApiClientRuntimeInvalidJsonResponseError",
      },
      ok: false,
      status: 200,
      target: "https://api.example.test/workspaces",
    })
  })
})
