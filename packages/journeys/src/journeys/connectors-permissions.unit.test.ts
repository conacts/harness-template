import { describe, expect, test } from "../test.js"
import { connectorJourneyPermissions } from "./connectors-permissions.js"

describe("connector journey permissions", () => {
  test("include every API grant used by the connector materialization evidence flow", () => {
    expect(connectorJourneyPermissions).toEqual({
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
    })
  })
})
