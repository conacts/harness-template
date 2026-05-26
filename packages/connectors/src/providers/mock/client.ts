import { Effect } from "effect"

import type { ConnectorConnectionRecord } from "../../repository/index.js"
import { ConnectorsProviderError } from "../../errors.js"
import { createMockConnectorFixtures, type MockConnectorArtifactFixture } from "./testing.js"

export type MockConnectorClient = {
  readonly checkHealthEffect: (
    connection: ConnectorConnectionRecord
  ) => Effect.Effect<"healthy" | "unhealthy", ConnectorsProviderError>
  readonly fetchFixtureEffect: (
    providerResourceId: string
  ) => Effect.Effect<MockConnectorArtifactFixture, ConnectorsProviderError>
  readonly listFixturesEffect: (
    connection: ConnectorConnectionRecord
  ) => Effect.Effect<readonly MockConnectorArtifactFixture[], ConnectorsProviderError>
}

export type CreateMockConnectorClientOptions = {
  readonly fixtures?: readonly MockConnectorArtifactFixture[]
}

export function createMockConnectorClient(
  options: CreateMockConnectorClientOptions = {}
): MockConnectorClient {
  const fixtures = options.fixtures ?? createMockConnectorFixtures()

  return {
    checkHealthEffect: Effect.fn("connectors.providers.mock.checkHealth")(function* (
      connection: ConnectorConnectionRecord
    ) {
      if (connection.credentialRefId === "mock_health_error") {
        return yield* Effect.fail(
          createMockProviderError({
            code: "MOCK_HEALTH_ERROR",
            message: "Mock connector health check failed by fixture request.",
            operation: "health",
          })
        )
      }

      if (connection.credentialRefId === "mock_health_unhealthy") {
        return "unhealthy"
      }

      return "healthy"
    }),
    fetchFixtureEffect: Effect.fn("connectors.providers.mock.fetchFixture")(function* (
      providerResourceId: string
    ) {
      const fixture = fixtures.find(
        (candidate) => candidate.providerResourceId === providerResourceId
      )

      if (!fixture) {
        return yield* Effect.fail(
          createMockProviderError({
            code: "MOCK_RESOURCE_NOT_FOUND",
            message: `Mock connector resource ${providerResourceId} was not found.`,
            operation: "fetch_artifact",
            resourceId: providerResourceId,
          })
        )
      }

      return fixture
    }),
    listFixturesEffect: Effect.fn("connectors.providers.mock.listFixtures")(function* (
      connection: ConnectorConnectionRecord
    ) {
      if (connection.credentialRefId === "mock_sync_error") {
        return yield* Effect.fail(
          createMockProviderError({
            code: "MOCK_SYNC_ERROR",
            message: "Mock connector sync failed by fixture request.",
            operation: "sync",
          })
        )
      }

      return fixtures
    }),
  }
}

export function createMockProviderError(args: {
  readonly code: string
  readonly message: string
  readonly operation: "fetch_artifact" | "health" | "sync"
  readonly resourceId?: string | null
}): ConnectorsProviderError {
  return new ConnectorsProviderError({
    ...args,
    providerId: "mock",
    retryable: false,
  })
}
