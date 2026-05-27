import type {
  ConnectorConnectionRecord,
  ConnectorExternalArtifactRecord,
  ConnectorExternalResourceRecord,
  ConnectorSyncCursorRecord,
  ConnectorSyncJobRecord,
} from "../../repository.js"
import { connectorsTestDate } from "../types.js"

export function buildConnectorConnectionRecord(
  overrides: Partial<ConnectorConnectionRecord> = {}
): ConnectorConnectionRecord {
  return {
    createdAt: connectorsTestDate,
    createdByUserId: null,
    credentialRefId: "cred_fixture_drive",
    credentialRefType: "test_fixture",
    displayName: "Fixture Drive",
    externalAccountId: "drive_fixture_account",
    healthMessage: null,
    healthStatus: "unknown",
    id: "conn_fixture",
    lastHealthCheckedAt: null,
    metadataJson: null,
    organizationId: "org_fixture",
    providerId: "mock",
    status: "pending",
    updatedAt: connectorsTestDate,
    ...overrides,
  }
}

export function buildConnectorSyncJobRecord(
  overrides: Partial<ConnectorSyncJobRecord> = {}
): ConnectorSyncJobRecord {
  return {
    artifactCount: 0,
    canceledAt: null,
    completedAt: null,
    connectionId: "conn_fixture",
    createdAt: connectorsTestDate,
    cursorKey: "default",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "connsync_fixture",
    metadataJson: null,
    mode: "incremental",
    organizationId: "org_fixture",
    providerId: "mock",
    resourceCount: 0,
    startedAt: connectorsTestDate,
    status: "running",
    updatedAt: connectorsTestDate,
    ...overrides,
  }
}

export function buildConnectorSyncCursorRecord(
  overrides: Partial<ConnectorSyncCursorRecord> = {}
): ConnectorSyncCursorRecord {
  return {
    connectionId: "conn_fixture",
    createdAt: connectorsTestDate,
    cursorKey: "default",
    cursorValueJson: { pageToken: "fixture_page" },
    id: "conncursor_fixture",
    organizationId: "org_fixture",
    providerId: "mock",
    updatedAt: connectorsTestDate,
    ...overrides,
  }
}

export function buildConnectorExternalResourceRecord(
  overrides: Partial<ConnectorExternalResourceRecord> = {}
): ConnectorExternalResourceRecord {
  return {
    byteSize: 128,
    checksumSha256: "sha256_fixture",
    connectionId: "conn_fixture",
    createdAt: connectorsTestDate,
    displayName: "Security Policy.pdf",
    id: "connres_fixture",
    lastSeenAt: connectorsTestDate,
    metadataJson: null,
    mimeType: "application/pdf",
    organizationId: "org_fixture",
    parentProviderResourceId: null,
    providerId: "mock",
    providerModifiedAt: connectorsTestDate,
    providerResourceId: "drive_file_fixture",
    providerVersion: "1",
    resourceType: "file",
    status: "active",
    updatedAt: connectorsTestDate,
    webUrl: "https://example.test/security-policy.pdf",
    ...overrides,
  }
}

export function buildConnectorExternalArtifactRecord(
  overrides: Partial<ConnectorExternalArtifactRecord> = {}
): ConnectorExternalArtifactRecord {
  return {
    byteSize: 128,
    checksumSha256: "sha256_fixture",
    connectionId: "conn_fixture",
    contentType: "application/pdf",
    createdAt: connectorsTestDate,
    errorCode: null,
    errorMessage: null,
    externalResourceId: "connres_fixture",
    fetchedAt: connectorsTestDate,
    id: "connart_fixture",
    kind: "source",
    metadataJson: null,
    organizationId: "org_fixture",
    originalFilename: "Security Policy.pdf",
    providerId: "mock",
    providerVersion: "1",
    status: "available",
    syncJobId: "connsync_fixture",
    updatedAt: connectorsTestDate,
    ...overrides,
  }
}
