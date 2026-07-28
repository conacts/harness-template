import { Effect } from "effect"

import type { ConnectorJsonObject } from "../../connectors.js"
import type { ConnectorsProviderError } from "../../errors.js"
import type { SyncConnectorExternalResourceInput } from "../../service/index.js"
import type { GoogleDriveFile } from "./client.js"
import { resolveGoogleDriveExportFormat } from "./export.js"
import { createGoogleDriveProviderError } from "./errors.js"

export function mapGoogleDriveFileToExternalResourceEffect(
  file: GoogleDriveFile
): Effect.Effect<SyncConnectorExternalResourceInput, ConnectorsProviderError> {
  return Effect.gen(function* () {
    const fileId = yield* requireGoogleDriveFileFieldEffect(file, "id")
    const displayName = yield* requireGoogleDriveFileFieldEffect(file, "name")
    const mimeType = file.mimeType ?? null
    const modifiedAt = parseGoogleDriveDate(file.modifiedTime)
    const providerVersion = file.version ?? file.modifiedTime ?? null
    const exportFormat = resolveGoogleDriveExportFormat(mimeType)

    return {
      byteSize: parseGoogleDriveByteSize(file.size),
      checksumSha256: null,
      displayName,
      metadata: compactJsonObject({
        exportFormat: exportFormat
          ? {
              contentType: exportFormat.contentType,
              extension: exportFormat.extension,
              label: exportFormat.label,
            }
          : null,
        googleDriveFileId: fileId,
        googleDriveMd5Checksum: file.md5Checksum ?? null,
        googleDriveParents: file.parents ? [...file.parents] : null,
        googleDriveVersion: file.version ?? null,
        trashed: file.trashed === true,
      }),
      mimeType,
      providerModifiedAt: modifiedAt,
      providerResourceId: fileId,
      providerVersion,
      resourceType: "file",
      status: file.trashed === true ? "deleted" : "active",
      webUrl: file.webViewLink ?? null,
    }
  })
}

export function createGoogleDriveMetadataText(input: {
  readonly displayName: string
  readonly mimeType: string | null
  readonly providerResourceId: string
  readonly providerVersion: string | null
  readonly status: string
  readonly webUrl: string | null
}): string {
  return JSON.stringify(
    {
      driveFileId: input.providerResourceId,
      filename: input.displayName,
      mimeType: input.mimeType,
      providerVersion: input.providerVersion,
      status: input.status,
      webUrl: input.webUrl,
    },
    null,
    2
  )
}

function requireGoogleDriveFileFieldEffect(
  file: GoogleDriveFile,
  field: "id" | "name"
): Effect.Effect<string, ConnectorsProviderError> {
  const value = file[field]?.trim()

  if (value !== undefined && value.length > 0) {
    return Effect.succeed(value)
  }

  return Effect.fail(
    createGoogleDriveProviderError({
      code: "GOOGLE_DRIVE_FILE_FIELD_MISSING",
      message: `Google Drive file is missing required field ${field}.`,
      operation: "sync",
      resourceId: file.id ?? null,
    })
  )
}

function parseGoogleDriveDate(value: string | null | undefined): Date | null {
  if (value === null || value === undefined || value.length === 0) {
    return null
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime()) ? null : date
}

function parseGoogleDriveByteSize(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value.length === 0) {
    return null
  }

  const parsed = Number.parseInt(value, 10)

  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

function compactJsonObject(value: Record<string, unknown>): ConnectorJsonObject {
  return Object.fromEntries(
    Object.entries(value).filter(([, entryValue]) => entryValue !== undefined)
  )
}
