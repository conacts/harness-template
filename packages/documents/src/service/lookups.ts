import { Effect } from "effect"

import { DocumentsNotFoundError } from "../errors.js"
import type { DocumentsRepository } from "../repository.js"
import type { GetDocumentInput, GetDocumentVersionInput } from "./types.js"
import { normalizeRequiredTextEffect } from "./validation.js"

export const getDocumentRecordEffect = Effect.fn("documents.service.getDocumentRecord")(function* (
  repository: DocumentsRepository,
  input: GetDocumentInput
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const documentId = yield* normalizeRequiredTextEffect("documentId", input.documentId)
  const record = yield* repository.getDocumentEffect({
    documentId,
    organizationId,
  })

  if (!record) {
    return yield* Effect.fail(
      new DocumentsNotFoundError({
        resourceId: documentId,
        resourceType: "document",
      })
    )
  }

  return record
})

export const getDocumentVersionRecordEffect = Effect.fn("documents.service.getVersionRecord")(
  function* (repository: DocumentsRepository, input: GetDocumentVersionInput) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const documentVersionId = yield* normalizeRequiredTextEffect(
      "documentVersionId",
      input.documentVersionId
    )
    const record = yield* repository.getDocumentVersionEffect({
      documentVersionId,
      organizationId,
    })

    if (!record) {
      return yield* Effect.fail(
        new DocumentsNotFoundError({
          resourceId: documentVersionId,
          resourceType: "document_version",
        })
      )
    }

    return record
  }
)

export const getDocumentParseRunRecordEffect = Effect.fn("documents.service.getParseRunRecord")(
  function* (
    repository: DocumentsRepository,
    input: {
      readonly organizationId: string
      readonly parseRunId: string
    }
  ) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const parseRunId = yield* normalizeRequiredTextEffect("parseRunId", input.parseRunId)
    const record = yield* repository.getDocumentParseRunEffect({
      organizationId,
      parseRunId,
    })

    if (!record) {
      return yield* Effect.fail(
        new DocumentsNotFoundError({
          resourceId: parseRunId,
          resourceType: "document_parse_run",
        })
      )
    }

    return record
  }
)
