import { Effect } from "effect"

import type { ConnectorProviderId } from "../connectors.js"
import { ConnectorsProviderError } from "../errors.js"
import { googleDriveProviderDefinition } from "./google-drive/index.js"
import { mockConnectorProviderDefinition } from "./mock/index.js"
import type { ConnectorProviderDefinition } from "./types.js"

export type ConnectorProviderRegistry = {
  readonly getProviderEffect: (
    providerId: ConnectorProviderId
  ) => Effect.Effect<ConnectorProviderDefinition, ConnectorsProviderError>
}

export type CreateConnectorProviderRegistryOptions = {
  readonly providers?: readonly ConnectorProviderDefinition[]
}

export function createConnectorProviderRegistry(
  options: CreateConnectorProviderRegistryOptions = {}
): ConnectorProviderRegistry {
  const providers = new Map<ConnectorProviderId, ConnectorProviderDefinition>()

  for (const provider of options.providers ?? defaultConnectorProviderDefinitions) {
    providers.set(provider.id, provider)
  }

  const getProviderEffect = Effect.fn("connectors.providers.getProvider")(function* (
    providerId: ConnectorProviderId
  ) {
    const provider = providers.get(providerId)

    if (!provider) {
      return yield* Effect.fail(
        new ConnectorsProviderError({
          code: "CONNECTOR_PROVIDER_UNSUPPORTED",
          message: `Connector provider ${providerId} is not configured.`,
          operation: "resolve",
          providerId,
        })
      )
    }

    return provider
  })

  return {
    getProviderEffect,
  }
}

export const defaultConnectorProviderDefinitions = [
  mockConnectorProviderDefinition,
  googleDriveProviderDefinition,
] as const
