import { Effect } from "effect"

import { DocumentsParseRunStateError } from "../errors.js"
import type { DocumentParseRunRecord } from "../repository.js"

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
