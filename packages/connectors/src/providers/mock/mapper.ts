import type { SyncConnectorExternalResourceInput } from "../../service/index.js"
import { mockConnectorFixtureVersion, type MockConnectorArtifactFixture } from "./testing.js"

export function mapMockFixtureToExternalResource(
  fixture: MockConnectorArtifactFixture
): SyncConnectorExternalResourceInput {
  return {
    byteSize: fixture.byteSize,
    checksumSha256: fixture.checksumSha256,
    displayName: fixture.displayName,
    metadata: {
      fixtureId: fixture.fixtureId,
      fixtureVersion: mockConnectorFixtureVersion,
    },
    mimeType: fixture.mimeType,
    providerModifiedAt: fixture.providerModifiedAt,
    providerResourceId: fixture.providerResourceId,
    providerVersion: fixture.providerVersion,
    resourceType: fixture.resourceType,
    status: "active",
    webUrl: fixture.webUrl,
  }
}
