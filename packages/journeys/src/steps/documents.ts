import { Effect } from "effect"

import type {
  CreateDocumentRequest,
  CreateTextDocumentVersionRequest,
  DocumentChunkListQuery,
  JourneyApiClient,
  ParseTextDocumentVersionRequest,
} from "../api-client.js"
import {
  decodeRecordEffect,
  readNumberFieldEffect,
  readRecordArrayFieldEffect,
  readRecordFieldEffect,
  readStringFieldEffect,
  type JsonRecord,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type DocumentJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly title: string
}

export type DocumentVersionJourneyStep = {
  readonly documentId: string
  readonly id: string
  readonly organizationId: string
}

export type DocumentParseRunJourneyStep = {
  readonly documentId: string
  readonly documentVersionId: string
  readonly id: string
  readonly status: string
}

export type DocumentChunkJourneyStep = {
  readonly contentText: string
  readonly documentId: string
  readonly documentVersionId: string
  readonly id: string
  readonly organizationId: string
}

export type DocumentSourceSpanJourneyStep = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentVersionId: string
  readonly id: string
  readonly organizationId: string
}

export type ParsedTextDocumentJourneyStep = {
  readonly chunks: DocumentChunkJourneyStep[]
  readonly parseRun: DocumentParseRunJourneyStep
  readonly sourceSpans: DocumentSourceSpanJourneyStep[]
}

export type DocumentChunkListJourneyStep = {
  readonly chunks: DocumentChunkJourneyStep[]
  readonly total: number
}

export async function createDocumentStep(
  api: JourneyApiClient,
  input: CreateDocumentRequest
): Promise<DocumentJourneyStep> {
  const document = await api.createDocument(input)

  return Effect.runPromise(parseDocumentEffect(document, "createDocument response"))
}

export async function createTextDocumentVersionStep(
  api: JourneyApiClient,
  input: {
    readonly documentId: string
    readonly values: CreateTextDocumentVersionRequest
  }
): Promise<DocumentVersionJourneyStep> {
  const version = await api.createTextDocumentVersion(
    {
      documentId: input.documentId,
    },
    input.values
  )

  return Effect.runPromise(
    parseDocumentVersionEffect(version, "createTextDocumentVersion response")
  )
}

export async function parseTextDocumentVersionStep(
  api: JourneyApiClient,
  input: {
    readonly documentVersionId: string
    readonly values: ParseTextDocumentVersionRequest
  }
): Promise<ParsedTextDocumentJourneyStep> {
  const parsed = await api.parseTextDocumentVersion(
    {
      documentVersionId: input.documentVersionId,
    },
    input.values
  )

  return Effect.runPromise(parseTextDocumentVersionEffect(parsed))
}

export async function listDocumentVersionChunksStep(
  api: JourneyApiClient,
  input: {
    readonly documentVersionId: string
    readonly query: DocumentChunkListQuery
  }
): Promise<DocumentChunkListJourneyStep> {
  const response = await api.listDocumentVersionChunks(
    {
      documentVersionId: input.documentVersionId,
    },
    input.query
  )

  return Effect.runPromise(parseDocumentChunkListEffect(response))
}

function parseDocumentEffect(
  value: unknown,
  label: string
): Effect.Effect<DocumentJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const document = yield* decodeRecordEffect(value, label)

    return {
      id: yield* readStringFieldEffect(document, "id", "document"),
      organizationId: yield* readStringFieldEffect(document, "organizationId", "document"),
      title: yield* readStringFieldEffect(document, "title", "document"),
    }
  })
}

function parseDocumentVersionEffect(
  value: unknown,
  label: string
): Effect.Effect<DocumentVersionJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const version = yield* decodeRecordEffect(value, label)

    return {
      documentId: yield* readStringFieldEffect(version, "documentId", "documentVersion"),
      id: yield* readStringFieldEffect(version, "id", "documentVersion"),
      organizationId: yield* readStringFieldEffect(version, "organizationId", "documentVersion"),
    }
  })
}

function parseTextDocumentVersionEffect(
  value: unknown
): Effect.Effect<ParsedTextDocumentJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "parseTextDocumentVersion response")
    const chunkRecords = yield* readRecordArrayFieldEffect(response, "chunks", "parsedDocument")
    const sourceSpanRecords = yield* readRecordArrayFieldEffect(
      response,
      "sourceSpans",
      "parsedDocument"
    )

    return {
      chunks: yield* Effect.all(
        chunkRecords.map((chunk) => parseDocumentChunkEffect(chunk, "parsedDocument.chunk"))
      ),
      parseRun: yield* parseDocumentParseRunEffect(
        yield* readRecordFieldEffect(response, "parseRun", "parsedDocument"),
        "parsedDocument.parseRun"
      ),
      sourceSpans: yield* Effect.all(
        sourceSpanRecords.map((span) =>
          parseDocumentSourceSpanEffect(span, "parsedDocument.sourceSpan")
        )
      ),
    }
  })
}

function parseDocumentChunkListEffect(
  value: unknown
): Effect.Effect<DocumentChunkListJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const response = yield* decodeRecordEffect(value, "listDocumentVersionChunks response")
    const chunkRecords = yield* readRecordArrayFieldEffect(response, "chunks", "documentChunks")

    return {
      chunks: yield* Effect.all(
        chunkRecords.map((chunk) => parseDocumentChunkEffect(chunk, "documentChunks.chunk"))
      ),
      total: yield* readNumberFieldEffect(response, "total", "documentChunks"),
    }
  })
}

function parseDocumentParseRunEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<DocumentParseRunJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      documentId: yield* readStringFieldEffect(record, "documentId", label),
      documentVersionId: yield* readStringFieldEffect(record, "documentVersionId", label),
      id: yield* readStringFieldEffect(record, "id", label),
      status: yield* readStringFieldEffect(record, "status", label),
    }
  })
}

function parseDocumentChunkEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<DocumentChunkJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      contentText: yield* readStringFieldEffect(record, "contentText", label),
      documentId: yield* readStringFieldEffect(record, "documentId", label),
      documentVersionId: yield* readStringFieldEffect(record, "documentVersionId", label),
      id: yield* readStringFieldEffect(record, "id", label),
      organizationId: yield* readStringFieldEffect(record, "organizationId", label),
    }
  })
}

function parseDocumentSourceSpanEffect(
  record: JsonRecord,
  label: string
): Effect.Effect<DocumentSourceSpanJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      documentChunkId: yield* readStringFieldEffect(record, "documentChunkId", label),
      documentId: yield* readStringFieldEffect(record, "documentId", label),
      documentVersionId: yield* readStringFieldEffect(record, "documentVersionId", label),
      id: yield* readStringFieldEffect(record, "id", label),
      organizationId: yield* readStringFieldEffect(record, "organizationId", label),
    }
  })
}
