import { Effect } from "effect"

import {
  createExportsService,
  createMarkdownExportRenderer,
  type ExportArtifactRecord,
} from "@repo/exports"
import type { StorageObjectRecord } from "@repo/storage"

import type { MaterializedArtifactWorkflowDocumentEvidence } from "./document-evidence.js"
import type { ArtifactWorkflowMaterializationContext } from "./types.js"
import { createSequenceIdFactory, requireTextEffect } from "./utilities.js"

export type MaterializedArtifactWorkflowExport = {
  readonly exportArtifact: ExportArtifactRecord
  readonly exportStorageObject: StorageObjectRecord
}

export const materializeArtifactWorkflowExportEffect = Effect.fn(
  "examples.local.materializeArtifactWorkflowExport"
)(function* (input: {
  readonly context: ArtifactWorkflowMaterializationContext
  readonly documentEvidence: MaterializedArtifactWorkflowDocumentEvidence
}) {
  const { context } = input
  const exportsService = createExportsService({
    createId: createSequenceIdFactory(`export_artifact_examples_int_${context.runId}`),
    storage: context.storageService,
  })
  const exportArtifact = yield* exportsService.renderAndStoreExportEffect({
    actor: context.actor,
    authorization: {
      actor: {
        organizationId: context.organizationId,
        type: "user",
        userId: context.userId,
        workspaceId: context.workspaceId,
      },
      permissionGrants: [
        {
          permissions: ["create"],
          resource: "export_artifact",
        },
      ],
    },
    context: context.auditContext,
    createdByUserId: context.userId,
    fileName: "evidence-packet.md",
    organizationId: context.organizationId,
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
    workspaceId: context.workspaceId,
  })
  const exportStorageObjectId = yield* requireTextEffect(
    exportArtifact.storageObjectId,
    "Expected completed export to reference storage."
  )
  const exportStorageObject = yield* context.storageService.getStorageObjectEffect({
    owner: {
      organizationId: context.organizationId,
      type: "organization",
    },
    storageObjectId: exportStorageObjectId,
  })

  return {
    exportArtifact,
    exportStorageObject,
  } satisfies MaterializedArtifactWorkflowExport
})
