import { Effect } from "effect"

import type { ConnectorProviderDefinition } from "../types.js"
import { createMockConnectorClient, type CreateMockConnectorClientOptions } from "./client.js"
import { syncMockConnectorEffect } from "./sync.js"
import { mockConnectorDefaultCursorKey, mockConnectorFixtureVersion } from "./testing.js"

export type CreateMockConnectorProviderDefinitionOptions = CreateMockConnectorClientOptions

export function createMockConnectorProviderDefinition(
  options: CreateMockConnectorProviderDefinitionOptions = {}
): ConnectorProviderDefinition {
  const client = createMockConnectorClient(options)

  return {
    checkHealthEffect: Effect.fn("connectors.providers.mock.health")(function* (input) {
      const healthStatus = yield* client.checkHealthEffect(input.connection)

      return {
        healthMessage:
          healthStatus === "healthy"
            ? "Mock connector fixture provider is reachable."
            : "Mock connector fixture provider is unhealthy by fixture request.",
        healthStatus,
      }
    }),
    defaultCursorKey: mockConnectorDefaultCursorKey,
    displayName: "Mock fixture provider",
    fetchArtifactEffect: Effect.fn("connectors.providers.mock.fetchArtifact")(function* (input) {
      const fixture = yield* client.fetchFixtureEffect(input.externalResource.providerResourceId)

      return {
        byteSize: fixture.byteSize,
        checksumSha256: fixture.checksumSha256,
        contentText: fixture.contentText,
        contentType: fixture.contentType,
        kind: input.kind,
        metadata: {
          fixtureId: fixture.fixtureId,
          fixtureVersion: mockConnectorFixtureVersion,
        },
        originalFilename: fixture.displayName,
        providerVersion: fixture.providerVersion,
        status: "available",
      }
    }),
    id: "mock",
    syncEffect: (input) => syncMockConnectorEffect(client, input),
  }
}

export const mockConnectorProviderDefinition = createMockConnectorProviderDefinition()
