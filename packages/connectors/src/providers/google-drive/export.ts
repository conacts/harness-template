import { Effect } from "effect"

import type { ConnectorsProviderError } from "../../errors.js"
import { createGoogleDriveUnsupportedMimeTypeError } from "./errors.js"

export const googleDriveMimeTypes = {
  document: "application/vnd.google-apps.document",
  folder: "application/vnd.google-apps.folder",
  pdf: "application/pdf",
  sheet: "application/vnd.google-apps.spreadsheet",
} as const

export type GoogleDriveExportFormat = {
  readonly contentType: "text/csv" | "text/plain"
  readonly extension: ".csv" | ".txt"
  readonly label: string
}

export type GoogleDriveArtifactPlan =
  | {
      readonly contentType: "application/json"
      readonly extension: ".json"
      readonly mode: "metadata"
    }
  | {
      readonly contentType: GoogleDriveExportFormat["contentType"]
      readonly extension: GoogleDriveExportFormat["extension"]
      readonly mode: "export"
    }
  | {
      readonly contentType: string
      readonly extension: null
      readonly mode: "download"
    }

const googleDriveDocumentExportFormat = {
  contentType: "text/plain",
  extension: ".txt",
  label: "Plain text",
} as const satisfies GoogleDriveExportFormat

const googleDriveSheetExportFormat = {
  contentType: "text/csv",
  extension: ".csv",
  label: "CSV",
} as const satisfies GoogleDriveExportFormat

const textFamilyMimeTypes = new Set(["text/plain", "text/markdown", "text/csv"])

export function resolveGoogleDriveExportFormat(
  mimeType: string | null | undefined
): GoogleDriveExportFormat | null {
  switch (normalizeContentType(mimeType)) {
    case googleDriveMimeTypes.document:
      return googleDriveDocumentExportFormat
    case googleDriveMimeTypes.sheet:
      return googleDriveSheetExportFormat
    default:
      return null
  }
}

export function resolveGoogleDriveArtifactPlanEffect(input: {
  readonly kind: "export" | "metadata" | "source"
  readonly mimeType: string | null
  readonly resourceId: string
}): Effect.Effect<GoogleDriveArtifactPlan, ConnectorsProviderError> {
  if (input.kind === "metadata") {
    return Effect.succeed({
      contentType: "application/json",
      extension: ".json",
      mode: "metadata",
    })
  }

  const exportFormat = resolveGoogleDriveExportFormat(input.mimeType)

  if (exportFormat) {
    return Effect.succeed({
      contentType: exportFormat.contentType,
      extension: exportFormat.extension,
      mode: "export",
    })
  }

  const contentType = normalizeContentType(input.mimeType)

  if (textFamilyMimeTypes.has(contentType)) {
    return Effect.succeed({
      contentType,
      extension: null,
      mode: "download",
    })
  }

  return Effect.fail(
    createGoogleDriveUnsupportedMimeTypeError({
      mimeType: input.mimeType,
      operation: "fetch_artifact",
      resourceId: input.resourceId,
    })
  )
}

export function appendGoogleDriveExportExtension(
  filename: string,
  extension: string | null
): string {
  if (extension === null || extension.length === 0 || filename.toLowerCase().endsWith(extension)) {
    return filename
  }

  return `${filename}${extension}`
}

export function isGoogleDriveNativeMimeType(mimeType: string | null | undefined): boolean {
  return normalizeContentType(mimeType).startsWith("application/vnd.google-apps.")
}

export function normalizeContentType(contentType: string | null | undefined): string {
  return (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? ""
}
