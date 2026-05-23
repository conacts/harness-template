import { Effect } from "effect"

import { DocumentsParseRunStateError, DocumentsVersionStateError } from "../errors.js"
import type { DocumentParseRunRecord, DocumentVersionRecord } from "../repository.js"

export const assertParseRunCanTransitionEffect = Effect.fn(
  "documents.service.assertParseRunTransition"
)(function* (parseRun: DocumentParseRunRecord, transition: string) {
  if (parseRun.status === "completed" || parseRun.status === "failed") {
    return yield* Effect.fail(
      new DocumentsParseRunStateError({
        parseRunId: parseRun.id,
        status: parseRun.status,
        transition,
      })
    )
  }
})

export const assertDocumentVersionAvailableEffect = Effect.fn(
  "documents.service.assertDocumentVersionAvailable"
)(function* (version: DocumentVersionRecord, transition: string) {
  if (version.status !== "available") {
    return yield* Effect.fail(
      new DocumentsVersionStateError({
        documentVersionId: version.id,
        status: version.status,
        transition,
      })
    )
  }
})
