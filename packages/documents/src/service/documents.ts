import { Effect } from "effect"

import { recordDocumentCreatedAuditEffect } from "../audit/index.js"
import {
  defaultDocumentListLimit,
  maxDocumentListLimit,
  type DocumentsServiceDependencies,
} from "./dependencies.js"
import { getDocumentRecordEffect } from "./lookups.js"
import type {
  CreateDocumentInput,
  DocumentsService,
  GetDocumentInput,
  ListDocumentsInput,
} from "./types.js"
import {
  normalizeCreateDocumentInputEffect,
  normalizeLimitEffect,
  normalizeRequiredTextEffect,
} from "./validation.js"

export function createDocumentOperations(
  dependencies: DocumentsServiceDependencies
): Pick<DocumentsService, "createDocumentEffect" | "getDocumentEffect" | "listDocumentsEffect"> {
  const createDocumentEffect = Effect.fn("documents.service.createDocument")(function* (
    input: CreateDocumentInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const recordInput = yield* normalizeCreateDocumentInputEffect({
      createDocumentId: dependencies.createDocumentId,
      input,
      now: dependencies.now,
    })
    const document = yield* repository.createDocumentEffect(recordInput)

    yield* recordDocumentCreatedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      context: input.context,
      document,
    })

    return document
  })

  const getDocumentEffect = Effect.fn("documents.service.getDocument")(function* (
    input: GetDocumentInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getDocumentRecordEffect(repository, input)
  })

  const listDocumentsEffect = Effect.fn("documents.service.listDocuments")(function* (
    input: ListDocumentsInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const limit = yield* normalizeLimitEffect({
      defaultLimit: defaultDocumentListLimit,
      field: "limit",
      maxLimit: maxDocumentListLimit,
      value: input.limit,
    })

    return yield* repository.listDocumentsEffect({
      limit,
      organizationId,
    })
  })

  return {
    createDocumentEffect,
    getDocumentEffect,
    listDocumentsEffect,
  }
}
