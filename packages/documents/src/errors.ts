import { Schema } from "effect"

import type { AccessError } from "@repo/access"

export class DocumentsAuditRecordError extends Schema.TaggedErrorClass<DocumentsAuditRecordError>()(
  "DocumentsAuditRecordError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Documents audit event recording failed.",
    })
  }
}

export class DocumentsInputError extends Schema.TaggedErrorClass<DocumentsInputError>()(
  "DocumentsInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {}

export class DocumentsNotFoundError extends Schema.TaggedErrorClass<DocumentsNotFoundError>()(
  "DocumentsNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.Literals([
      "document",
      "document_chunk",
      "document_parse_run",
      "document_source_span",
      "document_version",
    ]),
  }
) {
  constructor(args: {
    readonly resourceId: string
    readonly resourceType:
      | "document"
      | "document_chunk"
      | "document_parse_run"
      | "document_source_span"
      | "document_version"
  }) {
    super({
      ...args,
      message: `Documents ${args.resourceType} was not found.`,
    })
  }
}

export class DocumentsParseRunStateError extends Schema.TaggedErrorClass<DocumentsParseRunStateError>()(
  "DocumentsParseRunStateError",
  {
    message: Schema.String,
    parseRunId: Schema.String,
    status: Schema.String,
    transition: Schema.String,
  }
) {
  constructor(args: {
    readonly parseRunId: string
    readonly status: string
    readonly transition: string
  }) {
    super({
      ...args,
      message: `Document parse run ${args.parseRunId} cannot transition from ${args.status} using ${args.transition}.`,
    })
  }
}

export class DocumentsVersionStateError extends Schema.TaggedErrorClass<DocumentsVersionStateError>()(
  "DocumentsVersionStateError",
  {
    documentVersionId: Schema.String,
    message: Schema.String,
    status: Schema.String,
    transition: Schema.String,
  }
) {
  constructor(args: {
    readonly documentVersionId: string
    readonly status: string
    readonly transition: string
  }) {
    super({
      ...args,
      message: `Document version ${args.documentVersionId} cannot transition from ${args.status} using ${args.transition}.`,
    })
  }
}

export class DocumentsParseResultError extends Schema.TaggedErrorClass<DocumentsParseResultError>()(
  "DocumentsParseResultError",
  {
    field: Schema.String,
    message: Schema.String,
    parserType: Schema.String,
  }
) {}

export class DocumentsParserError extends Schema.TaggedErrorClass<DocumentsParserError>()(
  "DocumentsParserError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    parserType: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly parserType: string }) {
    super({
      ...args,
      message: `Documents parser failed: ${args.parserType}.`,
    })
  }
}

export class DocumentsRepositoryError extends Schema.TaggedErrorClass<DocumentsRepositoryError>()(
  "DocumentsRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Documents repository operation failed: ${args.operation}.`,
    })
  }
}

export class DocumentsStorageObjectError extends Schema.TaggedErrorClass<DocumentsStorageObjectError>()(
  "DocumentsStorageObjectError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
    storageObjectId: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly storageObjectId: string
  }) {
    super({
      ...args,
      message: `Documents storage object operation failed: ${args.operation}.`,
    })
  }
}

export type DocumentsServiceError =
  | AccessError
  | DocumentsAuditRecordError
  | DocumentsInputError
  | DocumentsNotFoundError
  | DocumentsParseResultError
  | DocumentsParseRunStateError
  | DocumentsParserError
  | DocumentsRepositoryError
  | DocumentsStorageObjectError
  | DocumentsVersionStateError
