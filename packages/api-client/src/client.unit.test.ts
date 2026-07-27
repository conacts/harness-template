import { parseOptionalJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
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

        expect(readFetchInputUrl(input)).toBe(
          "https://api.example.test/workspaces?organizationId=org_123"
        )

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
    expect(new Headers(requestInit?.headers).get("x-api-key")).toBe("test-key")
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
          body: parseOptionalJsonRequestBody(init?.body),
          method: init?.method,
          target: readFetchInputUrl(input),
        })

        return Response.json(
          {
            byteSize: 18,
            checksumSha256: "sha256:abc",
            contentType: "text/plain",
            createdAt: "2026-05-19T00:00:00.000Z",
            documentId: "doc_123",
            id: "docver_123",
            organizationId: "org_123",
            originalFilename: "policy.txt",
            sourceType: "pasted_text",
            status: "available",
            storageObjectId: null,
            versionNumber: 1,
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

  it("runs evidence helpers across path params, query params, request bodies, and API errors", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const client = createApiOperationsClient({
      baseUrl: "https://api.example.test",
      fetch: async (input, init) => {
        requests.push({
          body: parseOptionalJsonRequestBody(init?.body),
          method: init?.method,
          target: readFetchInputUrl(input),
        })

        if (readFetchInputUrl(input).endsWith("/support-status")) {
          return Response.json(
            {
              code: "EVIDENCE_CLAIM_NOT_FOUND",
              error: "Evidence claim not found.",
            },
            {
              status: 404,
            }
          )
        }

        return Response.json(
          {
            citations: [],
            total: 0,
          },
          {
            status: 200,
          }
        )
      },
    })

    const listResult = await client.evidence.listCitations({
      evidenceClaimId: "eclaim_123",
      limit: 50,
      organizationId: "org_123",
    })
    const updateResult = await client.evidence.updateSupportStatus({
      confidenceScore: null,
      evidenceClaimId: "eclaim_123",
      organizationId: "org_123",
      supportStatus: "unsupported",
    })

    expect(listResult).toMatchObject({
      ok: true,
      target:
        "https://api.example.test/evidence/claims/eclaim_123/citations?limit=50&organizationId=org_123",
    })
    expect(updateResult).toMatchObject({
      error: {
        body: {
          code: "EVIDENCE_CLAIM_NOT_FOUND",
        },
        status: 404,
        type: "ApiClientRuntimeResponseStatusError",
      },
      ok: false,
      target: "https://api.example.test/evidence/claims/eclaim_123/support-status",
    })
    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/evidence/claims/eclaim_123/citations?limit=50&organizationId=org_123",
      },
      {
        body: {
          confidenceScore: null,
          organizationId: "org_123",
          supportStatus: "unsupported",
        },
        method: "PATCH",
        target: "https://api.example.test/evidence/claims/eclaim_123/support-status",
      },
    ])
  })

  it("runs agent, chat, connector, and export helpers without callers rebuilding paths", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const client = createApiOperationsClient({
      baseUrl: "https://api.example.test",
      fetch: async (input, init) => {
        requests.push({
          body: parseOptionalJsonRequestBody(init?.body),
          method: init?.method,
          target: readFetchInputUrl(input),
        })

        return Response.json({})
      },
    })

    await client.agents.recordToolInvocation({
      agentRunId: "agent_run_123",
      approvalRequired: false,
      input: {
        documentId: "doc_123",
      },
      status: "completed",
      toolCallId: "call_123",
      toolId: "documents.parse",
    })
    await client.chats.completeStream({
      chatId: "chat_123",
      responseMessageId: "chatmsg_123",
      streamId: "chatstream_123",
    })
    await client.connectors.getConnection({
      connectionId: "conn_123",
      organizationId: "org_123",
    })
    await client.exports.complete({
      byteSize: 4096,
      checksumSha256: "sha256:abc",
      exportId: "export_123",
      organizationId: "org_123",
      storageObjectId: "obj_123",
    })

    expect(requests).toEqual([
      {
        body: {
          approvalRequired: false,
          input: {
            documentId: "doc_123",
          },
          status: "completed",
          toolCallId: "call_123",
          toolId: "documents.parse",
        },
        method: "POST",
        target: "https://api.example.test/agents/runs/agent_run_123/tool-invocations",
      },
      {
        body: {
          responseMessageId: "chatmsg_123",
        },
        method: "POST",
        target: "https://api.example.test/chats/chat_123/streams/chatstream_123/complete",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/connectors/connections/conn_123?organizationId=org_123",
      },
      {
        body: {
          byteSize: 4096,
          checksumSha256: "sha256:abc",
          organizationId: "org_123",
          storageObjectId: "obj_123",
        },
        method: "POST",
        target: "https://api.example.test/exports/export_123/complete",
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
