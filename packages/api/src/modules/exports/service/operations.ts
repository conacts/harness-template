import type { ApiActorContext } from "@repo/auth"
import {
  createJsonExportRenderer,
  createMarkdownExportRenderer,
  type ExportsService,
} from "@repo/exports"
import { Effect } from "effect"

import { createProductActorAccessAuthorization } from "../../../access-authorization.js"
import type { CreateExportRequest, ExportListQuery } from "../schemas.js"
import { assertOrganizationAccessEffect, createAuditActor } from "./context.js"
import { serializeExportArtifact } from "./serializers.js"
import type {
  CompleteExportOperationInput,
  FailExportOperationInput,
  GetExportOperationInput,
} from "./types.js"

export const createExportEffect = Effect.fn("api.exports.service.createExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: CreateExportRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)

  if (input.format === "json") {
    const exportArtifact = yield* exportsService.renderAndStoreExportEffect({
      actor: createAuditActor(actor),
      authorization: createProductActorAccessAuthorization(actor),
      createdByUserId: input.createdByUserId,
      fileName: input.fileName,
      metadataJson: input.metadataJson,
      organizationId: input.organizationId,
      renderer: createJsonExportRenderer(),
      rendererInput: input.input,
      sourceResource: input.sourceResource,
      title: input.title,
      workspaceId: input.workspaceId,
    })

    return serializeExportArtifact(exportArtifact)
  }

  const exportArtifact = yield* exportsService.renderAndStoreExportEffect({
    actor: createAuditActor(actor),
    authorization: createProductActorAccessAuthorization(actor),
    createdByUserId: input.createdByUserId,
    fileName: input.fileName,
    metadataJson: input.metadataJson,
    organizationId: input.organizationId,
    renderer: createMarkdownExportRenderer(),
    rendererInput: input.input,
    sourceResource: input.sourceResource,
    title: input.title,
    workspaceId: input.workspaceId,
  })

  return serializeExportArtifact(exportArtifact)
})

export const listExportsEffect = Effect.fn("api.exports.service.listExports")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  query: ExportListQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const exportArtifacts = yield* exportsService.listExportsEffect({
    authorization: createProductActorAccessAuthorization(actor),
    limit: query.limit,
    organizationId: query.organizationId,
    workspaceId: query.workspaceId,
  })

  return {
    exports: exportArtifacts.map(serializeExportArtifact),
    total: exportArtifacts.length,
  }
})

export const getExportEffect = Effect.fn("api.exports.service.getExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: GetExportOperationInput
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const exportArtifact = yield* exportsService.getExportEffect({
    authorization: createProductActorAccessAuthorization(actor),
    exportArtifactId: input.exportArtifactId,
    organizationId: input.query.organizationId,
  })

  return serializeExportArtifact(exportArtifact)
})

export const completeExportEffect = Effect.fn("api.exports.service.completeExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: CompleteExportOperationInput
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const exportArtifact = yield* exportsService.completeExportEffect({
    actor: createAuditActor(actor),
    authorization: createProductActorAccessAuthorization(actor),
    byteSize: input.values.byteSize,
    checksumSha256: input.values.checksumSha256,
    completedAt:
      input.values.completedAt !== undefined && input.values.completedAt.length > 0
        ? new Date(input.values.completedAt)
        : undefined,
    exportArtifactId: input.exportArtifactId,
    organizationId: input.values.organizationId,
    storageObjectId: input.values.storageObjectId,
  })

  return serializeExportArtifact(exportArtifact)
})

export const failExportEffect = Effect.fn("api.exports.service.failExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: FailExportOperationInput
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const exportArtifact = yield* exportsService.failExportEffect({
    actor: createAuditActor(actor),
    authorization: createProductActorAccessAuthorization(actor),
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
    exportArtifactId: input.exportArtifactId,
    failedAt:
      input.values.failedAt !== undefined && input.values.failedAt.length > 0
        ? new Date(input.values.failedAt)
        : undefined,
    organizationId: input.values.organizationId,
  })

  return serializeExportArtifact(exportArtifact)
})
