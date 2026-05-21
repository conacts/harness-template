export const documentSourceTypes = [
  "upload",
  "pasted_text",
  "fixture",
  "connector",
  "generated",
] as const

export type DocumentSourceType = (typeof documentSourceTypes)[number]

export const documentStatuses = ["active", "archived", "deleted"] as const

export type DocumentStatus = (typeof documentStatuses)[number]

export const documentVersionStatuses = ["pending", "available", "failed", "deleted"] as const

export type DocumentVersionStatus = (typeof documentVersionStatuses)[number]

export const documentParseRunStatuses = ["pending", "running", "completed", "failed"] as const

export type DocumentParseRunStatus = (typeof documentParseRunStatuses)[number]

export const documentSourceSpanKinds = [
  "text_offset",
  "page",
  "row",
  "cell",
  "bounding_box",
] as const

export type DocumentSourceSpanKind = (typeof documentSourceSpanKinds)[number]
