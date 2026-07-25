import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { connectorAuditActions } from "../audit/index.js"
import { ConnectorsAuditRecordError } from "../errors.js"
import {
  connectorsTestDate,
  createConnectorAuthorization,
  createMemoryConnectorsRepository,
} from "../testing/index.js"
import { createConnectorsService, type RunConnectorLifecycleTransactionEffect } from "./index.js"

describe("connectors service persistence", () => {
  it("uses a custom transaction runner aligned with the root repository view", async () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
      now: () => connectorsTestDate,
    })
    const repository = createMemoryConnectorsRepository()
    let runnerCallCount = 0
    const runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect = (run) =>
      Effect.sync(() => {
        runnerCallCount += 1
      }).pipe(
        Effect.flatMap(() =>
          run({
            auditService,
            repository,
          })
        )
      )
    const service = createConnectorsService({
      createConnectionId: () => "conn_custom_transaction_1",
      getRepository: () => repository,
      now: () => connectorsTestDate,
      persistenceMode: "custom-transaction",
      runLifecycleTransactionEffect,
    })
    const organizationId = "org_custom_transaction"
    const authorization = createConnectorAuthorization(organizationId)
    const connection = await Effect.runPromise(
      service.createConnectionEffect({
        authorization,
        credentialRef: {
          id: "fixture_custom_transaction",
          type: "test_fixture",
        },
        displayName: "Custom transaction connector",
        organizationId,
        providerId: "mock",
      })
    )
    const fetched = await Effect.runPromise(
      service.getConnectionEffect({
        authorization,
        connectionId: connection.id,
        organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: connectorAuditActions.connectionCreated,
        organizationId,
        resource: {
          id: connection.id,
          type: "connector_connection",
        },
      })
    )

    expect(runnerCallCount).toBe(1)
    expect(fetched.id).toBe("conn_custom_transaction_1")
    expect(auditEvents).toHaveLength(1)
  })

  it("retains an earlier Connector write when direct-mode audit recording fails", async () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
      now: () => connectorsTestDate,
    })
    const repository = createMemoryConnectorsRepository()
    const organizationId = "org_direct_audit_failure"
    const connectionId = "conn_direct_audit_failure_1"
    const service = createConnectorsService({
      audit: auditService,
      createConnectionId: () => connectionId,
      getRepository: () => repository,
      now: () => connectorsTestDate,
      persistenceMode: "direct",
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.createConnectionEffect({
          authorization: createConnectorAuthorization(organizationId),
          context: {
            requestId: " ",
          },
          credentialRef: {
            id: "fixture_direct_audit_failure",
            type: "test_fixture",
          },
          displayName: "Direct audit failure connector",
          organizationId,
          providerId: "mock",
        })
      )
    )
    const persisted = await Effect.runPromise(
      repository.getConnectorConnectionEffect({
        connectionId,
        organizationId,
      })
    )

    expect(error).toBeInstanceOf(ConnectorsAuditRecordError)
    expect(persisted?.id).toBe(connectionId)
  })

  it("rejects invalid untyped persistence combinations at construction", () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
    })
    const repository = createMemoryConnectorsRepository()
    const runLifecycleTransactionEffect: RunConnectorLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })

    expect(() =>
      // @ts-expect-error Database persistence rejects repository overrides.
      createConnectorsService({
        getRepository: () => repository,
      })
    ).toThrow(/Select direct or custom-transaction persistence explicitly/)
    expect(() =>
      // @ts-expect-error Database persistence rejects audit overrides.
      createConnectorsService({
        audit: auditService,
      })
    ).toThrow(/Select direct or custom-transaction persistence explicitly/)
    expect(() =>
      createConnectorsService({
        persistenceMode: "direct",
        // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
        runLifecycleTransactionEffect,
      })
    ).toThrow(/Select custom-transaction persistence explicitly/)
    expect(() =>
      createConnectorsService({
        // @ts-expect-error Direct persistence requires a repository resolver function.
        getRepository: "not-a-function",
        persistenceMode: "direct",
      })
    ).toThrow(/getRepository must be a repository resolver function/)
    expect(() =>
      // @ts-expect-error Custom-transaction persistence requires a lifecycle runner.
      createConnectorsService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
      })
    ).toThrow(/requires runLifecycleTransactionEffect/)
    expect(() =>
      // @ts-expect-error Custom-transaction persistence requires a root repository resolver.
      createConnectorsService({
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
    ).toThrow(/requires getRepository for root reads outside lifecycle transactions/)
    expect(() =>
      createConnectorsService({
        audit: auditService,
        getRepository: () => repository,
        // @ts-expect-error Custom-transaction persistence rejects audit overrides.
        persistenceMode: "custom-transaction",
        // @ts-expect-error Custom-transaction persistence rejects audit overrides.
        runLifecycleTransactionEffect,
      })
    ).toThrow(/runner must provide its transaction-scoped audit service/)
    expect(() =>
      createConnectorsService({
        // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
        persistenceMode: "unsupported",
      })
    ).toThrow(/Unsupported Connectors persistence mode/)
  })
})
