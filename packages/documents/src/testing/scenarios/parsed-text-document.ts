import { Effect } from "effect"

import type {
  DocumentChunkRecord,
  DocumentParseRunRecord,
  DocumentRecord,
  DocumentsRepository,
  DocumentSourceSpanRecord,
  DocumentVersionRecord,
} from "../../repository.js"
import {
  buildCreateDocumentChunkRecordInput,
  buildCreateDocumentParseRunRecordInput,
  buildCreateDocumentRecordInput,
  buildCreateDocumentSourceSpanRecordInput,
  buildCreateDocumentVersionRecordInput,
} from "../factories/index.js"
import { createMemoryDocumentsRepository } from "../repository.js"
import type { DocumentScenarioCleanupHint, DocumentScenarioResourceReference } from "../types.js"
import { documentsTestDate } from "../types.js"

export type ParsedTextDocumentScenarioChunkInput = {
  readonly contentHash?: string | null
  readonly contentText: string
  readonly id?: string
  readonly sourceSpanId?: string
  readonly tokenCount?: number | null
}

export type CreateParsedTextDocumentScenarioOptions = {
  readonly chunks?: readonly ParsedTextDocumentScenarioChunkInput[]
  readonly documentId?: string
  readonly organizationId?: string
  readonly parseRunId?: string
  readonly repository?: DocumentsRepository
  readonly storageObjectId?: string
  readonly title?: string
  readonly versionId?: string
}

export type ParsedTextDocumentScenario = {
  readonly chunks: readonly DocumentChunkRecord[]
  readonly cleanupHints: readonly DocumentScenarioCleanupHint[]
  readonly document: DocumentRecord
  readonly organizationId: string
  readonly parseRun: DocumentParseRunRecord
  readonly repository: DocumentsRepository
  readonly resources: readonly DocumentScenarioResourceReference[]
  readonly sourceSpans: readonly DocumentSourceSpanRecord[]
  readonly version: DocumentVersionRecord
}

const defaultParsedTextChunks = [
  {
    contentHash: "sha256:documents-scenario-chunk-0",
    contentText: "Encryption is enabled for customer data at rest.",
    id: "docchunk_documents_scenario_1",
    sourceSpanId: "docspan_documents_scenario_1",
    tokenCount: 9,
  },
] satisfies readonly ParsedTextDocumentScenarioChunkInput[]

export const createParsedTextDocumentScenarioEffect = Effect.fn(
  "documents.testing.scenarios.createParsedTextDocument"
)(function* (options: CreateParsedTextDocumentScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_documents_scenario"
  const documentId = options.documentId ?? "doc_documents_scenario"
  const versionId = options.versionId ?? "docver_documents_scenario"
  const parseRunId = options.parseRunId ?? "docparse_documents_scenario"
  const repository = options.repository ?? createMemoryDocumentsRepository()
  const scenarioChunks = options.chunks ?? defaultParsedTextChunks

  const document = yield* repository.createDocumentEffect(
    buildCreateDocumentRecordInput({
      id: documentId,
      organizationId,
      sourceType: "upload",
      title: options.title ?? "Security Policy",
    })
  )
  const version = yield* repository.createDocumentVersionEffect(
    buildCreateDocumentVersionRecordInput({
      byteSize: 128,
      checksumSha256: "sha256:documents-scenario-version",
      contentType: "text/plain",
      documentId: document.id,
      id: versionId,
      organizationId,
      originalFilename: "security-policy.txt",
      sourceType: "upload",
      status: "available",
      storageObjectId: options.storageObjectId ?? "obj_documents_scenario",
    })
  )
  const parseRun = yield* repository.createDocumentParseRunEffect(
    buildCreateDocumentParseRunRecordInput({
      chunkCount: scenarioChunks.length,
      completedAt: documentsTestDate,
      documentId: document.id,
      documentVersionId: version.id,
      id: parseRunId,
      organizationId,
      parserType: "plain_text",
      startedAt: documentsTestDate,
      status: "completed",
    })
  )
  const chunks: DocumentChunkRecord[] = []
  const sourceSpans: DocumentSourceSpanRecord[] = []

  for (const [index, chunk] of scenarioChunks.entries()) {
    const chunkRecord = yield* repository.createDocumentChunkEffect(
      buildCreateDocumentChunkRecordInput({
        chunkIndex: index,
        contentHash: chunk.contentHash,
        contentText: chunk.contentText,
        documentId: document.id,
        documentParseRunId: parseRun.id,
        documentVersionId: version.id,
        id: chunk.id ?? `docchunk_documents_scenario_${index + 1}`,
        organizationId,
        tokenCount: chunk.tokenCount,
      })
    )
    const sourceSpanRecord = yield* repository.createDocumentSourceSpanEffect(
      buildCreateDocumentSourceSpanRecordInput({
        documentChunkId: chunkRecord.id,
        documentId: document.id,
        documentVersionId: version.id,
        endOffset: chunk.contentText.length,
        id: chunk.sourceSpanId ?? `docspan_documents_scenario_${index + 1}`,
        organizationId,
        spanKind: "text_offset",
        startOffset: 0,
      })
    )

    chunks.push(chunkRecord)
    sourceSpans.push(sourceSpanRecord)
  }

  return {
    chunks,
    cleanupHints: createParsedTextDocumentCleanupHints({
      chunks,
      document,
      parseRun,
      sourceSpans,
      version,
    }),
    document,
    organizationId,
    parseRun,
    repository,
    resources: createParsedTextDocumentResources({
      chunks,
      document,
      parseRun,
      sourceSpans,
      version,
    }),
    sourceSpans,
    version,
  } satisfies ParsedTextDocumentScenario
})

function createParsedTextDocumentResources(input: {
  readonly chunks: readonly DocumentChunkRecord[]
  readonly document: DocumentRecord
  readonly parseRun: DocumentParseRunRecord
  readonly sourceSpans: readonly DocumentSourceSpanRecord[]
  readonly version: DocumentVersionRecord
}): readonly DocumentScenarioResourceReference[] {
  return [
    scenarioResource("document", input.document.id, input.document.title),
    scenarioResource("document_version", input.version.id),
    scenarioResource("document_parse_run", input.parseRun.id),
    ...input.chunks.map((chunk) => scenarioResource("document_chunk", chunk.id)),
    ...input.sourceSpans.map((sourceSpan) =>
      scenarioResource("document_source_span", sourceSpan.id)
    ),
  ]
}

function createParsedTextDocumentCleanupHints(input: {
  readonly chunks: readonly DocumentChunkRecord[]
  readonly document: DocumentRecord
  readonly parseRun: DocumentParseRunRecord
  readonly sourceSpans: readonly DocumentSourceSpanRecord[]
  readonly version: DocumentVersionRecord
}): readonly DocumentScenarioCleanupHint[] {
  return [
    ...input.sourceSpans.map((sourceSpan, index) =>
      scenarioCleanupHint(10 + index, "delete", "document_source_span", sourceSpan.id)
    ),
    ...input.chunks.map((chunk, index) =>
      scenarioCleanupHint(100 + index, "delete", "document_chunk", chunk.id)
    ),
    scenarioCleanupHint(200, "delete", "document_parse_run", input.parseRun.id),
    scenarioCleanupHint(300, "delete", "document_version", input.version.id),
    scenarioCleanupHint(400, "delete", "document", input.document.id),
  ]
}

function scenarioResource(
  resourceType: string,
  resourceId: string,
  label?: string | null
): DocumentScenarioResourceReference {
  return {
    label: label ?? null,
    resourceId,
    resourceType,
  }
}

function scenarioCleanupHint(
  order: number,
  operation: DocumentScenarioCleanupHint["operation"],
  resourceType: string,
  resourceId: string
): DocumentScenarioCleanupHint {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}
