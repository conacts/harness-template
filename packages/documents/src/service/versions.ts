import { Effect } from "effect"

import { recordDocumentVersionCreatedAuditEffect } from "../audit/index.js"
import type { DocumentsServiceDependencies } from "./dependencies.js"
import { getDocumentRecordEffect, getDocumentVersionRecordEffect } from "./lookups.js"
import type {
  CreateDocumentVersionInput,
  DocumentsService,
  GetDocumentVersionInput,
} from "./types.js"
import { normalizeCreateDocumentVersionInputEffect } from "./validation.js"

export function createDocumentVersionOperations(
  dependencies: DocumentsServiceDependencies
): Pick<DocumentsService, "createDocumentVersionEffect" | "getDocumentVersionEffect"> {
  const createDocumentVersionEffect = Effect.fn("documents.service.createVersion")(function* (
    input: CreateDocumentVersionInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const document = yield* getDocumentRecordEffect(repository, {
      documentId: input.documentId,
      organizationId: input.organizationId,
    })
    const recordInput = yield* normalizeCreateDocumentVersionInputEffect({
      createVersionId: dependencies.createVersionId,
      input: {
        ...input,
        documentId: document.id,
        organizationId: document.organizationId,
      },
      now: dependencies.now,
    })
    const version = yield* repository.createNextDocumentVersionEffect(recordInput)

    yield* recordDocumentVersionCreatedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      context: input.context,
      version,
    })

    return version
  })

  const getDocumentVersionEffect = Effect.fn("documents.service.getVersion")(function* (
    input: GetDocumentVersionInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getDocumentVersionRecordEffect(repository, input)
  })

  return {
    createDocumentVersionEffect,
    getDocumentVersionEffect,
  }
}
