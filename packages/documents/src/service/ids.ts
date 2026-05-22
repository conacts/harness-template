export function createDocumentId(): string {
  return `doc_${crypto.randomUUID()}`
}

export function createDocumentVersionId(): string {
  return `docver_${crypto.randomUUID()}`
}

export function createDocumentParseRunId(): string {
  return `docparse_${crypto.randomUUID()}`
}

export function createDocumentChunkId(): string {
  return `docchunk_${crypto.randomUUID()}`
}

export function createDocumentSourceSpanId(): string {
  return `docspan_${crypto.randomUUID()}`
}
