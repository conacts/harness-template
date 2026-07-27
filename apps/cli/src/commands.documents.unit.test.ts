import { parseOptionalJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

import {
  runDocumentChunkList,
  runDocumentCreate,
  runTextDocumentUploadReserve,
  runTextDocumentVersionCreate,
  runTextDocumentVersionParse,
  runUploadedTextDocumentVersionCreate,
  runUploadedTextDocumentVersionFinalize,
  runUploadedTextDocumentVersionParse,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const documentResponse = {
  createdAt: "2026-05-21T00:00:00.000Z",
  createdByUserId: "user_123",
  description: "Security policy source text.",
  id: "doc_123",
  organizationId: "org_123",
  sourceType: "pasted_text",
  status: "active",
  title: "Security Policy",
  updatedAt: "2026-05-21T00:00:00.000Z",
}

const documentVersionResponse = {
  byteSize: 18,
  checksumSha256: "checksum_123",
  contentType: "text/plain",
  createdAt: "2026-05-21T00:00:00.000Z",
  documentId: "doc_123",
  id: "docver_123",
  organizationId: "org_123",
  originalFilename: "policy.txt",
  sourceType: "pasted_text",
  status: "available",
  storageObjectId: null,
  versionNumber: 1,
}

const storageObjectResponse = {
  byteSize: 18,
  checksumSha256: "checksum_123",
  contentType: "text/plain",
  createdAt: "2026-05-21T00:00:00.000Z",
  id: "obj_123",
  objectKey: "orgs/org_123/documents/obj_123/policy.txt",
  organizationId: "org_123",
  originalFilename: "policy.txt",
  status: "available",
  updatedAt: "2026-05-21T00:00:00.000Z",
}

const parseResponse = {
  chunks: [
    {
      chunkIndex: 0,
      contentHash: "chunk_hash_123",
      contentText: "Plain text source.",
      createdAt: "2026-05-21T00:00:00.000Z",
      documentId: "doc_123",
      documentParseRunId: "docparse_123",
      documentVersionId: "docver_123",
      id: "docchunk_123",
      organizationId: "org_123",
      tokenCount: 3,
    },
  ],
  parseRun: {
    chunkCount: 1,
    completedAt: "2026-05-21T00:00:00.000Z",
    createdAt: "2026-05-21T00:00:00.000Z",
    documentId: "doc_123",
    documentVersionId: "docver_123",
    errorMessage: null,
    failedAt: null,
    id: "docparse_123",
    organizationId: "org_123",
    parserType: "plain_text",
    startedAt: "2026-05-21T00:00:00.000Z",
    status: "completed",
    updatedAt: "2026-05-21T00:00:00.000Z",
  },
  sourceSpans: [
    {
      createdAt: "2026-05-21T00:00:00.000Z",
      documentChunkId: "docchunk_123",
      documentId: "doc_123",
      documentVersionId: "docver_123",
      endOffset: 18,
      id: "docspan_123",
      organizationId: "org_123",
      pageNumber: null,
      spanKind: "text_offset",
      startOffset: 0,
    },
  ],
}

describe("document CLI command handlers", () => {
  it("creates documents and text versions through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers)

      expect(headers.get("x-api-key")).toBe("test-key")
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      return Response.json(
        readFetchInputUrl(input).endsWith("/versions/text")
          ? documentVersionResponse
          : documentResponse,
        {
          status: 201,
        }
      )
    }

    await expect(
      runDocumentCreate({
        apiKey: "test-key",
        description: "Security policy source text.",
        env,
        fetch,
        organizationId: "org_123",
        title: "Security Policy",
      })
    ).resolves.toMatchObject({
      command: "documents create",
      ok: true,
      status: 201,
    })

    await expect(
      runTextDocumentVersionCreate({
        apiKey: "test-key",
        contentText: "Plain text source.",
        documentId: "doc_123",
        env,
        fetch,
        organizationId: "org_123",
        originalFilename: "policy.txt",
      })
    ).resolves.toMatchObject({
      command: "documents create-text-version",
      ok: true,
      status: 201,
    })

    expect(requests).toEqual([
      {
        body: {
          description: "Security policy source text.",
          organizationId: "org_123",
          title: "Security Policy",
        },
        method: "POST",
        target: "https://api.example.test/documents",
      },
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

  it("exposes the upload-backed document version lifecycle through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (readFetchInputUrl(input).endsWith("/reserve")) {
        return Response.json(
          {
            storageObject: storageObjectResponse,
          },
          {
            status: 201,
          }
        )
      }

      return Response.json(
        {
          storageObject: storageObjectResponse,
          version: {
            ...documentVersionResponse,
            sourceType: "upload",
            storageObjectId: "obj_123",
          },
        },
        {
          status: 201,
        }
      )
    }

    await expect(
      runTextDocumentUploadReserve({
        apiKey: "test-key",
        byteSize: 18,
        checksumSha256: "checksum_123",
        contentType: "text/plain",
        documentId: "doc_123",
        env,
        fetch,
        organizationId: "org_123",
        originalFilename: "policy.txt",
      })
    ).resolves.toMatchObject({
      command: "documents reserve-text-upload",
      ok: true,
    })
    await expect(
      runUploadedTextDocumentVersionCreate({
        apiKey: "test-key",
        contentText: "Plain text source.",
        contentType: "text/plain",
        documentId: "doc_123",
        env,
        fetch,
        organizationId: "org_123",
        originalFilename: "policy.txt",
      })
    ).resolves.toMatchObject({
      command: "documents create-uploaded-text-version",
      ok: true,
    })
    await expect(
      runUploadedTextDocumentVersionFinalize({
        apiKey: "test-key",
        documentId: "doc_123",
        env,
        fetch,
        organizationId: "org_123",
        storageObjectId: "obj_123",
      })
    ).resolves.toMatchObject({
      command: "documents finalize-uploaded-text-version",
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          byteSize: 18,
          checksumSha256: "checksum_123",
          contentType: "text/plain",
          organizationId: "org_123",
          originalFilename: "policy.txt",
        },
        method: "POST",
        target: "https://api.example.test/documents/doc_123/versions/uploads/text/reserve",
      },
      {
        body: {
          contentText: "Plain text source.",
          contentType: "text/plain",
          organizationId: "org_123",
          originalFilename: "policy.txt",
        },
        method: "POST",
        target: "https://api.example.test/documents/doc_123/versions/uploads/text",
      },
      {
        body: {
          organizationId: "org_123",
          storageObjectId: "obj_123",
        },
        method: "POST",
        target: "https://api.example.test/documents/doc_123/versions/uploads/text/finalize",
      },
    ])
  })

  it("parses document versions and lists chunks through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      return Response.json(
        init?.method === "POST"
          ? parseResponse
          : {
              chunks: parseResponse.chunks,
              total: 1,
            }
      )
    }

    await expect(
      runTextDocumentVersionParse({
        apiKey: "test-key",
        contentText: "Plain text source.",
        documentVersionId: "docver_123",
        env,
        fetch,
        maxChunkCharacters: 2000,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "documents parse-text-version",
      data: {
        parseRun: {
          id: "docparse_123",
        },
      },
      ok: true,
    })
    await expect(
      runUploadedTextDocumentVersionParse({
        apiKey: "test-key",
        documentVersionId: "docver_123",
        env,
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "documents parse-uploaded-text-version",
      ok: true,
    })
    await expect(
      runDocumentChunkList({
        apiKey: "test-key",
        documentVersionId: "docver_123",
        env,
        fetch,
        limit: 100,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "documents list-chunks",
      data: {
        total: 1,
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          contentText: "Plain text source.",
          maxChunkCharacters: 2000,
          organizationId: "org_123",
        },
        method: "POST",
        target: "https://api.example.test/documents/versions/docver_123/parse/text",
      },
      {
        body: {
          organizationId: "org_123",
        },
        method: "POST",
        target: "https://api.example.test/documents/versions/docver_123/parse/uploaded-text",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/documents/versions/docver_123/chunks?organizationId=org_123&limit=100",
      },
    ])
  })

  it("preserves document lifecycle conflict responses", async () => {
    const result = await runTextDocumentVersionParse({
      apiKey: "test-key",
      contentText: "Changed source text.",
      documentVersionId: "docver_123",
      env,
      fetch: async () =>
        Response.json(
          {
            code: "DOCUMENT_VERSION_CONTENT_MISMATCH",
            error: "Document version content does not match.",
          },
          {
            status: 400,
          }
        ),
      organizationId: "org_123",
    })

    expect(result).toMatchObject({
      error: {
        body: {
          code: "DOCUMENT_VERSION_CONTENT_MISMATCH",
        },
        code: "DOCUMENT_VERSION_CONTENT_MISMATCH",
        message: "Document version content does not match.",
      },
      ok: false,
      status: 400,
      target: "https://api.example.test/documents/versions/docver_123/parse/text",
    })
  })
})
