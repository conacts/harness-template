import { Effect } from "effect"

import {
  createConnectorMaterializationEvidenceFlow,
  expectAuditActionsFlow,
} from "../flows/index.js"
import { withOrganizationAdminWorkspaceJourneyEffect } from "../scenario.js"
import { describe, expect, test } from "../test.js"

const connectorJourneyPermissions = {
  document: ["create"],
  document_chunk: ["read"],
  document_version: ["create", "parse"],
  evidence_citation: ["create"],
  evidence_claim: ["create"],
  organization: ["read", "write"],
  workspace: ["create"],
}

describe("connectors API journey", () => {
  test("materializes a mock connector artifact, parses it, and attaches evidence", async () => {
    const result = await Effect.runPromise(
      withOrganizationAdminWorkspaceJourneyEffect(
        {
          permissions: connectorJourneyPermissions,
        },
        (scenario) =>
          Effect.gen(function* () {
            const connector = yield* createConnectorMaterializationEvidenceFlow({ scenario })
            const audit = yield* expectAuditActionsFlow({
              expectedActions: [
                "connector.artifact.fetched",
                "connector.connection.created",
                "connector.sync.completed",
                "connector.sync.started",
                "document.created",
                "document.parse.completed",
                "document.parse.started",
                "document.version.created",
                "evidence.citation.attached",
                "evidence.claim.created",
                "workspace.created",
              ],
              organizationId: scenario.organizationId,
            })

            return {
              ...connector,
              auditActions: audit.actions,
              scenario,
            }
          })
      )
    )

    expect(result.connection.providerId).toBe("mock")
    expect(result.syncJob.status).toBe("completed")
    expect(result.resource.providerResourceId).toBe("mock_file_security_policy")
    expect(result.fetched.status).toBe("available")
    expect(result.fetched.contentType).toBe("text/markdown")
    expect(result.fetched.contentText).toContain("All customer data is encrypted at rest")
    expect(result.materialized.storageObject.organizationId).toBe(result.scenario.organizationId)
    expect(result.materialized.storageObject.status).toBe("available")
    expect(result.materialized.storageObject.contentType).toBe("text/markdown")
    expect(result.materialized.documentVersion.documentId).toBe(result.document.id)
    expect(result.materialized.documentVersion.sourceType).toBe("connector")
    expect(result.materialized.documentVersion.storageObjectId).toBe(
      result.materialized.storageObject.id
    )
    expect(result.parsed.parseRun.status).toBe("completed")
    expect(result.parsed.chunks.map((chunk) => chunk.contentText)).toEqual([
      "Security Policy",
      "All customer data is encrypted at rest and in transit. Access reviews are completed every quarter.",
    ])
    expect(result.chunk.contentText).toContain("All customer data is encrypted at rest")
    expect(result.chunks.chunks.map((chunk) => chunk.id)).toContain(result.chunk.id)
    expect(result.claim.sourceResourceId).toBe(result.document.id)
    expect(result.claim.workspaceId).toBe(result.scenario.workspaceId)
    expect(result.citation.evidenceClaimId).toBe(result.claim.id)
    expect(result.citation.documentChunkId).toBe(result.chunk.id)
    expect(result.citation.documentSourceSpanId).toBe(result.sourceSpan.id)
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "connector.artifact.fetched",
        "connector.connection.created",
        "connector.sync.completed",
        "connector.sync.started",
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
        "evidence.citation.attached",
        "evidence.claim.created",
        "workspace.created",
      ])
    )
  })
})
