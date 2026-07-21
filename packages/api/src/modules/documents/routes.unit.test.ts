import { OpenAPIHono } from "@hono/zod-openapi"
import { AccessDeniedError } from "@repo/access"
import type { ApiActorContext } from "@repo/auth"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { DocumentVersionContentMismatchError } from "./errors.js"
import { createDocumentRoutes } from "./routes.js"
import type {
  DocumentChunkListResponse,
  DocumentChunkResponse,
  DocumentResponse,
  DocumentStorageObjectResponse,
  DocumentVersionResponse,
  ParseTextDocumentVersionResponse,
  ReserveTextDocumentUploadResponse,
  UploadedTextDocumentVersionResponse,
} from "./schemas.js"
import type { DocumentsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    document_version: ["parse"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const parseOnlyActor = {
  ...validActor,
  permissions: {
    document_version: ["parse"],
  },
} satisfies ApiActorContext

const workspaceOnlyActor = {
  ...validActor,
  permissions: {
    workspace: ["create"],
  },
} satisfies ApiActorContext

describe("document routes", () => {
  it("creates documents through the service", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        organizationId: "org_123",
        title: "Security Policy",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildDocumentResponse())
    expect(response.status).toBe(201)
    expect(service.createDocumentEffect).toHaveBeenCalledWith(validActor, {
      organizationId: "org_123",
      title: "Security Policy",
    })
  })

  it("does not let a workspace-only API key create documents", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => workspaceOnlyActor,
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        organizationId: "org_123",
        title: "Security Policy",
      }),
      headers: {
        [apiKeyHeaderName]: "workspace-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(service.createDocumentEffect).not.toHaveBeenCalled()
  })

  it("creates text versions and parses document versions through the service", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const createVersionResponse = await app.request("/doc_123/versions/text", {
      body: JSON.stringify({
        contentText: "Alpha beta",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const parseResponse = await app.request("/versions/docver_123/parse/text", {
      body: JSON.stringify({
        contentText: "Alpha beta",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(createVersionResponse.json()).resolves.toEqual(buildDocumentVersionResponse())
    expect(createVersionResponse.status).toBe(201)
    expect(service.createTextVersionEffect).toHaveBeenCalledWith(validActor, {
      documentId: "doc_123",
      values: {
        contentText: "Alpha beta",
        organizationId: "org_123",
      },
    })
    await expect(parseResponse.json()).resolves.toEqual(buildParseResponse())
    expect(parseResponse.status).toBe(200)
    expect(service.parseTextVersionEffect).toHaveBeenCalledWith(validActor, {
      documentVersionId: "docver_123",
      values: {
        contentText: "Alpha beta",
        organizationId: "org_123",
      },
    })
  })

  it("rejects blank pasted text before calling the service", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/doc_123/versions/text", {
      body: JSON.stringify({
        contentText: "   ",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "Expected a non-empty string.",
          path: ["contentText"],
        },
      ],
      error: "Validation failed",
    })
    expect(response.status).toBe(400)
    expect(service.createTextVersionEffect).not.toHaveBeenCalled()
  })

  it("handles uploaded text versions through the service", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const reserveResponse = await app.request("/doc_123/versions/uploads/text/reserve", {
      body: JSON.stringify({
        byteSize: 10,
        contentType: "text/markdown",
        organizationId: "org_123",
        originalFilename: "policy.md",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const createResponse = await app.request("/doc_123/versions/uploads/text", {
      body: JSON.stringify({
        contentText: "Alpha beta",
        contentType: "text/markdown",
        organizationId: "org_123",
        originalFilename: "policy.md",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const finalizeResponse = await app.request("/doc_123/versions/uploads/text/finalize", {
      body: JSON.stringify({
        organizationId: "org_123",
        storageObjectId: "obj_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const parseResponse = await app.request("/versions/docver_123/parse/uploaded-text", {
      body: JSON.stringify({
        maxChunkCharacters: 100,
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const parseStorageResponse = await app.request(
      "/versions/docver_123/parse/storage-backed-text",
      {
        body: JSON.stringify({
          maxChunkCharacters: 100,
          organizationId: "org_123",
        }),
        headers: {
          [apiKeyHeaderName]: "valid-key",
          "content-type": "application/json",
        },
        method: "POST",
      }
    )

    await expect(reserveResponse.json()).resolves.toEqual(buildReserveUploadResponse())
    expect(reserveResponse.status).toBe(201)
    expect(service.reserveTextUploadEffect).toHaveBeenCalledWith(validActor, {
      documentId: "doc_123",
      values: {
        byteSize: 10,
        contentType: "text/markdown",
        organizationId: "org_123",
        originalFilename: "policy.md",
      },
    })

    await expect(createResponse.json()).resolves.toEqual(buildUploadedTextVersionResponse())
    expect(createResponse.status).toBe(201)
    expect(service.createUploadedTextVersionEffect).toHaveBeenCalledWith(validActor, {
      documentId: "doc_123",
      values: {
        contentText: "Alpha beta",
        contentType: "text/markdown",
        organizationId: "org_123",
        originalFilename: "policy.md",
      },
    })

    await expect(finalizeResponse.json()).resolves.toEqual(buildUploadedTextVersionResponse())
    expect(finalizeResponse.status).toBe(201)
    expect(service.finalizeUploadedTextVersionEffect).toHaveBeenCalledWith(validActor, {
      documentId: "doc_123",
      values: {
        organizationId: "org_123",
        storageObjectId: "obj_123",
      },
    })

    await expect(parseResponse.json()).resolves.toEqual(buildParseResponse())
    expect(parseResponse.status).toBe(200)
    expect(service.parseUploadedTextVersionEffect).toHaveBeenCalledWith(validActor, {
      documentVersionId: "docver_123",
      values: {
        maxChunkCharacters: 100,
        organizationId: "org_123",
      },
    })

    await expect(parseStorageResponse.json()).resolves.toEqual(buildParseResponse())
    expect(parseStorageResponse.status).toBe(200)
    expect(service.parseStorageBackedTextVersionEffect).toHaveBeenCalledWith(validActor, {
      documentVersionId: "docver_123",
      values: {
        maxChunkCharacters: 100,
        organizationId: "org_123",
      },
    })
  })

  it("lists chunks through the service", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request(
      "/versions/docver_123/chunks?organizationId=org_123&limit=1",
      {
        headers: {
          [apiKeyHeaderName]: "valid-key",
        },
      }
    )

    await expect(response.json()).resolves.toEqual(buildChunkListResponse())
    expect(response.status).toBe(200)
    expect(service.listChunksEffect).toHaveBeenCalledWith(validActor, {
      documentVersionId: "docver_123",
      query: {
        limit: 1,
        organizationId: "org_123",
      },
    })
  })

  it("maps document service errors to JSON responses", async () => {
    const service = createDocumentsServiceStub({
      parseTextVersionEffect: vi.fn<DocumentsApiService["parseTextVersionEffect"]>(() =>
        Effect.fail(
          new DocumentVersionContentMismatchError({
            documentVersionId: "docver_123",
          })
        )
      ),
    })
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/versions/docver_123/parse/text", {
      body: JSON.stringify({
        contentText: "Different text",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "DOCUMENT_VERSION_CONTENT_MISMATCH",
      error: "Submitted text does not match the document version checksum.",
    })
    expect(response.status).toBe(400)
  })

  it("maps document action access denials to JSON responses", async () => {
    const service = createDocumentsServiceStub({
      parseTextVersionEffect: vi.fn<DocumentsApiService["parseTextVersionEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "documents.version.parse",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "api_key_scope_denied",
            safeSummary: "API key is missing required permission document_version:parse.",
          })
        )
      ),
    })
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/versions/docver_123/parse/text", {
      body: JSON.stringify({
        contentText: "Alpha beta",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "DOCUMENT_ACCESS_DENIED",
      error: "API key is missing required permission document_version:parse.",
    })
    expect(response.status).toBe(403)
  })

  it("allows storage-backed text parsing with document version parse permission", async () => {
    const service = createDocumentsServiceStub()
    const app = createTestDocumentApp({
      service,
      verifyApiKey: async () => parseOnlyActor,
    })
    const response = await app.request("/versions/docver_123/parse/storage-backed-text", {
      body: JSON.stringify({
        maxChunkCharacters: 100,
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildParseResponse())
    expect(response.status).toBe(200)
    expect(service.parseStorageBackedTextVersionEffect).toHaveBeenCalledWith(parseOnlyActor, {
      documentVersionId: "docver_123",
      values: {
        maxChunkCharacters: 100,
        organizationId: "org_123",
      },
    })
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createDocumentsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestDocumentApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        organizationId: "org_123",
        title: "Security Policy",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.createDocumentEffect).not.toHaveBeenCalled()
  })
})

function createTestDocumentApp(options: Parameters<typeof createDocumentRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createDocumentRoutes(options))

  return app
}

function createDocumentsServiceStub(
  overrides: Partial<DocumentsApiService> = {}
): DocumentsApiService {
  return {
    createDocumentEffect:
      overrides.createDocumentEffect ??
      vi.fn<DocumentsApiService["createDocumentEffect"]>(() =>
        Effect.succeed(buildDocumentResponse())
      ),
    createTextVersionEffect:
      overrides.createTextVersionEffect ??
      vi.fn<DocumentsApiService["createTextVersionEffect"]>(() =>
        Effect.succeed(buildDocumentVersionResponse())
      ),
    createUploadedTextVersionEffect:
      overrides.createUploadedTextVersionEffect ??
      vi.fn<DocumentsApiService["createUploadedTextVersionEffect"]>(() =>
        Effect.succeed(buildUploadedTextVersionResponse())
      ),
    finalizeUploadedTextVersionEffect:
      overrides.finalizeUploadedTextVersionEffect ??
      vi.fn<DocumentsApiService["finalizeUploadedTextVersionEffect"]>(() =>
        Effect.succeed(buildUploadedTextVersionResponse())
      ),
    listChunksEffect:
      overrides.listChunksEffect ??
      vi.fn<DocumentsApiService["listChunksEffect"]>(() =>
        Effect.succeed(buildChunkListResponse())
      ),
    parseUploadedTextVersionEffect:
      overrides.parseUploadedTextVersionEffect ??
      vi.fn<DocumentsApiService["parseUploadedTextVersionEffect"]>(() =>
        Effect.succeed(buildParseResponse())
      ),
    parseStorageBackedTextVersionEffect:
      overrides.parseStorageBackedTextVersionEffect ??
      vi.fn<DocumentsApiService["parseStorageBackedTextVersionEffect"]>(() =>
        Effect.succeed(buildParseResponse())
      ),
    parseTextVersionEffect:
      overrides.parseTextVersionEffect ??
      vi.fn<DocumentsApiService["parseTextVersionEffect"]>(() =>
        Effect.succeed(buildParseResponse())
      ),
    reserveTextUploadEffect:
      overrides.reserveTextUploadEffect ??
      vi.fn<DocumentsApiService["reserveTextUploadEffect"]>(() =>
        Effect.succeed(buildReserveUploadResponse())
      ),
  }
}

function buildDocumentResponse(): DocumentResponse {
  return {
    createdAt: "2026-05-21T00:00:00.000Z",
    createdByUserId: null,
    description: null,
    id: "doc_123",
    organizationId: "org_123",
    sourceType: "pasted_text",
    status: "active",
    title: "Security Policy",
    updatedAt: "2026-05-21T00:00:00.000Z",
  }
}

function buildDocumentVersionResponse(): DocumentVersionResponse {
  return {
    byteSize: 10,
    checksumSha256: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    contentType: "text/plain",
    createdAt: "2026-05-21T00:00:00.000Z",
    documentId: "doc_123",
    id: "docver_123",
    organizationId: "org_123",
    originalFilename: null,
    sourceType: "pasted_text",
    status: "available",
    storageObjectId: null,
    versionNumber: 1,
  }
}

function buildUploadedDocumentVersionResponse(): DocumentVersionResponse {
  return {
    ...buildDocumentVersionResponse(),
    sourceType: "upload",
    storageObjectId: "obj_123",
  }
}

function buildStorageObjectResponse(
  status: DocumentStorageObjectResponse["status"] = "available"
): DocumentStorageObjectResponse {
  return {
    byteSize: 10,
    checksumSha256: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    contentType: "text/plain",
    createdAt: "2026-05-21T00:00:00.000Z",
    id: "obj_123",
    objectKey: "organizations/org_123/documents/obj_123/policy.txt",
    organizationId: "org_123",
    originalFilename: "policy.txt",
    status,
    updatedAt: "2026-05-21T00:00:00.000Z",
  }
}

function buildReserveUploadResponse(): ReserveTextDocumentUploadResponse {
  return {
    storageObject: buildStorageObjectResponse("pending"),
  }
}

function buildUploadedTextVersionResponse(): UploadedTextDocumentVersionResponse {
  return {
    storageObject: buildStorageObjectResponse(),
    version: buildUploadedDocumentVersionResponse(),
  }
}

function buildParseResponse(): ParseTextDocumentVersionResponse {
  return {
    chunks: [buildChunkResponse()],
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
        endOffset: 10,
        id: "docspan_123",
        organizationId: "org_123",
        pageNumber: null,
        spanKind: "text_offset",
        startOffset: 0,
      },
    ],
  }
}

function buildChunkListResponse(): DocumentChunkListResponse {
  return {
    chunks: [buildChunkResponse()],
    total: 1,
  }
}

function buildChunkResponse(): DocumentChunkResponse {
  return {
    chunkIndex: 0,
    contentHash: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    contentText: "Alpha beta",
    createdAt: "2026-05-21T00:00:00.000Z",
    documentId: "doc_123",
    documentParseRunId: "docparse_123",
    documentVersionId: "docver_123",
    id: "docchunk_123",
    organizationId: "org_123",
    tokenCount: 2,
  }
}
