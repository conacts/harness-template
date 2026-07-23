import { QueryBuilder } from "drizzle-orm/pg-core"
import { describe, expect, it } from "vitest"

import {
  createDocumentCitationSourceQuery,
  type DocumentsCitationSourceDatabase,
} from "./citation-source.js"

describe("Documents citation-source query", () => {
  it("projects only stable relationship keys for a chunk citation", () => {
    const query = createDocumentCitationSourceQuery(createQueryBuilder(), {
      documentChunkId: "docchunk_123",
      documentId: "doc_123",
      documentVersionId: "docver_123",
      organizationId: "org_123",
    }).toSQL()

    expect(query.params).toEqual(["docchunk_123", "doc_123", "docver_123", "org_123", 1])
    expect(query.sql).toContain(
      'select "document_chunk"."id", "document_chunk"."document_id", "document_source_span"."id", "document_chunk"."document_version_id", "document_chunk"."organization_id"'
    )
    expect(query.sql).toContain('left join "document_source_span" on false')
    expect(query.sql).toContain('"document_source_span"."id" is null')
    expectForbiddenTargetContentToBeAbsent(query.sql)
  })

  it("requires the complete source-span parent chain without projecting target content", () => {
    const query = createDocumentCitationSourceQuery(createQueryBuilder(), {
      documentChunkId: "docchunk_123",
      documentId: "doc_123",
      documentSourceSpanId: "docspan_123",
      documentVersionId: "docver_123",
      organizationId: "org_123",
    }).toSQL()

    expect(query.params).toEqual([
      "docspan_123",
      "docchunk_123",
      "doc_123",
      "docver_123",
      "org_123",
      1,
    ])
    expect(query.sql).toContain(
      '"document_source_span"."document_chunk_id" = "document_chunk"."id"'
    )
    expect(query.sql).toContain(
      '"document_source_span"."document_id" = "document_chunk"."document_id"'
    )
    expect(query.sql).toContain(
      '"document_source_span"."document_version_id" = "document_chunk"."document_version_id"'
    )
    expect(query.sql).toContain(
      '"document_source_span"."organization_id" = "document_chunk"."organization_id"'
    )
    expect(query.sql).toContain('"document_source_span"."id" is not null')
    expectForbiddenTargetContentToBeAbsent(query.sql)
  })
})

function createQueryBuilder(): DocumentsCitationSourceDatabase {
  return new QueryBuilder() as unknown as DocumentsCitationSourceDatabase
}

function expectForbiddenTargetContentToBeAbsent(sql: string) {
  for (const column of [
    "content_text",
    "content_hash",
    "token_count",
    "document_parse_run_id",
    "start_offset",
    "end_offset",
    "page_number",
    "span_kind",
  ]) {
    expect(sql).not.toContain(column)
  }
}
