import { OpenAPIHono } from "@hono/zod-openapi"
import { AccessDeniedError } from "@repo/access"
import type { ApiActorContext } from "@repo/auth"
import { ConnectorsMaterializationError, ConnectorsProviderError } from "@repo/connectors"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createConnectorsRoutes } from "./routes.js"
import type {
  ConnectorConnectionResponse,
  ConnectorExternalArtifactResponse,
  ConnectorExternalResourceResponse,
  ConnectorSyncJobResponse,
  FetchConnectorArtifactResponse,
  MaterializeConnectorArtifactResponse,
} from "./schemas.js"
import type { ConnectorsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    connector_connection: ["create", "read", "update"],
    connector_external_artifact: ["create"],
    connector_external_resource: ["create", "read"],
    connector_sync_job: ["create"],
    document_version: ["create"],
    organization: ["read", "write"],
    storage_object: ["create"],
  },
} satisfies ApiActorContext

describe("connector routes", () => {
  it("creates, lists, and gets connector connections through the service", async () => {
    const service = createConnectorsServiceStub()
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const createResponse = await app.request("/connections", {
      body: JSON.stringify({
        credentialRef: {
          id: "mock_fixture",
          type: "test_fixture",
        },
        displayName: "Security Drive",
        organizationId: "org_123",
        providerId: "mock",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const listResponse = await app.request(
      "/connections?organizationId=org_123&providerId=mock&limit=1",
      {
        headers: {
          [apiKeyHeaderName]: "valid-key",
        },
      }
    )
    const getResponse = await app.request("/connections/conn_123?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(createResponse.json()).resolves.toEqual(buildConnectionResponse())
    expect(createResponse.status).toBe(201)
    expect(service.createConnectionEffect).toHaveBeenCalledWith(validActor, {
      credentialRef: {
        id: "mock_fixture",
        type: "test_fixture",
      },
      displayName: "Security Drive",
      organizationId: "org_123",
      providerId: "mock",
    })
    await expect(listResponse.json()).resolves.toEqual({
      connections: [buildConnectionResponse()],
      total: 1,
    })
    expect(service.listConnectionsEffect).toHaveBeenCalledWith(validActor, {
      limit: 1,
      organizationId: "org_123",
      providerId: "mock",
    })
    await expect(getResponse.json()).resolves.toEqual(buildConnectionResponse())
    expect(service.getConnectionEffect).toHaveBeenCalledWith(validActor, {
      connectionId: "conn_123",
      query: {
        organizationId: "org_123",
      },
    })
  })

  it("checks health, starts sync, lists resources, and fetches artifacts through the service", async () => {
    const service = createConnectorsServiceStub()
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const healthResponse = await app.request("/connections/conn_123/health-check", {
      body: JSON.stringify({
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const syncResponse = await app.request("/connections/conn_123/sync", {
      body: JSON.stringify({
        mode: "incremental",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const listResourcesResponse = await app.request(
      "/resources?organizationId=org_123&connectionId=conn_123&limit=10",
      {
        headers: {
          [apiKeyHeaderName]: "valid-key",
        },
      }
    )
    const fetchResponse = await app.request("/resources/connres_123/artifact", {
      body: JSON.stringify({
        organizationId: "org_123",
        syncJobId: "connsync_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(healthResponse.json()).resolves.toEqual(buildConnectionResponse())
    expect(healthResponse.status).toBe(200)
    expect(service.checkConnectionHealthEffect).toHaveBeenCalledWith(validActor, {
      connectionId: "conn_123",
      values: {
        organizationId: "org_123",
      },
    })
    await expect(syncResponse.json()).resolves.toEqual(buildSyncJobResponse())
    expect(syncResponse.status).toBe(201)
    expect(service.startSyncEffect).toHaveBeenCalledWith(validActor, {
      connectionId: "conn_123",
      values: {
        mode: "incremental",
        organizationId: "org_123",
      },
    })
    await expect(listResourcesResponse.json()).resolves.toEqual({
      resources: [buildResourceResponse()],
      total: 1,
    })
    expect(service.listExternalResourcesEffect).toHaveBeenCalledWith(validActor, {
      connectionId: "conn_123",
      limit: 10,
      organizationId: "org_123",
    })
    await expect(fetchResponse.json()).resolves.toEqual(buildFetchArtifactResponse())
    expect(fetchResponse.status).toBe(201)
    expect(service.fetchArtifactEffect).toHaveBeenCalledWith(validActor, {
      externalResourceId: "connres_123",
      values: {
        organizationId: "org_123",
        syncJobId: "connsync_123",
      },
    })
  })

  it("materializes artifacts through the service", async () => {
    const service = createConnectorsServiceStub()
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/resources/connres_123/materialize", {
      body: JSON.stringify({
        documentId: "doc_123",
        organizationId: "org_123",
        syncJobId: "connsync_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildMaterializeArtifactResponse())
    expect(response.status).toBe(201)
    expect(service.materializeArtifactEffect).toHaveBeenCalledWith(validActor, {
      externalResourceId: "connres_123",
      values: {
        documentId: "doc_123",
        organizationId: "org_123",
        syncJobId: "connsync_123",
      },
    })
  })

  it("returns the materialization recovery id without exposing nested causes", async () => {
    const service = createConnectorsServiceStub({
      materializeArtifactEffect: vi.fn<ConnectorsApiService["materializeArtifactEffect"]>(() =>
        Effect.fail(
          new ConnectorsMaterializationError({
            cause: {
              providerResponse: "must remain internal",
              repositoryOperation: "markStorageObjectAvailable",
            },
            operation: "uploadStorageObject",
            storageObjectId: "obj_test_1",
          })
        )
      ),
    })
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => validActor,
    })

    const response = await app.request("/resources/connres_123/materialize", {
      body: JSON.stringify({
        documentId: "doc_123",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "CONNECTOR_MATERIALIZATION_FAILED",
      details: {
        storageObjectId: "obj_test_1",
      },
      error: "Connector materialization failed: uploadStorageObject.",
    })
    expect(response.status).toBe(500)
  })

  it("maps provider failures to JSON responses", async () => {
    const service = createConnectorsServiceStub({
      startSyncEffect: vi.fn<ConnectorsApiService["startSyncEffect"]>(() =>
        Effect.fail(
          new ConnectorsProviderError({
            code: "MOCK_SYNC_ERROR",
            message: "Mock connector sync failed by fixture request.",
            operation: "sync",
            providerId: "mock",
          })
        )
      ),
    })
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/connections/conn_123/sync", {
      body: JSON.stringify({
        mode: "full",
        organizationId: "org_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "CONNECTOR_PROVIDER_FAILED",
      error: "Mock connector sync failed by fixture request.",
    })
    expect(response.status).toBe(502)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createConnectorsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestConnectorsApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/connections?organizationId=org_123")

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.listConnectionsEffect).not.toHaveBeenCalled()
  })

  it("rejects organization-only API keys without connector action permissions", async () => {
    const service = createConnectorsServiceStub()
    const organizationOnlyActor = {
      ...validActor,
      permissions: {
        organization: ["read", "write"],
      },
    } satisfies ApiActorContext
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => organizationOnlyActor,
    })

    const response = await app.request("/connections", {
      body: JSON.stringify({
        credentialRef: {
          id: "mock_fixture",
          type: "test_fixture",
        },
        displayName: "Security Drive",
        organizationId: "org_123",
        providerId: "mock",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(service.createConnectionEffect).not.toHaveBeenCalled()
  })

  it("maps service-layer connector access denials to the existing API-key forbidden body", async () => {
    const service = createConnectorsServiceStub({
      listConnectionsEffect: vi.fn<ConnectorsApiService["listConnectionsEffect"]>(() =>
        Effect.fail(
          new AccessDeniedError({
            actionId: "connectors.connection.list",
            actorType: "api_key",
            organizationId: "org_123",
            reasonCode: "api_key_scope_denied",
            resourceType: "connector_connection",
            safeSummary: "API key is missing required permission.",
          })
        )
      ),
    })
    const app = createTestConnectorsApp({
      service,
      verifyApiKey: async () => validActor,
    })

    const response = await app.request("/connections?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(service.listConnectionsEffect).toHaveBeenCalled()
  })
})

function createTestConnectorsApp(options: Parameters<typeof createConnectorsRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createConnectorsRoutes(options))

  return app
}

function createConnectorsServiceStub(
  overrides: Partial<ConnectorsApiService> = {}
): ConnectorsApiService {
  const connection = buildConnectionResponse()
  const syncJob = buildSyncJobResponse()
  const resource = buildResourceResponse()
  const fetchedArtifact = buildFetchArtifactResponse()
  const materializedArtifact = buildMaterializeArtifactResponse()

  return {
    checkConnectionHealthEffect:
      overrides.checkConnectionHealthEffect ??
      vi.fn<ConnectorsApiService["checkConnectionHealthEffect"]>(() => Effect.succeed(connection)),
    createConnectionEffect:
      overrides.createConnectionEffect ??
      vi.fn<ConnectorsApiService["createConnectionEffect"]>(() => Effect.succeed(connection)),
    fetchArtifactEffect:
      overrides.fetchArtifactEffect ??
      vi.fn<ConnectorsApiService["fetchArtifactEffect"]>(() => Effect.succeed(fetchedArtifact)),
    getConnectionEffect:
      overrides.getConnectionEffect ??
      vi.fn<ConnectorsApiService["getConnectionEffect"]>(() => Effect.succeed(connection)),
    listConnectionsEffect:
      overrides.listConnectionsEffect ??
      vi.fn<ConnectorsApiService["listConnectionsEffect"]>(() =>
        Effect.succeed({
          connections: [connection],
          total: 1,
        })
      ),
    listExternalResourcesEffect:
      overrides.listExternalResourcesEffect ??
      vi.fn<ConnectorsApiService["listExternalResourcesEffect"]>(() =>
        Effect.succeed({
          resources: [resource],
          total: 1,
        })
      ),
    materializeArtifactEffect:
      overrides.materializeArtifactEffect ??
      vi.fn<ConnectorsApiService["materializeArtifactEffect"]>(() =>
        Effect.succeed(materializedArtifact)
      ),
    startSyncEffect:
      overrides.startSyncEffect ??
      vi.fn<ConnectorsApiService["startSyncEffect"]>(() => Effect.succeed(syncJob)),
  }
}

function buildMaterializeArtifactResponse(
  overrides: Partial<MaterializeConnectorArtifactResponse> = {}
): MaterializeConnectorArtifactResponse {
  return {
    artifact: buildArtifactResponse(),
    documentVersion: {
      byteSize: 128,
      checksumSha256: "fixture",
      contentType: "text/markdown",
      createdAt: "2026-05-26T00:00:00.000Z",
      documentId: "doc_123",
      id: "docver_123",
      organizationId: "org_123",
      originalFilename: "Security Policy.md",
      sourceType: "connector",
      status: "available",
      storageObjectId: "obj_123",
      versionNumber: 1,
    },
    storageObject: {
      byteSize: 128,
      checksumSha256: "fixture",
      contentType: "text/markdown",
      createdAt: "2026-05-26T00:00:00.000Z",
      id: "obj_123",
      objectKey: "orgs/org_123/documents/obj_123/Security-Policy.md",
      organizationId: "org_123",
      originalFilename: "Security Policy.md",
      status: "available",
      updatedAt: "2026-05-26T00:00:00.000Z",
    },
    ...overrides,
  }
}

function buildConnectionResponse(
  overrides: Partial<ConnectorConnectionResponse> = {}
): ConnectorConnectionResponse {
  return {
    createdAt: "2026-05-26T00:00:00.000Z",
    createdByUserId: null,
    credentialRef: {
      id: "mock_fixture",
      type: "test_fixture",
    },
    displayName: "Security Drive",
    externalAccountId: "mock_account",
    healthMessage: "Mock connector fixture provider is reachable.",
    healthStatus: "healthy",
    id: "conn_123",
    lastHealthCheckedAt: "2026-05-26T00:00:00.000Z",
    metadata: null,
    organizationId: "org_123",
    providerId: "mock",
    status: "active",
    updatedAt: "2026-05-26T00:00:00.000Z",
    ...overrides,
  }
}

function buildSyncJobResponse(
  overrides: Partial<ConnectorSyncJobResponse> = {}
): ConnectorSyncJobResponse {
  return {
    artifactCount: 0,
    canceledAt: null,
    completedAt: "2026-05-26T00:00:00.000Z",
    connectionId: "conn_123",
    createdAt: "2026-05-26T00:00:00.000Z",
    cursorKey: "mock_fixture_cursor",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "connsync_123",
    metadata: {
      fixtureVersion: "mock-fixture-v1",
    },
    mode: "incremental",
    organizationId: "org_123",
    providerId: "mock",
    resourceCount: 2,
    startedAt: "2026-05-26T00:00:00.000Z",
    status: "completed",
    updatedAt: "2026-05-26T00:00:00.000Z",
    ...overrides,
  }
}

function buildResourceResponse(
  overrides: Partial<ConnectorExternalResourceResponse> = {}
): ConnectorExternalResourceResponse {
  return {
    byteSize: 128,
    checksumSha256: "sha256:fixture",
    connectionId: "conn_123",
    createdAt: "2026-05-26T00:00:00.000Z",
    displayName: "Security Policy.md",
    id: "connres_123",
    lastSeenAt: "2026-05-26T00:00:00.000Z",
    metadata: {
      fixtureVersion: "mock-fixture-v1",
    },
    mimeType: "text/markdown",
    organizationId: "org_123",
    parentProviderResourceId: null,
    providerId: "mock",
    providerModifiedAt: "2026-01-15T12:00:00.000Z",
    providerResourceId: "mock_file_security_policy",
    providerVersion: "rev_001",
    resourceType: "file",
    status: "active",
    updatedAt: "2026-05-26T00:00:00.000Z",
    webUrl: "https://mock.connectors.local/resources/mock_file_security_policy",
    ...overrides,
  }
}

function buildArtifactResponse(
  overrides: Partial<ConnectorExternalArtifactResponse> = {}
): ConnectorExternalArtifactResponse {
  return {
    byteSize: 128,
    checksumSha256: "sha256:fixture",
    connectionId: "conn_123",
    contentType: "text/markdown",
    createdAt: "2026-05-26T00:00:00.000Z",
    errorCode: null,
    errorMessage: null,
    externalResourceId: "connres_123",
    fetchedAt: "2026-05-26T00:00:00.000Z",
    id: "connart_123",
    kind: "source",
    metadata: {
      fixtureVersion: "mock-fixture-v1",
    },
    organizationId: "org_123",
    originalFilename: "Security Policy.md",
    providerId: "mock",
    providerVersion: "rev_001",
    status: "available",
    syncJobId: "connsync_123",
    updatedAt: "2026-05-26T00:00:00.000Z",
    ...overrides,
  }
}

function buildFetchArtifactResponse(
  overrides: Partial<FetchConnectorArtifactResponse> = {}
): FetchConnectorArtifactResponse {
  return {
    artifact: buildArtifactResponse(),
    contentBase64: null,
    contentText: "# Security Policy\n\nAll customer data is encrypted.",
    ...overrides,
  }
}
