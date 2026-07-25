import { Effect } from "effect"

import { ExportInputError, ExportInvalidStateError, ExportNotFoundError } from "../errors.js"
import {
  getExportArtifactFileExtension,
  type ExportArtifactFormat,
  type ExportArtifactStatus,
} from "../exports.js"
import type { ExportArtifactRecord, ExportsRepository } from "../repository/index.js"

const defaultExportListLimit = 100
const maxExportListLimit = 500

type ExportArtifactReaderRepository = Pick<ExportsRepository, "getExportArtifactEffect">

export const normalizeRequiredTextEffect = Effect.fn("exports.service.normalizeRequiredText")(
  function* (field: string, value: string) {
    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ExportInputError({
          field,
          message: `Exports ${field} must be a non-empty string.`,
        })
      )
    }

    return normalized
  }
)

export const normalizeOptionalTextEffect = Effect.fn("exports.service.normalizeOptionalText")(
  function* (field: string, value: string | null | undefined) {
    if (value === undefined || value === null) {
      return null
    }

    const normalized = value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ExportInputError({
          field,
          message: `Exports ${field} must be omitted or a non-empty string.`,
        })
      )
    }

    return normalized
  }
)

export const normalizeLimitEffect = Effect.fn("exports.service.normalizeLimit")(function* (
  value: number | undefined
) {
  if (value === undefined) {
    return defaultExportListLimit
  }

  if (!Number.isSafeInteger(value) || value < 1 || value > maxExportListLimit) {
    return yield* Effect.fail(
      new ExportInputError({
        field: "limit",
        message: `Exports limit must be a safe integer from 1 through ${maxExportListLimit}.`,
      })
    )
  }

  return value
})

export const normalizeByteSizeEffect = Effect.fn("exports.service.normalizeByteSize")(function* (
  value: number
) {
  if (!Number.isSafeInteger(value) || value < 0) {
    return yield* Effect.fail(
      new ExportInputError({
        field: "byteSize",
        message: "Exports byteSize must be a non-negative safe integer.",
      })
    )
  }

  return value
})

export const normalizeDateEffect = Effect.fn("exports.service.normalizeDate")(function* (
  field: string,
  value: Date
) {
  if (!Number.isFinite(value.getTime())) {
    return yield* Effect.fail(
      new ExportInputError({
        field,
        message: `Exports ${field} must be a valid Date.`,
      })
    )
  }

  return value
})

export const getExportArtifactRecordEffect = Effect.fn("exports.service.getExportArtifactRecord")(
  function* (
    repository: ExportArtifactReaderRepository,
    input: {
      readonly exportArtifactId: string
      readonly organizationId: string
    }
  ) {
    const exportArtifactId = yield* normalizeRequiredTextEffect(
      "exportArtifactId",
      input.exportArtifactId
    )
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const record = yield* repository.getExportArtifactEffect({
      exportArtifactId,
      organizationId,
    })

    if (!record) {
      return yield* Effect.fail(new ExportNotFoundError({ exportArtifactId }))
    }

    return record
  }
)

export function createDefaultFileName(title: string, format: ExportArtifactFormat): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/(^-|-$)/g, "")
  const baseName = slug.length > 0 ? slug : "export"

  return `${baseName}.${getExportArtifactFileExtension(format)}`
}

export function requireExportArtifactStatusEffect(
  record: ExportArtifactRecord,
  input: {
    readonly expected: ExportArtifactStatus
    readonly transition: string
  }
) {
  if (record.status === input.expected) {
    return Effect.void
  }

  return Effect.fail(
    new ExportInvalidStateError({
      exportArtifactId: record.id,
      status: record.status,
      transition: input.transition,
    })
  )
}
