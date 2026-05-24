import { Effect } from "effect"

import type {
  CompleteExportRequest,
  CreateExportRequest,
  ExportListQuery,
  ExportOrganizationQuery,
  FailExportRequest,
  JourneyApiClient,
} from "../api-client.js"
import {
  decodeRecordEffect,
  readNumberFieldEffect,
  readNullableStringFieldEffect,
  readRecordArrayFieldEffect,
  readRecordFieldEffect,
  readStringFieldEffect,
  type JsonRecord,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type ExportSourceResourceJourneyStep = {
  readonly id: string
  readonly type: string
}

export type ExportArtifactJourneyStep = {
  readonly byteSize: number | null
  readonly checksumSha256: string | null
  readonly fileName: string
  readonly format: string
  readonly id: string
  readonly mimeType: string
  readonly organizationId: string
  readonly sourceResource: ExportSourceResourceJourneyStep
  readonly status: string
  readonly storageObjectId: string | null
  readonly title: string
  readonly workspaceId: string | null
}

export type ExportListJourneyStep = {
  readonly exports: ExportArtifactJourneyStep[]
  readonly total: number
}

export type ExportMutationStateJourneyStep = {
  readonly auditActions: string[]
  readonly exportArtifactIds: string[]
  readonly exportStorageObjectIds: string[]
}

export async function createExportStep(
  api: JourneyApiClient,
  input: CreateExportRequest
): Promise<ExportArtifactJourneyStep> {
  const exportArtifact = await api.createExport(input)

  return Effect.runPromise(parseExportArtifactEffect(exportArtifact, "createExport response"))
}

export async function getExportStep(
  api: JourneyApiClient,
  input: {
    readonly exportId: string
    readonly query: ExportOrganizationQuery
  }
): Promise<ExportArtifactJourneyStep> {
  const exportArtifact = await api.getExport(
    {
      exportId: input.exportId,
    },
    input.query
  )

  return Effect.runPromise(parseExportArtifactEffect(exportArtifact, "getExport response"))
}

export async function listExportsStep(
  api: JourneyApiClient,
  query: ExportListQuery
): Promise<ExportListJourneyStep> {
  const response = await api.listExports(query)

  return Effect.runPromise(parseExportListEffect(response))
}

export async function completeExportStep(
  api: JourneyApiClient,
  input: {
    readonly exportId: string
    readonly values: CompleteExportRequest
  }
): Promise<ExportArtifactJourneyStep> {
  const exportArtifact = await api.completeExport(
    {
      exportId: input.exportId,
    },
    input.values
  )

  return Effect.runPromise(parseExportArtifactEffect(exportArtifact, "completeExport response"))
}

export async function failExportStep(
  api: JourneyApiClient,
  input: {
    readonly exportId: string
    readonly values: FailExportRequest
  }
): Promise<ExportArtifactJourneyStep> {
  const exportArtifact = await api.failExport(
    {
      exportId: input.exportId,
    },
    input.values
  )

  return Effect.runPromise(parseExportArtifactEffect(exportArtifact, "failExport response"))
}

export async function getExportMutationStateStep(input: {
  readonly organizationId: string
}): Promise<ExportMutationStateJourneyStep> {
  const { pool } = await import("@repo/db/client")
  const [exportArtifacts, storageObjects, auditEvents] = await Promise.all([
    pool.query<{ id: string }>(
      'select "id" from "export_artifact" where "organization_id" = $1 order by "created_at" asc, "id" asc',
      [input.organizationId]
    ),
    pool.query<{ id: string }>(
      'select "id" from "storage_object" where "organization_id" = $1 and "purpose" = $2 order by "created_at" asc, "id" asc',
      [input.organizationId, "export"]
    ),
    pool.query<{ action: string }>(
      'select "action" from "audit_event" where "organization_id" = $1 and "action" like $2 order by "created_at" asc, "id" asc',
      [input.organizationId, "export.%"]
    ),
  ])

  return {
    auditActions: auditEvents.rows.map((row) => row.action),
    exportArtifactIds: exportArtifacts.rows.map((row) => row.id),
    exportStorageObjectIds: storageObjects.rows.map((row) => row.id),
  }
}

function parseExportListEffect(
  value: unknown
): Effect.Effect<ExportListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listExports response")
    const records = yield* readRecordArrayFieldEffect(response, "exports", "exports")

    return {
      exports: yield* Effect.all(
        records.map((record) => parseExportArtifactEffect(record, "exports.export"))
      ),
      total: yield* readNumberFieldEffect(response, "total", "exports"),
    }
  })
}

function parseExportArtifactEffect(
  value: unknown,
  label: string
): Effect.Effect<ExportArtifactJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const exportArtifact = yield* decodeRecordEffect(value, label)
    const sourceResource = yield* parseSourceResourceEffect(
      yield* readRecordFieldEffect(exportArtifact, "sourceResource", label),
      `${label}.sourceResource`
    )

    return {
      byteSize: yield* readNullableNumberFieldEffect(exportArtifact, "byteSize", label),
      checksumSha256: yield* readNullableStringFieldEffect(exportArtifact, "checksumSha256", label),
      fileName: yield* readStringFieldEffect(exportArtifact, "fileName", label),
      format: yield* readStringFieldEffect(exportArtifact, "format", label),
      id: yield* readStringFieldEffect(exportArtifact, "id", label),
      mimeType: yield* readStringFieldEffect(exportArtifact, "mimeType", label),
      organizationId: yield* readStringFieldEffect(exportArtifact, "organizationId", label),
      sourceResource,
      status: yield* readStringFieldEffect(exportArtifact, "status", label),
      storageObjectId: yield* readNullableStringFieldEffect(
        exportArtifact,
        "storageObjectId",
        label
      ),
      title: yield* readStringFieldEffect(exportArtifact, "title", label),
      workspaceId: yield* readNullableStringFieldEffect(exportArtifact, "workspaceId", label),
    }
  })
}

function parseSourceResourceEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<ExportSourceResourceJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      id: yield* readStringFieldEffect(record, "id", label),
      type: yield* readStringFieldEffect(record, "type", label),
    }
  })
}

function readNullableNumberFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<number | null, JourneyDecodeError> {
  if (record[field] === null) {
    return Effect.succeed(null)
  }

  return readNumberFieldEffect(record, field, label)
}
