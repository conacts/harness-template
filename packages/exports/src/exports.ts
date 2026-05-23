export const exportArtifactFormats = ["json", "markdown"] as const

export type ExportArtifactFormat = (typeof exportArtifactFormats)[number]

export const exportArtifactStatuses = ["pending", "completed", "failed"] as const

export type ExportArtifactStatus = (typeof exportArtifactStatuses)[number]

export const exportArtifactTableName = "export_artifact"

export function getExportArtifactFileExtension(format: ExportArtifactFormat): string {
  switch (format) {
    case "json":
      return "json"
    case "markdown":
      return "md"
  }
}

export function getExportArtifactMimeType(format: ExportArtifactFormat): string {
  switch (format) {
    case "json":
      return "application/json"
    case "markdown":
      return "text/markdown"
  }
}
