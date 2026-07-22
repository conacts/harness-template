import { Effect } from "effect"

import {
  createMarkdownExportFlow,
  createEvidenceSupportFlow,
  expectAuditActionsFlow,
  expectMarkdownExportAccessDeniedFlow,
  expectMarkdownExportForeignSourceDeniedFlow,
} from "../flows/index.js"
import {
  createOrganizationAdminWorkspaceJourney,
  withOrganizationAdminWorkspaceJourneyEffect,
} from "../scenario.js"
import { describe, expect, test } from "../test.js"

describe("exports API journey", () => {
  test("renders Markdown exports, stores bytes, and records audit events", async ({ scenario }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const exports = yield* createMarkdownExportFlow({ scenario })
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "document.created",
            "document.parse.completed",
            "document.parse.started",
            "document.version.created",
            "evidence.citation.attached",
            "evidence.claim.created",
            "evidence.claim.support_status.updated",
            "export.completed",
            "export.created",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...exports,
          auditActions: audit.actions,
        }
      })
    )

    expect(result.exportArtifact.organizationId).toBe(scenario.organizationId)
    expect(result.exportArtifact.workspaceId).toBe(scenario.workspaceId)
    expect(result.exportArtifact.status).toBe("completed")
    expect(result.exportArtifact.format).toBe("markdown")
    expect(result.exportArtifact.mimeType).toBe("text/markdown")
    expect(result.exportArtifact.sourceResource).toEqual({
      id: result.evidence.claim.id,
      type: "evidence_claim",
    })
    expect(result.exportArtifact.storageObjectId).toBe(result.storageObject.id)
    expect(result.exportArtifact.byteSize).toBe(result.storageObject.byteSize)
    expect(result.exportArtifact.checksumSha256).toBe(result.storageObject.checksumSha256)
    expect(result.loadedExport.id).toBe(result.exportArtifact.id)
    expect(result.exports.exports.map((exportArtifact) => exportArtifact.id)).toContain(
      result.exportArtifact.id
    )
    expect(result.storageObject.organizationId).toBe(scenario.organizationId)
    expect(result.storageObject.status).toBe("available")
    expect(result.storageObject.purpose).toBe("export")
    expect(result.storageObject.contentType).toBe("text/markdown")
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
        "evidence.citation.attached",
        "evidence.claim.created",
        "evidence.claim.support_status.updated",
        "export.completed",
        "export.created",
        "workspace.created",
      ])
    )
  })

  test("denies export creation after API middleware without export mutations", async () => {
    const result = await Effect.runPromise(
      withOrganizationAdminWorkspaceJourneyEffect(
        {
          permissions: {
            organization: ["write"],
            workspace: ["create"],
          },
        },
        (scenario) => expectMarkdownExportAccessDeniedFlow({ scenario })
      )
    )

    expect(result.denial).toEqual({
      code: "EXPORT_ACCESS_DENIED",
      status: 403,
    })
    expect(result.mutationState).toEqual({
      auditActions: [],
      exportArtifactIds: [],
      exportStorageObjectIds: [],
    })
  })

  test("denies a substituted foreign evidence claim before export side effects", async ({
    scenario,
  }) => {
    const foreignScenario = await createOrganizationAdminWorkspaceJourney()

    try {
      const foreignEvidence = await Effect.runPromise(
        createEvidenceSupportFlow({ scenario: foreignScenario })
      )
      const result = await Effect.runPromise(
        expectMarkdownExportForeignSourceDeniedFlow({
          scenario,
          sourceResource: { id: foreignEvidence.claim.id, type: "evidence_claim" },
        })
      )

      expect(result.denial).toEqual({
        code: "EXPORT_SOURCE_RESOURCE_NOT_FOUND",
        status: 404,
      })
      expect(result.mutationState).toEqual({
        auditActions: [],
        exportArtifactIds: [],
        exportStorageObjectIds: [],
      })
    } finally {
      await foreignScenario.cleanup()
    }
  })
})
