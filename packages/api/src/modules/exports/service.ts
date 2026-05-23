import type { AuditActor } from "@repo/audit"
import type { ApiActorContext } from "@repo/auth"
import {
  createExportsService,
  createJsonExportRenderer,
  createMarkdownExportRenderer,
  type ExportArtifactRecord,
  type ExportsService,
} from "@repo/exports"
import { Effect } from "effect"

import { ExportsOrganizationForbiddenError, type ExportsApiServiceError } from "./errors.js"
import type {
  CompleteExportRequest,
  CreateExportRequest,
  ExportArtifactResponse,
  ExportListQuery,
  ExportListResponse,
  ExportOrganizationQuery,
  FailExportRequest,
} from "./schemas.js"

export type ExportsApiServiceEffect<T> = Effect.Effect<T, ExportsApiServiceError>

export type ExportsApiService = {
  readonly completeExportEffect: (
    actor: ApiActorContext,
    input: {
      readonly exportArtifactId: string
      readonly values: CompleteExportRequest
    }
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly createExportEffect: (
    actor: ApiActorContext,
    input: CreateExportRequest
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly failExportEffect: (
    actor: ApiActorContext,
    input: {
      readonly exportArtifactId: string
      readonly values: FailExportRequest
    }
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly getExportEffect: (
    actor: ApiActorContext,
    input: {
      readonly exportArtifactId: string
      readonly query: ExportOrganizationQuery
    }
  ) => ExportsApiServiceEffect<ExportArtifactResponse>
  readonly listExportsEffect: (
    actor: ApiActorContext,
    query: ExportListQuery
  ) => ExportsApiServiceEffect<ExportListResponse>
}

export type CreateExportsApiServiceOptions = {
  readonly exports?: ExportsService
}

export function createExportsApiService(
  options: CreateExportsApiServiceOptions = {}
): ExportsApiService {
  const exportsService = options.exports ?? createExportsService()

  return {
    completeExportEffect: (actor, input) => completeExportEffect(exportsService, actor, input),
    createExportEffect: (actor, input) => createExportEffect(exportsService, actor, input),
    failExportEffect: (actor, input) => failExportEffect(exportsService, actor, input),
    getExportEffect: (actor, input) => getExportEffect(exportsService, actor, input),
    listExportsEffect: (actor, query) => listExportsEffect(exportsService, actor, query),
  }
}

const createExportEffect = Effect.fn("api.exports.service.createExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: CreateExportRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)

  if (input.format === "json") {
    const exportArtifact = yield* exportsService.renderAndStoreExportEffect({
      actor: createAuditActor(actor),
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

const listExportsEffect = Effect.fn("api.exports.service.listExports")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  query: ExportListQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const exportArtifacts = yield* exportsService.listExportsEffect({
    limit: query.limit,
    organizationId: query.organizationId,
    workspaceId: query.workspaceId,
  })

  return {
    exports: exportArtifacts.map(serializeExportArtifact),
    total: exportArtifacts.length,
  } satisfies ExportListResponse
})

const getExportEffect = Effect.fn("api.exports.service.getExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: {
    readonly exportArtifactId: string
    readonly query: ExportOrganizationQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  const exportArtifact = yield* exportsService.getExportEffect({
    exportArtifactId: input.exportArtifactId,
    organizationId: input.query.organizationId,
  })

  return serializeExportArtifact(exportArtifact)
})

const completeExportEffect = Effect.fn("api.exports.service.completeExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: {
    readonly exportArtifactId: string
    readonly values: CompleteExportRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const exportArtifact = yield* exportsService.completeExportEffect({
    actor: createAuditActor(actor),
    byteSize: input.values.byteSize,
    checksumSha256: input.values.checksumSha256,
    completedAt: input.values.completedAt ? new Date(input.values.completedAt) : undefined,
    exportArtifactId: input.exportArtifactId,
    organizationId: input.values.organizationId,
    storageObjectId: input.values.storageObjectId,
  })

  return serializeExportArtifact(exportArtifact)
})

const failExportEffect = Effect.fn("api.exports.service.failExport")(function* (
  exportsService: ExportsService,
  actor: ApiActorContext,
  input: {
    readonly exportArtifactId: string
    readonly values: FailExportRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const exportArtifact = yield* exportsService.failExportEffect({
    actor: createAuditActor(actor),
    errorCode: input.values.errorCode,
    errorMessage: input.values.errorMessage,
    exportArtifactId: input.exportArtifactId,
    failedAt: input.values.failedAt ? new Date(input.values.failedAt) : undefined,
    organizationId: input.values.organizationId,
  })

  return serializeExportArtifact(exportArtifact)
})

const assertOrganizationAccessEffect = Effect.fn("api.exports.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new ExportsOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function serializeExportArtifact(exportArtifact: ExportArtifactRecord): ExportArtifactResponse {
  return {
    byteSize: exportArtifact.byteSize,
    checksumSha256: exportArtifact.checksumSha256,
    completedAt: exportArtifact.completedAt?.toISOString() ?? null,
    createdAt: exportArtifact.createdAt.toISOString(),
    createdByUserId: exportArtifact.createdByUserId,
    errorCode: exportArtifact.errorCode,
    errorMessage: exportArtifact.errorMessage,
    failedAt: exportArtifact.failedAt?.toISOString() ?? null,
    fileName: exportArtifact.fileName,
    format: exportArtifact.format,
    id: exportArtifact.id,
    metadataJson: exportArtifact.metadataJson,
    mimeType: exportArtifact.mimeType,
    organizationId: exportArtifact.organizationId,
    sourceResource: {
      id: exportArtifact.sourceResourceId,
      type: exportArtifact.sourceResourceType,
    },
    status: exportArtifact.status,
    storageObjectId: exportArtifact.storageObjectId,
    title: exportArtifact.title,
    updatedAt: exportArtifact.updatedAt.toISOString(),
    workspaceId: exportArtifact.workspaceId,
  }
}
