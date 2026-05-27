import { AccessDeniedError } from "@repo/access"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import {
  createConnection,
  createConnectorAuthorization,
  createTestConnectorsService,
} from "../testing/index.js"

const organizationId = "org_connectors"
const organizationOnlyAuthorization = createConnectorAuthorization(organizationId, [
  { permissions: ["read", "write"], resource: "organization" },
])

describe("connectors service access policy", () => {
  it("denies organization-only callers before creating connector connections", async () => {
    const { repository, service } = createTestConnectorsService()

    const error = await Effect.runPromise(
      Effect.flip(
        service.createConnectionEffect({
          authorization: organizationOnlyAuthorization,
          credentialRef: {
            id: "fixture_account_123",
            type: "test_fixture",
          },
          displayName: "Security Drive",
          organizationId,
          providerId: "mock",
        })
      )
    )
    const connections = await Effect.runPromise(
      repository.listConnectorConnectionsEffect({
        limit: 100,
        organizationId,
      })
    )

    expect(error).toBeInstanceOf(AccessDeniedError)
    expect(connections).toEqual([])
  })

  it.each([
    {
      name: "list connections",
      run: async () => {
        const { service } = createTestConnectorsService()

        await createConnection(service)

        return service.listConnectionsEffect({
          authorization: organizationOnlyAuthorization,
          organizationId,
        })
      },
    },
    {
      name: "get connection",
      run: async () => {
        const { service } = createTestConnectorsService()
        const connection = await createConnection(service)

        return service.getConnectionEffect({
          authorization: organizationOnlyAuthorization,
          connectionId: connection.id,
          organizationId,
        })
      },
    },
    {
      name: "check connection health",
      run: async () => {
        const { service } = createTestConnectorsService()
        const connection = await createConnection(service, { status: "active" })

        return service.checkConnectionHealthEffect({
          authorization: organizationOnlyAuthorization,
          connectionId: connection.id,
          organizationId,
        })
      },
    },
    {
      name: "start provider sync",
      run: async () => {
        const { service } = createTestConnectorsService()
        const connection = await createConnection(service, { status: "active" })

        return service.syncConnectionEffect({
          authorization: organizationOnlyAuthorization,
          connectionId: connection.id,
          mode: "full",
          organizationId,
        })
      },
    },
    {
      name: "list external resources",
      run: async () => {
        const { service } = createTestConnectorsService()
        const { connection } = await createSyncedResource(service)

        return service.listExternalResourcesEffect({
          authorization: organizationOnlyAuthorization,
          connectionId: connection.id,
          organizationId,
        })
      },
    },
    {
      name: "fetch external artifacts",
      run: async () => {
        const { service } = createTestConnectorsService()
        const { resource } = await createSyncedResource(service)

        return service.fetchArtifactEffect({
          authorization: organizationOnlyAuthorization,
          externalResourceId: resource.id,
          organizationId,
        })
      },
    },
    {
      name: "materialize external artifacts",
      run: async () => {
        const { service } = createTestConnectorsService()
        const { resource } = await createSyncedResource(service)

        return service.materializeArtifactEffect({
          authorization: organizationOnlyAuthorization,
          documentId: "doc_123",
          externalResourceId: resource.id,
          organizationId,
        })
      },
    },
  ])("denies organization-only callers for $name", async ({ run }) => {
    const effect = (await run()) as Effect.Effect<unknown, unknown, never>
    const error = await Effect.runPromise(Effect.flip(effect))

    expect(error).toBeInstanceOf(AccessDeniedError)
  })

  it("denies organization-only callers before recording connection health", async () => {
    const { repository, service } = createTestConnectorsService()
    const connection = await createConnection(service)

    const error = await Effect.runPromise(
      Effect.flip(
        service.recordConnectionHealthCheckEffect({
          authorization: organizationOnlyAuthorization,
          connectionId: connection.id,
          healthMessage: "Provider reachable.",
          healthStatus: "healthy",
          organizationId,
        })
      )
    )
    const persistedConnection = await Effect.runPromise(
      repository.getConnectorConnectionEffect({
        connectionId: connection.id,
        organizationId,
      })
    )

    expect(error).toBeInstanceOf(AccessDeniedError)
    expect(persistedConnection).toMatchObject({
      healthMessage: null,
      healthStatus: "unknown",
      lastHealthCheckedAt: null,
      status: "pending",
    })
  })

  it("denies organization-only callers before recording fetched artifacts", async () => {
    const { repository, service } = createTestConnectorsService()
    const { resource } = await createSyncedResource(service)

    const error = await Effect.runPromise(
      Effect.flip(
        service.recordFetchedArtifactEffect({
          authorization: organizationOnlyAuthorization,
          byteSize: 128,
          checksumSha256: "sha256_evidence",
          contentType: "text/plain",
          externalResourceId: resource.id,
          kind: "source",
          organizationId,
          originalFilename: "Evidence.txt",
        })
      )
    )
    const artifacts = await Effect.runPromise(
      repository.listConnectorExternalArtifactsEffect({
        externalResourceId: resource.id,
        limit: 100,
        organizationId,
      })
    )

    expect(error).toBeInstanceOf(AccessDeniedError)
    expect(artifacts).toEqual([])
  })
})

async function createSyncedResource(
  service: ReturnType<typeof createTestConnectorsService>["service"]
) {
  const connection = await createConnection(service, { status: "active" })

  await Effect.runPromise(
    service.syncConnectionEffect({
      authorization: createConnectorAuthorization(connection.organizationId),
      connectionId: connection.id,
      mode: "full",
      organizationId: connection.organizationId,
    })
  )

  const [resource] = await Effect.runPromise(
    service.listExternalResourcesEffect({
      authorization: createConnectorAuthorization(connection.organizationId),
      connectionId: connection.id,
      organizationId: connection.organizationId,
    })
  )

  if (!resource) {
    throw new Error("Expected synced connector resource.")
  }

  return { connection, resource }
}
