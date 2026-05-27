import { describe, expect, it } from "vitest"

import {
  connectorConnectionHealthStatusValues,
  connectorConnectionStatusValues,
  connectorCredentialRefTypeValues,
  connectorExternalArtifactKindValues,
  connectorExternalArtifactStatusValues,
  connectorExternalResourceStatusValues,
  connectorProviderIdValues,
  connectorSyncJobStatusValues,
  connectorSyncModeValues,
} from "@repo/db/schema"

import {
  connectorConnectionHealthStatusValues as packageConnectionHealthStatusValues,
  connectorConnectionStatusValues as packageConnectionStatusValues,
  connectorCredentialRefTypeValues as packageCredentialRefTypeValues,
  connectorExternalArtifactKindValues as packageExternalArtifactKindValues,
  connectorExternalArtifactStatusValues as packageExternalArtifactStatusValues,
  connectorExternalResourceStatusValues as packageExternalResourceStatusValues,
  connectorProviderIdValues as packageProviderIdValues,
  connectorSyncJobStatusValues as packageSyncJobStatusValues,
  connectorSyncModeValues as packageSyncModeValues,
} from "./connectors.js"

describe("connector vocabulary drift", () => {
  it("keeps package constants aligned with database constraints", () => {
    expect(packageProviderIdValues).toEqual(connectorProviderIdValues)
    expect(packageCredentialRefTypeValues).toEqual(connectorCredentialRefTypeValues)
    expect(packageConnectionStatusValues).toEqual(connectorConnectionStatusValues)
    expect(packageConnectionHealthStatusValues).toEqual(connectorConnectionHealthStatusValues)
    expect(packageSyncJobStatusValues).toEqual(connectorSyncJobStatusValues)
    expect(packageSyncModeValues).toEqual(connectorSyncModeValues)
    expect(packageExternalResourceStatusValues).toEqual(connectorExternalResourceStatusValues)
    expect(packageExternalArtifactStatusValues).toEqual(connectorExternalArtifactStatusValues)
    expect(packageExternalArtifactKindValues).toEqual(connectorExternalArtifactKindValues)
  })
})
