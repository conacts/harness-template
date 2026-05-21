import type {
  CreateDocumentChunkRecordInput,
  CreateDocumentParseRunRecordInput,
  CreateDocumentRecordInput,
  CreateDocumentSourceSpanRecordInput,
  CreateDocumentVersionRecordInput,
} from "../../repository.js"

export function buildCreateDocumentRecordInput(
  overrides: Partial<CreateDocumentRecordInput> = {}
): CreateDocumentRecordInput {
  return {
    id: "doc_documents_test",
    organizationId: "org_documents_test",
    sourceType: "fixture",
    title: "Documents Test",
    ...overrides,
  }
}

export function buildCreateDocumentVersionRecordInput(
  overrides: Partial<CreateDocumentVersionRecordInput> = {}
): CreateDocumentVersionRecordInput {
  return {
    contentType: "text/plain",
    documentId: "doc_documents_test",
    id: "docver_documents_test",
    organizationId: "org_documents_test",
    sourceType: "fixture",
    versionNumber: 1,
    ...overrides,
  }
}

export function buildCreateDocumentParseRunRecordInput(
  overrides: Partial<CreateDocumentParseRunRecordInput> = {}
): CreateDocumentParseRunRecordInput {
  return {
    documentId: "doc_documents_test",
    documentVersionId: "docver_documents_test",
    id: "docparse_documents_test",
    organizationId: "org_documents_test",
    parserType: "plain_text",
    ...overrides,
  }
}

export function buildCreateDocumentChunkRecordInput(
  overrides: Partial<CreateDocumentChunkRecordInput> = {}
): CreateDocumentChunkRecordInput {
  return {
    chunkIndex: 0,
    contentText: "Documents test chunk.",
    documentId: "doc_documents_test",
    documentParseRunId: "docparse_documents_test",
    documentVersionId: "docver_documents_test",
    id: "docchunk_documents_test",
    organizationId: "org_documents_test",
    ...overrides,
  }
}

export function buildCreateDocumentSourceSpanRecordInput(
  overrides: Partial<CreateDocumentSourceSpanRecordInput> = {}
): CreateDocumentSourceSpanRecordInput {
  return {
    documentChunkId: "docchunk_documents_test",
    documentId: "doc_documents_test",
    documentVersionId: "docver_documents_test",
    endOffset: 21,
    id: "docspan_documents_test",
    organizationId: "org_documents_test",
    spanKind: "text_offset",
    startOffset: 0,
    ...overrides,
  }
}
