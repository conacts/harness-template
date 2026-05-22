import { Effect } from "effect"

import { JourneyAssertionError, type JourneyError } from "../errors.js"
import { listAuditActionsForOrganizationStep } from "../steps/audit.js"
import { runJourneyStepEffect } from "./effect.js"

export type ExpectAuditActionsFlowInput = {
  readonly expectedActions: readonly string[]
  readonly organizationId: string
}

export type ExpectAuditActionsFlowResult = {
  readonly actions: readonly string[]
  readonly expectedActions: readonly string[]
}

export type ExpectAuditActionsFlow = (
  input: ExpectAuditActionsFlowInput
) => Effect.Effect<ExpectAuditActionsFlowResult, JourneyError>

export const expectAuditActionsFlow: ExpectAuditActionsFlow = Effect.fn(
  "journeys.flows.expectAuditActions"
)(function* (input: ExpectAuditActionsFlowInput) {
  const actions = yield* runJourneyStepEffect("list audit actions", () =>
    listAuditActionsForOrganizationStep(input.organizationId)
  )
  const missingActions = input.expectedActions.filter((action) => !actions.includes(action))

  if (missingActions.length > 0) {
    return yield* Effect.fail(
      new JourneyAssertionError({
        actual: actions,
        expectation: `audit actions include ${missingActions.join(", ")}`,
        label: "audit actions",
      })
    )
  }

  return {
    actions,
    expectedActions: input.expectedActions,
  }
})
