import { OpenAPIHono } from "@hono/zod-openapi"
import { AccessDeniedError } from "@repo/access"
import type { ApiActorContext } from "@repo/auth"
import { ExportNotFoundError, ExportSourceResourceNotFoundError } from "@repo/exports"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createExportRoutes } from "./routes.js"
import type { CreateExportRequest, ExportArtifactResponse, ExportListResponse } from "./schemas.js"
import type { ExportsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    export_artifact: ["create", "read", "update"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const organizationWriteActor = {
  ...validActor,
  permissions: {
    organization: ["write"],
  },
} satisfies ApiActorContext

describe("export routes", () => {
  it("creates storage-backed markdown exports through the service", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const request = {
      format: "markdown",
      input: {
        body: "The export body.",
        title: "Evidence Packet",
      },
      metadataJson: {
        source: "journey",
      },
      organizationId: "org_123",
      sourceResource: {
        id: "eclaim_123",
        type: "evidence_claim",
      },
      title: "Evidence Packet",
      workspaceId: "workspace_123",
    } satisfies CreateExportRequest
    const response = await app.request("/", {
      body: JSON.stringify(request),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(exportArtifactResponse)
    expect(response.status).toBe(201)
    expect(service.createExportEffect).toHaveBeenCalledWith(validActor, request)
  })

  it("creates storage-backed JSON exports through the service", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const request = {
      format: "json",
      input: {
        claims: [
          {
            id: "eclaim_123",
            supportStatus: "supported",
          },
        ],
      },
      organizationId: "org_123",
      sourceResource: {
        id: "eclaim_123",
        type: "evidence_claim",
      },
      title: "Evidence Packet",
    } satisfies CreateExportRequest
    const response = await app.request("/", {
      body: JSON.stringify(request),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(exportArtifactResponse)
    expect(response.status).toBe(201)
    expect(service.createExportEffect).toHaveBeenCalledWith(validActor, request)
  })

  it("rejects JSON export creation without an input payload", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        format: "json",
        organizationId: "org_123",
        sourceResource: {
          id: "eclaim_123",
          type: "evidence_claim",
        },
        title: "Evidence Packet",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toMatchObject({
      code: "VALIDATION_FAILED",
    })
    expect(response.status).toBe(400)
    expect(service.createExportEffect).not.toHaveBeenCalled()
  })

  it("lists and reads export artifacts through the service", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const listResponse = await app.request(
      "/?organizationId=org_123&workspaceId=workspace_123&limit=1",
      {
        headers: {
          [apiKeyHeaderName]: "valid-key",
        },
      }
    )
    const getResponse = await app.request("/export_123?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(listResponse.json()).resolves.toEqual(exportListResponse)
    expect(listResponse.status).toBe(200)
    expect(service.listExportsEffect).toHaveBeenCalledWith(validActor, {
      limit: 1,
      organizationId: "org_123",
      workspaceId: "workspace_123",
    })
    await expect(getResponse.json()).resolves.toEqual(exportArtifactResponse)
    expect(getResponse.status).toBe(200)
    expect(service.getExportEffect).toHaveBeenCalledWith(validActor, {
      exportArtifactId: "export_123",
      query: {
        organizationId: "org_123",
      },
    })
  })

  it("completes and fails export artifacts through the service", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const completeResponse = await app.request("/export_123/complete", {
      body: JSON.stringify({
        byteSize: 40,
        checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
        organizationId: "org_123",
        storageObjectId: "obj_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const failResponse = await app.request("/export_123/fail", {
      body: JSON.stringify({
        errorCode: "EXPORT_RENDER_FAILED",
        errorMessage: "Export rendering failed.",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(completeResponse.json()).resolves.toEqual(exportArtifactResponse)
    expect(completeResponse.status).toBe(200)
    expect(service.completeExportEffect).toHaveBeenCalledWith(validActor, {
      exportArtifactId: "export_123",
      values: {
        byteSize: 40,
        checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
        organizationId: "org_123",
        storageObjectId: "obj_123",
      },
    })
    await expect(failResponse.json()).resolves.toEqual(exportArtifactResponse)
    expect(failResponse.status).toBe(200)
    expect(service.failExportEffect).toHaveBeenCalledWith(validActor, {
      exportArtifactId: "export_123",
      values: {
        errorCode: "EXPORT_RENDER_FAILED",
        errorMessage: "Export rendering failed.",
        organizationId: "org_123",
      },
    })
  })

  it("rejects lifecycle writes without export update permissions", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => ({
        ...validActor,
        permissions: {
          export_artifact: ["create"],
          organization: ["read", "write"],
        },
      }),
    })
    const completeResponse = await app.request("/export_123/complete", {
      body: JSON.stringify({
        byteSize: 40,
        checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
        organizationId: "org_123",
        storageObjectId: "obj_123",
      }),
      headers: {
        [apiKeyHeaderName]: "create-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const failResponse = await app.request("/export_123/fail", {
      body: JSON.stringify({
        errorCode: "EXPORT_RENDER_FAILED",
        errorMessage: "Export rendering failed.",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "create-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(completeResponse.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(completeResponse.status).toBe(403)
    await expect(failResponse.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(failResponse.status).toBe(403)
    expect(service.completeExportEffect).not.toHaveBeenCalled()
    expect(service.failExportEffect).not.toHaveBeenCalled()
  })

  it("rejects writes without write permissions", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => ({
        ...validActor,
        permissions: {
          organization: ["read"],
        },
      }),
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        format: "markdown",
        input: {
          body: "The export body.",
        },
        organizationId: "org_123",
        sourceResource: {
          id: "eclaim_123",
          type: "evidence_claim",
        },
        title: "Evidence Packet",
      }),
      headers: {
        [apiKeyHeaderName]: "read-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(service.createExportEffect).not.toHaveBeenCalled()
  })

  it("maps exports service errors to JSON responses", async () => {
    const service = createExportsServiceStub({
      getExportEffect: vi.fn<ExportsApiService["getExportEffect"]>(() =>
        Effect.fail(new ExportNotFoundError({ exportArtifactId: "export_missing" }))
      ),
    })
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/export_missing?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "EXPORT_NOT_FOUND",
      error: "Export artifact export_missing was not found.",
    })
    expect(response.status).toBe(404)
  })

  it("maps hidden source ownership failures to the stable API response", async () => {
    const service = createExportsServiceStub({
      createExportEffect: vi.fn<ExportsApiService["createExportEffect"]>(() =>
        Effect.fail(new ExportSourceResourceNotFoundError({ resourceType: "evidence_claim" }))
      ),
    })
    const app = createTestExportsApp({ service, verifyApiKey: async () => organizationWriteActor })
    const response = await app.request("/", {
      body: JSON.stringify({
        format: "json",
        input: { ok: true },
        organizationId: "org_123",
        sourceResource: { id: "eclaim_foreign", type: "evidence_claim" },
        title: "Foreign Evidence Packet",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "EXPORT_SOURCE_RESOURCE_NOT_FOUND",
      error: "Export source resource evidence_claim was not found.",
    })
    expect(response.status).toBe(404)
  })

  it("maps access denials to JSON responses", async () => {
    const service = createExportsServiceStub({
      createExportEffect: vi.fn<ExportsApiService["createExportEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "exports.create",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "api_key_scope_denied",
            safeSummary: "API key is missing required permission export_artifact:create.",
          })
        )
      ),
    })
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => organizationWriteActor,
    })
    const request = {
      format: "json",
      input: {
        ok: true,
      },
      organizationId: "org_123",
      sourceResource: {
        id: "eclaim_123",
        type: "evidence_claim",
      },
      title: "Evidence Packet",
    } satisfies CreateExportRequest
    const response = await app.request("/", {
      body: JSON.stringify(request),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(service.createExportEffect).toHaveBeenCalledWith(organizationWriteActor, request)
    await expect(response.json()).resolves.toEqual({
      code: "EXPORT_ACCESS_DENIED",
      error: "API key is missing required permission export_artifact:create.",
    })
    expect(response.status).toBe(403)
  })

  it("lets organization-write API keys reach create service authorization", async () => {
    const service = createExportsServiceStub()
    const app = createTestExportsApp({
      service,
      verifyApiKey: async () => organizationWriteActor,
    })
    const request = {
      format: "json",
      input: {
        ok: true,
      },
      organizationId: "org_123",
      sourceResource: {
        id: "eclaim_123",
        type: "evidence_claim",
      },
      title: "Evidence Packet",
    } satisfies CreateExportRequest
    const response = await app.request("/", {
      body: JSON.stringify(request),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(exportArtifactResponse)
    expect(response.status).toBe(201)
    expect(service.createExportEffect).toHaveBeenCalledWith(organizationWriteActor, request)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createExportsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestExportsApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/?organizationId=org_123")

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.listExportsEffect).not.toHaveBeenCalled()
  })
})

function createTestExportsApp(options: Parameters<typeof createExportRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createExportRoutes(options))

  return app
}

function createExportsServiceStub(overrides: Partial<ExportsApiService> = {}): ExportsApiService {
  return {
    completeExportEffect:
      overrides.completeExportEffect ??
      vi.fn<ExportsApiService["completeExportEffect"]>(() =>
        Effect.succeed(exportArtifactResponse)
      ),
    createExportEffect:
      overrides.createExportEffect ??
      vi.fn<ExportsApiService["createExportEffect"]>(() => Effect.succeed(exportArtifactResponse)),
    failExportEffect:
      overrides.failExportEffect ??
      vi.fn<ExportsApiService["failExportEffect"]>(() => Effect.succeed(exportArtifactResponse)),
    getExportEffect:
      overrides.getExportEffect ??
      vi.fn<ExportsApiService["getExportEffect"]>(() => Effect.succeed(exportArtifactResponse)),
    listExportsEffect:
      overrides.listExportsEffect ??
      vi.fn<ExportsApiService["listExportsEffect"]>(() => Effect.succeed(exportListResponse)),
  }
}

const exportArtifactResponse = {
  byteSize: 40,
  checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
  completedAt: "2026-05-23T00:00:00.000Z",
  createdAt: "2026-05-23T00:00:00.000Z",
  createdByUserId: null,
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  fileName: "evidence-packet.md",
  format: "markdown",
  id: "export_123",
  metadataJson: {
    source: "journey",
  },
  mimeType: "text/markdown",
  organizationId: "org_123",
  sourceResource: {
    id: "eclaim_123",
    type: "evidence_claim",
  },
  status: "completed",
  storageObjectId: "obj_123",
  title: "Evidence Packet",
  updatedAt: "2026-05-23T00:00:00.000Z",
  workspaceId: "workspace_123",
} satisfies ExportArtifactResponse

const exportListResponse = {
  exports: [exportArtifactResponse],
  total: 1,
} satisfies ExportListResponse
