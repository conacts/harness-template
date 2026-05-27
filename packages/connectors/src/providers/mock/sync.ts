import { Effect } from "effect"

import type { ConnectorJsonObject } from "../../connectors.js"
import type { ConnectorsProviderError } from "../../errors.js"
import type { ConnectorProviderSyncInput, ConnectorProviderSyncResult } from "../types.js"
import type { MockConnectorClient } from "./client.js"
import { mapMockFixtureToExternalResource } from "./mapper.js"
import {
  mockConnectorDefaultCursorKey,
  mockConnectorFixtureVersion,
  mockConnectorPageSize,
} from "./testing.js"

export function syncMockConnectorEffect(
  client: MockConnectorClient,
  input: ConnectorProviderSyncInput
): Effect.Effect<ConnectorProviderSyncResult, ConnectorsProviderError> {
  return Effect.gen(function* () {
    const fixtures = yield* client.listFixturesEffect(input.connection)
    const startPosition =
      input.mode === "full" ? 0 : readCursorPosition(input.cursor?.cursorValueJson)
    const endPosition =
      input.mode === "full"
        ? fixtures.length
        : Math.min(startPosition + mockConnectorPageSize, fixtures.length)
    const page = fixtures.slice(startPosition, endPosition)
    const complete = endPosition >= fixtures.length

    return {
      artifactCount: 0,
      cursor: {
        key: input.cursorKey ?? mockConnectorDefaultCursorKey,
        value: {
          complete,
          fixtureVersion: mockConnectorFixtureVersion,
          position: endPosition,
          total: fixtures.length,
        },
      },
      metadata: {
        complete,
        fixtureVersion: mockConnectorFixtureVersion,
        pageSize: input.mode === "full" ? fixtures.length : mockConnectorPageSize,
      },
      resources: page.map(mapMockFixtureToExternalResource),
    }
  })
}

function readCursorPosition(value: ConnectorJsonObject | null | undefined): number {
  if (!value) {
    return 0
  }

  const position = value.position

  return typeof position === "number" && Number.isSafeInteger(position) && position > 0
    ? position
    : 0
}
