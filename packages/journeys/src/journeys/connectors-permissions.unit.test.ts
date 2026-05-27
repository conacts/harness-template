import { describe, expect, test } from "../test.js"
import { connectorJourneyPermissions } from "./connectors-permissions.js"

describe("connector journey permissions", () => {
  test("include every API grant used by the connector materialization evidence flow", () => {
    expect(connectorJourneyPermissions).toMatchObject({
      connector_connection: expect.arrayContaining(["create", "read", "update"]),
      connector_external_artifact: expect.arrayContaining(["create"]),
      connector_external_resource: expect.arrayContaining(["create", "read"]),
      connector_sync_job: expect.arrayContaining(["create"]),
      document: expect.arrayContaining(["create"]),
      document_chunk: expect.arrayContaining(["read"]),
      document_version: expect.arrayContaining(["create", "parse"]),
      evidence_citation: expect.arrayContaining(["create"]),
      evidence_claim: expect.arrayContaining(["create"]),
      storage_object: expect.arrayContaining(["create"]),
      workspace: expect.arrayContaining(["create"]),
    })
  })
})
