import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { connectorAuditActions } from "../audit/index.js"
import { ConnectorsInputError } from "../errors.js"
import {
  createConnection,
  createConnectorAuthorization,
  createTestConnectorsService,
} from "../testing/index.js"

describe("connectors service connections", () => {
  it("creates connections with credential references and required audit", async () => {
    const { auditService, service } = createTestConnectorsService()
    const connection = await Effect.runPromise(
      service.createConnectionEffect({
        authorization: createConnectorAuthorization("org_connectors"),
        context: {
          requestId: "request_connection_create",
        },
        credentialRef: {
          id: "fixture_account_123",
          type: "test_fixture",
        },
        displayName: "Security Drive",
        externalAccountId: "drive_account_123",
        organizationId: "org_connectors",
        providerId: "mock",
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.connectionCreated,
        organizationId: "org_connectors",
        resource: {
          id: connection.id,
          type: "connector_connection",
        },
      })
    )

    expect(connection).toMatchObject({
      credentialRefId: "fixture_account_123",
      credentialRefType: "test_fixture",
      displayName: "Security Drive",
      externalAccountId: "drive_account_123",
      organizationId: "org_connectors",
      providerId: "mock",
      status: "pending",
    })
    expect(Object.keys(connection)).not.toContain("accessToken")
    expect(auditEvents).toHaveLength(1)
    expect(auditEvents[0]).toMatchObject({
      action: connectorAuditActions.connectionCreated,
      requestId: "request_connection_create",
      resourceId: connection.id,
      resourceType: "connector_connection",
    })
  })

  it("records health checks as connector lifecycle audit", async () => {
    const { auditService, service } = createTestConnectorsService()
    const connection = await createConnection(service)
    const updated = await Effect.runPromise(
      service.recordConnectionHealthCheckEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        healthMessage: "Provider reachable.",
        healthStatus: "healthy",
        organizationId: connection.organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.connectionHealthChecked,
        organizationId: connection.organizationId,
        resource: {
          id: connection.id,
          type: "connector_connection",
        },
      })
    )

    expect(updated).toMatchObject({
      healthMessage: "Provider reachable.",
      healthStatus: "healthy",
      status: "active",
    })
    expect(auditEvents).toHaveLength(1)
  })

  it("rejects nested credential-like connection metadata", async () => {
    const { service } = createTestConnectorsService()
    const error = await Effect.runPromise(
      Effect.flip(
        service.createConnectionEffect({
          authorization: createConnectorAuthorization("org_connectors"),
          credentialRef: {
            id: "fixture_account_123",
            type: "test_fixture",
          },
          displayName: "Security Drive",
          metadata: {
            oauth: {
              accessToken: "should_not_be_stored",
            },
          },
          organizationId: "org_connectors",
          providerId: "mock",
        })
      )
    )

    expect(error).toBeInstanceOf(ConnectorsInputError)
    expect(error).toMatchObject({
      field: "metadata.oauth.accessToken",
    })
  })

  it("rejects credential-like connection metadata inside arrays", async () => {
    const { service } = createTestConnectorsService()
    const error = await Effect.runPromise(
      Effect.flip(
        service.createConnectionEffect({
          authorization: createConnectorAuthorization("org_connectors"),
          credentialRef: {
            id: "fixture_account_123",
            type: "test_fixture",
          },
          displayName: "Security Drive",
          metadata: {
            oauth: [
              {
                accessToken: "should_not_be_stored",
              },
            ],
          },
          organizationId: "org_connectors",
          providerId: "mock",
        })
      )
    )

    expect(error).toBeInstanceOf(ConnectorsInputError)
    expect(error).toMatchObject({
      field: "metadata.oauth.0.accessToken",
    })
  })

  it("runs provider health checks and records the result", async () => {
    const { service } = createTestConnectorsService()
    const connection = await createConnection(service)
    const updated = await Effect.runPromise(
      service.checkConnectionHealthEffect({
        authorization: createConnectorAuthorization(connection.organizationId),
        connectionId: connection.id,
        organizationId: connection.organizationId,
      })
    )

    expect(updated).toMatchObject({
      healthMessage: "Mock connector fixture provider is reachable.",
      healthStatus: "healthy",
      status: "active",
    })
  })
})
