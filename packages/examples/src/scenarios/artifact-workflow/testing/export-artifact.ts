import { Effect } from "effect"

import {
  createExportsService,
  createMarkdownExportRenderer,
  type ExportArtifactRecord,
} from "@repo/exports"
import type { StorageObjectRecord, StorageService } from "@repo/storage"

import type { MaterializedArtifactWorkflowDocumentEvidence } from "./document-evidence.js"
import type { ArtifactWorkflowActor, ArtifactWorkflowAuditContext } from "./types.js"
import { createSequenceIdFactory, requireTextEffect } from "./utilities.js"

export type MaterializedArtifactWorkflowExport = {
  readonly exportArtifact: ExportArtifactRecord
  readonly exportStorageObject: StorageObjectRecord
}

export const materializeArtifactWorkflowExportEffect = Effect.fn(
  "examples.testing.materializeArtifactWorkflowExport"
)(function* (input: {
  readonly actor: ArtifactWorkflowActor
  readonly auditContext: ArtifactWorkflowAuditContext
  readonly documentEvidence: MaterializedArtifactWorkflowDocumentEvidence
  readonly organizationId: string
  readonly runId: string
  readonly storageService: StorageService
  readonly userId: string
  readonly workspaceId: string
}) {
  const exportsService = createExportsService({
    createId: createSequenceIdFactory(`export_artifact_examples_int_${input.runId}`),
    storage: input.storageService,
  })
  const exportArtifact = yield* exportsService.renderAndStoreExportEffect({
    actor: input.actor,
    authorization: {
      actor: {
        organizationId: input.organizationId,
        type: "user",
        userId: input.userId,
        workspaceId: input.workspaceId,
      },
      permissionGrants: [
        {
          permissions: ["create"],
          resource: "export_artifact",
        },
      ],
    },
    context: input.auditContext,
    createdByUserId: input.userId,
    fileName: "evidence-packet.md",
    organizationId: input.organizationId,
    renderer: createMarkdownExportRenderer(),
    rendererInput: {
      body: [
        "## Evidence",
        "",
        input.documentEvidence.supportedClaim.claimText,
        "",
        `Citation: ${input.documentEvidence.documentChunk.contentText}`,
      ].join("\n"),
      title: "Evidence Packet",
    },
    sourceResource: {
      id: input.documentEvidence.supportedClaim.id,
      type: "evidence.claim",
    },
    title: "Evidence Packet",
    workspaceId: input.workspaceId,
  })
  const exportStorageObjectId = yield* requireTextEffect(
    exportArtifact.storageObjectId,
    "Expected completed export to reference storage."
  )
  const exportStorageObject = yield* input.storageService.getStorageObjectEffect({
    owner: {
      organizationId: input.organizationId,
      type: "organization",
    },
    storageObjectId: exportStorageObjectId,
  })

  return {
    exportArtifact,
    exportStorageObject,
  } satisfies MaterializedArtifactWorkflowExport
})
