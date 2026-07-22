import { createAgentArtifactLinkValidator, type AgentArtifactLinkValidator } from "@repo/agents"
import { createDocumentsService } from "@repo/documents"
import { createExportsService } from "@repo/exports"
import { createStorageService } from "@repo/storage"
import type { DocumentsService } from "@repo/documents"
import type { ExportsService } from "@repo/exports"
import type { StorageService } from "@repo/storage"
import { Effect } from "effect"

export type ApiAgentArtifactLinkOwnerServices = {
  readonly documents: Pick<DocumentsService, "getDocumentEffect">
  readonly exports: Pick<ExportsService, "getExportEffect">
  readonly storage: Pick<StorageService, "getStorageObjectEffect">
}

export function createApiAgentArtifactLinkValidator(
  services: Partial<ApiAgentArtifactLinkOwnerServices> = {}
): AgentArtifactLinkValidator {
  const documents = services.documents ?? createDocumentsService()
  const exports = services.exports ?? createExportsService()
  const storage = services.storage ?? createStorageService()

  return createAgentArtifactLinkValidator({
    document: (input) =>
      documents
        .getDocumentEffect({
          documentId: input.resourceId,
          organizationId: input.organizationId,
        })
        .pipe(
          Effect.map(() => ({ organizationId: input.organizationId })),
          hideOwnerResource("DocumentsNotFoundError")
        ),
    exportArtifact: (input) =>
      exports
        .getExportEffect({
          authorization: input.authorization,
          exportArtifactId: input.resourceId,
          organizationId: input.organizationId,
        })
        .pipe(
          Effect.map((record) => ({
            organizationId: record.organizationId,
            workspaceId: record.workspaceId,
          })),
          hideOwnerResource("ExportNotFoundError", "AccessDeniedError")
        ),
    storageObject: (input) =>
      storage
        .getStorageObjectEffect({
          owner: {
            organizationId: input.organizationId,
            type: "organization",
          },
          storageObjectId: input.resourceId,
        })
        .pipe(
          Effect.map(() => ({ organizationId: input.organizationId })),
          hideOwnerResource("StorageObjectNotFoundError")
        ),
  })
}

function hideOwnerResource(
  ...hiddenTags: readonly string[]
): <A, E extends { readonly _tag?: string }>(
  effect: Effect.Effect<A, E>
) => Effect.Effect<A | null, E> {
  return <A, E extends { readonly _tag?: string }>(effect: Effect.Effect<A, E>) =>
    effect.pipe(
      Effect.catch((error) =>
        hiddenTags.includes(error._tag ?? "") ? Effect.succeed(null) : Effect.fail(error)
      )
    )
}
