import { parseOptionalJsonRequestBody, readFetchInputUrl } from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

import {
  runConnectorArtifactFetch,
  runConnectorArtifactMaterialize,
  runConnectorConnectionCreate,
  runConnectorConnectionGet,
  runConnectorConnectionHealthCheck,
  runConnectorConnectionList,
  runConnectorExternalResourceList,
  runConnectorSyncStart,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const connectionResponse = {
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
}

const syncJobResponse = {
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
}

const resourceResponse = {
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
}

const artifactResponse = {
  artifact: {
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
  },
  contentBase64: null,
  contentText: "# Security Policy\n\nAll customer data is encrypted.",
}

const materializeResponse = {
  artifact: artifactResponse.artifact,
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
}

describe("connector CLI command handlers", () => {
  it("creates, lists, and gets connector connections through the running API", async () => {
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

      if (init?.method === "POST") {
        return Response.json(connectionResponse, {
          status: 201,
        })
      }

      return Response.json(
        readFetchInputUrl(input).includes("?") && !readFetchInputUrl(input).includes("/conn_123?")
          ? {
              connections: [connectionResponse],
              total: 1,
            }
          : connectionResponse
      )
    }

    await expect(
      runConnectorConnectionCreate({
        apiKey: "test-key",
        credentialRef: {
          id: "mock_fixture",
          type: "test_fixture",
        },
        displayName: "Security Drive",
        env,
        fetch,
        organizationId: "org_123",
        providerId: "mock",
      })
    ).resolves.toMatchObject({
      command: "connectors connections create",
      ok: true,
      status: 201,
    })
    await expect(
      runConnectorConnectionList({
        apiKey: "test-key",
        env,
        fetch,
        limit: 10,
        organizationId: "org_123",
        providerId: "mock",
      })
    ).resolves.toMatchObject({
      command: "connectors connections list",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runConnectorConnectionGet({
        apiKey: "test-key",
        connectionId: "conn_123",
        env,
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "connectors connections get",
      data: {
        id: "conn_123",
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          credentialRef: {
            id: "mock_fixture",
            type: "test_fixture",
          },
          displayName: "Security Drive",
          organizationId: "org_123",
          providerId: "mock",
        },
        method: "POST",
        target: "https://api.example.test/connectors/connections",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/connectors/connections?organizationId=org_123&limit=10&providerId=mock",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/connectors/connections/conn_123?organizationId=org_123",
      },
    ])
  })

  it("checks health, starts sync, lists resources, and fetches artifacts through the running API", async () => {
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

      if (readFetchInputUrl(input).endsWith("/health-check")) {
        return Response.json(connectionResponse)
      }
      if (readFetchInputUrl(input).endsWith("/sync")) {
        return Response.json(syncJobResponse, {
          status: 201,
        })
      }
      if (readFetchInputUrl(input).endsWith("/artifact")) {
        return Response.json(artifactResponse, {
          status: 201,
        })
      }
      if (readFetchInputUrl(input).endsWith("/materialize")) {
        return Response.json(materializeResponse, {
          status: 201,
        })
      }

      return Response.json({
        resources: [resourceResponse],
        total: 1,
      })
    }

    await expect(
      runConnectorConnectionHealthCheck({
        apiKey: "test-key",
        connectionId: "conn_123",
        env,
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "connectors connections health-check",
      ok: true,
    })
    await expect(
      runConnectorSyncStart({
        apiKey: "test-key",
        connectionId: "conn_123",
        env,
        fetch,
        mode: "incremental",
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "connectors sync start",
      data: {
        id: "connsync_123",
      },
      ok: true,
      status: 201,
    })
    await expect(
      runConnectorExternalResourceList({
        apiKey: "test-key",
        connectionId: "conn_123",
        env,
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "connectors resources list",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runConnectorArtifactFetch({
        apiKey: "test-key",
        env,
        externalResourceId: "connres_123",
        fetch,
        organizationId: "org_123",
        syncJobId: "connsync_123",
      })
    ).resolves.toMatchObject({
      command: "connectors artifacts fetch",
      data: {
        artifact: {
          id: "connart_123",
        },
      },
      ok: true,
      status: 201,
    })
    await expect(
      runConnectorArtifactMaterialize({
        apiKey: "test-key",
        documentId: "doc_123",
        env,
        externalResourceId: "connres_123",
        fetch,
        organizationId: "org_123",
        syncJobId: "connsync_123",
      })
    ).resolves.toMatchObject({
      command: "connectors artifacts materialize",
      data: {
        documentVersion: {
          sourceType: "connector",
        },
      },
      ok: true,
      status: 201,
    })

    expect(requests).toEqual([
      {
        body: {
          organizationId: "org_123",
        },
        method: "POST",
        target: "https://api.example.test/connectors/connections/conn_123/health-check",
      },
      {
        body: {
          mode: "incremental",
          organizationId: "org_123",
        },
        method: "POST",
        target: "https://api.example.test/connectors/connections/conn_123/sync",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/connectors/resources?organizationId=org_123&connectionId=conn_123",
      },
      {
        body: {
          organizationId: "org_123",
          syncJobId: "connsync_123",
        },
        method: "POST",
        target: "https://api.example.test/connectors/resources/connres_123/artifact",
      },
      {
        body: {
          documentId: "doc_123",
          organizationId: "org_123",
          syncJobId: "connsync_123",
        },
        method: "POST",
        target: "https://api.example.test/connectors/resources/connres_123/materialize",
      },
    ])
  })

  it("preserves connector provider error responses", async () => {
    const result = await runConnectorSyncStart({
      apiKey: "test-key",
      connectionId: "conn_123",
      env,
      fetch: async () =>
        Response.json(
          {
            code: "CONNECTOR_PROVIDER_FAILED",
            error: "Mock connector sync failed by fixture request.",
          },
          {
            status: 502,
          }
        ),
      mode: "full",
      organizationId: "org_123",
    })

    expect(result).toMatchObject({
      error: {
        body: {
          code: "CONNECTOR_PROVIDER_FAILED",
        },
        code: "CONNECTOR_PROVIDER_FAILED",
        message: "Mock connector sync failed by fixture request.",
      },
      ok: false,
      status: 502,
      target: "https://api.example.test/connectors/connections/conn_123/sync",
    })
  })
})
