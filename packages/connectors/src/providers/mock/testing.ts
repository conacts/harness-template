import { createHash } from "node:crypto"

export const mockConnectorDefaultCursorKey = "mock_fixture_cursor"
export const mockConnectorFixtureVersion = "mock-fixture-v1"
export const mockConnectorPageSize = 2

export type MockConnectorResourceFixture = {
  readonly contentText: string
  readonly displayName: string
  readonly fixtureId: string
  readonly mimeType: string
  readonly providerModifiedAt: Date
  readonly providerResourceId: string
  readonly providerVersion: string
  readonly resourceType: string
  readonly webUrl: string
}

export type MockConnectorArtifactFixture = MockConnectorResourceFixture & {
  readonly byteSize: number
  readonly checksumSha256: string
  readonly contentType: string
}

export function createMockConnectorFixtures(): readonly MockConnectorArtifactFixture[] {
  return mockConnectorResourceFixtures.map((fixture) => ({
    ...fixture,
    byteSize: Buffer.byteLength(fixture.contentText, "utf8"),
    checksumSha256: createFixtureChecksum(fixture.contentText),
    contentType: fixture.mimeType,
  }))
}

export const mockConnectorResourceFixtures = [
  {
    contentText: [
      "# Security Policy",
      "",
      "All customer data is encrypted at rest and in transit.",
      "Access reviews are completed every quarter.",
    ].join("\n"),
    displayName: "Security Policy.md",
    fixtureId: "mock_fixture_security_policy",
    mimeType: "text/markdown",
    providerModifiedAt: new Date("2026-01-15T12:00:00.000Z"),
    providerResourceId: "mock_file_security_policy",
    providerVersion: "rev_001",
    resourceType: "file",
    webUrl: "https://mock.connectors.local/resources/mock_file_security_policy",
  },
  {
    contentText: [
      "control_id,evidence,status",
      "CC6.1,Quarterly access review,complete",
      "CC7.2,Incident response tabletop,complete",
    ].join("\n"),
    displayName: "SOC 2 Evidence Log.csv",
    fixtureId: "mock_fixture_soc2_evidence",
    mimeType: "text/csv",
    providerModifiedAt: new Date("2026-02-02T09:30:00.000Z"),
    providerResourceId: "mock_file_soc2_evidence",
    providerVersion: "rev_002",
    resourceType: "file",
    webUrl: "https://mock.connectors.local/resources/mock_file_soc2_evidence",
  },
  {
    contentText: [
      "Question: Do you encrypt production databases?",
      "Answer: Yes. Production databases use managed encryption at rest.",
    ].join("\n"),
    displayName: "Questionnaire Answers.txt",
    fixtureId: "mock_fixture_questionnaire_answers",
    mimeType: "text/plain",
    providerModifiedAt: new Date("2026-03-12T16:45:00.000Z"),
    providerResourceId: "mock_file_questionnaire_answers",
    providerVersion: "rev_003",
    resourceType: "file",
    webUrl: "https://mock.connectors.local/resources/mock_file_questionnaire_answers",
  },
] as const satisfies readonly MockConnectorResourceFixture[]

function createFixtureChecksum(contentText: string): string {
  return `sha256:${createHash("sha256").update(contentText).digest("hex")}`
}
