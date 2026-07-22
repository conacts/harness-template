import {
  AgentsArtifactLinkNotFoundError,
  type AgentArtifactLinkValidationInput,
} from "@repo/agents"
import { DocumentsNotFoundError } from "@repo/documents"
import { ExportNotFoundError } from "@repo/exports"
import { StorageObjectNotFoundError } from "@repo/storage"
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

describe("API agent artifact link composition", () => {
  it("validates export, document, and storage links through owner services", async () => {
    const getDocumentEffect = vi.fn<
      ApiAgentArtifactLinkOwnerServices["documents"]["getDocumentEffect"]
    >(() => Effect.succeed({ id: "document_1", organizationId: "org_1" } as never))
    const getExportEffect = vi.fn<ApiAgentArtifactLinkOwnerServices["exports"]["getExportEffect"]>(
      () =>
        Effect.succeed({
          id: "export_1",
          organizationId: "org_1",
          workspaceId: "workspace_1",
        } as never)
    )
    const getStorageObjectEffect = vi.fn<
      ApiAgentArtifactLinkOwnerServices["storage"]["getStorageObjectEffect"]
    >(() => Effect.succeed({ id: "storage_1", organizationId: "org_1" } as never))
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

  it.each([
    [
      "document",
      new DocumentsNotFoundError({ resourceId: "document_foreign", resourceType: "document" }),
    ],
    ["export_artifact", new ExportNotFoundError({ exportArtifactId: "export_foreign" })],
    ["storage_object", new StorageObjectNotFoundError({ storageObjectId: "storage_foreign" })],
  ])("hides %s owner not-found failures", async (resourceType, ownerError) => {
    const validator = createApiAgentArtifactLinkValidator({
      documents: { getDocumentEffect: () => Effect.fail(ownerError as never) },
      exports: { getExportEffect: () => Effect.fail(ownerError as never) },
      storage: { getStorageObjectEffect: () => Effect.fail(ownerError as never) },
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
