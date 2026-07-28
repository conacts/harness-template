import {
  AgentsArtifactLinkNotFoundError,
  type AgentArtifactLinkValidationInput,
} from "@repo/agents"
import { DocumentsNotFoundError } from "@repo/documents"
import type { DocumentRecord } from "@repo/documents"
import { ExportNotFoundError } from "@repo/exports"
import { buildExportsRecord } from "@repo/exports/testing"
import { StorageObjectNotFoundError } from "@repo/storage"
import { buildStorageObjectRecord } from "@repo/storage/testing"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  createApiAgentArtifactLinkValidator,
  type ApiAgentArtifactLinkOwnerServices,
} from "./agent-artifact-links.js"

const baseInput = {
  authorization: {
    actor: {
      organizationId: "org_1",
      type: "user" as const,
      userId: "user_1",
      workspaceId: "workspace_1",
    },
  },
  organizationId: "org_1",
  resourceId: "export_1",
  resourceType: "export_artifact",
  workspaceId: "workspace_1",
} satisfies AgentArtifactLinkValidationInput

const hiddenOwnerResourceTypes: ReadonlyArray<"document" | "export_artifact" | "storage_object"> = [
  "document",
  "export_artifact",
  "storage_object",
]

describe("API agent artifact link composition", () => {
  it("validates export, document, and storage links through owner services", async () => {
    const getDocumentEffect = vi.fn<
      ApiAgentArtifactLinkOwnerServices["documents"]["getDocumentEffect"]
    >(() => Effect.succeed(buildDocumentRecord()))
    const getExportEffect = vi.fn<ApiAgentArtifactLinkOwnerServices["exports"]["getExportEffect"]>(
      () =>
        Effect.succeed(
          buildExportsRecord({
            id: "export_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          })
        )
    )
    const getStorageObjectEffect = vi.fn<
      ApiAgentArtifactLinkOwnerServices["storage"]["getStorageObjectEffect"]
    >(() =>
      Effect.succeed(
        buildStorageObjectRecord({
          id: "storage_1",
          organizationId: "org_1",
        })
      )
    )
    const validator = createApiAgentArtifactLinkValidator({
      documents: { getDocumentEffect },
      exports: { getExportEffect },
      storage: { getStorageObjectEffect },
    })

    await Effect.runPromise(
      validator.validateEffect({
        ...baseInput,
        documentId: "document_1",
        storageObjectId: "storage_1",
      })
    )

    expect(getExportEffect).toHaveBeenCalledTimes(1)
    expect(getDocumentEffect).toHaveBeenCalledTimes(1)
    expect(getStorageObjectEffect).toHaveBeenCalledTimes(1)
  })

  it.each(hiddenOwnerResourceTypes)("hides %s owner not-found failures", async (resourceType) => {
    const unusedOwner = () => Effect.die(new Error("Unexpected owner service call."))
    const validator =
      resourceType === "document"
        ? createApiAgentArtifactLinkValidator({
            documents: {
              getDocumentEffect: () =>
                Effect.fail(
                  new DocumentsNotFoundError({
                    resourceId: "document_foreign",
                    resourceType: "document",
                  })
                ),
            },
            exports: { getExportEffect: unusedOwner },
            storage: { getStorageObjectEffect: unusedOwner },
          })
        : resourceType === "export_artifact"
          ? createApiAgentArtifactLinkValidator({
              documents: { getDocumentEffect: unusedOwner },
              exports: {
                getExportEffect: () =>
                  Effect.fail(new ExportNotFoundError({ exportArtifactId: "export_foreign" })),
              },
              storage: { getStorageObjectEffect: unusedOwner },
            })
          : createApiAgentArtifactLinkValidator({
              documents: { getDocumentEffect: unusedOwner },
              exports: { getExportEffect: unusedOwner },
              storage: {
                getStorageObjectEffect: () =>
                  Effect.fail(
                    new StorageObjectNotFoundError({ storageObjectId: "storage_foreign" })
                  ),
              },
            })

    const error = await Effect.runPromise(
      Effect.flip(
        validator.validateEffect({
          ...baseInput,
          resourceId: `${resourceType}_foreign`,
          resourceType,
        })
      )
    )

    expect(error).toBeInstanceOf(AgentsArtifactLinkNotFoundError)
    expect(error.message).toBe("Agent artifact linked resource was not found or is unavailable.")
  })
})

function buildDocumentRecord(): DocumentRecord {
  const now = new Date("2026-07-01T00:00:00.000Z")
  return {
    createdAt: now,
    createdByUserId: "user_1",
    description: null,
    id: "document_1",
    organizationId: "org_1",
    sourceType: "fixture",
    status: "active",
    title: "Document",
    updatedAt: now,
  }
}
