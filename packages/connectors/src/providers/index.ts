export { createConnectorProviderRegistry, defaultConnectorProviderDefinitions } from "./registry.js"
export {
  createMockConnectorClient,
  createMockConnectorFixtures,
  createMockConnectorProviderDefinition,
  createMockProviderError,
  mapMockFixtureToExternalResource,
  mockConnectorDefaultCursorKey,
  mockConnectorFixtureVersion,
  mockConnectorPageSize,
  mockConnectorProviderDefinition,
  mockConnectorResourceFixtures,
  syncMockConnectorEffect,
} from "./mock/index.js"
export type {
  ConnectorProviderDefinition,
  ConnectorProviderFetchedArtifact,
  ConnectorProviderFetchArtifactInput,
  ConnectorProviderHealthCheckInput,
  ConnectorProviderHealthCheckResult,
  ConnectorProviderOperation,
  ConnectorProviderSyncInput,
  ConnectorProviderSyncResult,
} from "./types.js"
export type {
  ConnectorProviderRegistry,
  CreateConnectorProviderRegistryOptions,
} from "./registry.js"
export type {
  CreateMockConnectorClientOptions,
  CreateMockConnectorProviderDefinitionOptions,
  MockConnectorArtifactFixture,
  MockConnectorClient,
  MockConnectorResourceFixture,
} from "./mock/index.js"
