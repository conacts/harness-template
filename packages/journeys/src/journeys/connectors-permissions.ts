import type { ApiPermissionSet } from "@repo/auth"

export const connectorJourneyPermissions = {
  connector_connection: ["create", "read", "update"],
  connector_external_artifact: ["create"],
  connector_external_resource: ["create", "read"],
  connector_sync_job: ["create"],
  document: ["create"],
  document_chunk: ["read"],
  document_version: ["create", "parse"],
  evidence_citation: ["create"],
  evidence_claim: ["create"],
  organization: ["read", "write"],
  storage_object: ["create"],
  workspace: ["create"],
} satisfies ApiPermissionSet
