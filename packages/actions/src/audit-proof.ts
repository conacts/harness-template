import { Effect } from "effect"

import type { ActionDefinition } from "./action.js"
import { ActionAuditProofError } from "./errors.js"
import { defineActionRegistry } from "./registry.js"
import type { ActionAuditExpectation, ActionAuditProofTest } from "./vocabulary.js"

export const actionAuditProofStatuses = [
  "rollback-proven",
  "unit-only",
  "missing-proof",
  "exception",
] as const

export type ActionAuditProofStatus = (typeof actionAuditProofStatuses)[number]

export type ActionAuditProofReportEntry = {
  readonly actionId: string
  readonly auditAction: string
  readonly auditRecorderPaths: readonly string[]
  readonly exceptionReason: string | null
  readonly outcomes: readonly string[]
  readonly owner: string
  readonly resourceType: string | null
  readonly servicePaths: readonly string[]
  readonly status: ActionAuditProofStatus
  readonly tests: readonly ActionAuditProofTest[]
}

export type ActionAuditProofReport = {
  readonly entries: readonly ActionAuditProofReportEntry[]
  readonly schemaVersion: 1
  readonly summary: {
    readonly actionsWithExpectations: number
    readonly exceptions: number
    readonly expectations: number
    readonly missingProof: number
    readonly rollbackProven: number
    readonly unitOnly: number
  }
}

export type CreateActionAuditProofReportInput = {
  readonly actions: readonly ActionDefinition[]
  readonly availablePaths: readonly string[]
}

export const createActionAuditProofReportEffect = Effect.fn("actions.auditProof.createReport")(
  function* (input: CreateActionAuditProofReportInput) {
    const registry = yield* defineActionRegistry({ actions: input.actions })
    const actions = yield* registry.listActionsEffect()
    const availablePaths = new Set(input.availablePaths)
    const entries: ActionAuditProofReportEntry[] = []
    const actionIdsWithExpectations = new Set<string>()

    for (const action of actions) {
      if (action.auditExpectations.length > 0) {
        actionIdsWithExpectations.add(action.id)
      }

      for (const expectation of action.auditExpectations) {
        yield* validateEvidencePathsEffect({
          actionId: action.id,
          availablePaths,
          expectation,
        })
        entries.push(createReportEntry(action, expectation))
      }
    }

    return {
      entries,
      schemaVersion: 1,
      summary: {
        actionsWithExpectations: actionIdsWithExpectations.size,
        exceptions: countStatus(entries, "exception"),
        expectations: entries.length,
        missingProof: countStatus(entries, "missing-proof"),
        rollbackProven: countStatus(entries, "rollback-proven"),
        unitOnly: countStatus(entries, "unit-only"),
      },
    } satisfies ActionAuditProofReport
  }
)

function createReportEntry(
  action: ActionDefinition,
  expectation: ActionAuditExpectation
): ActionAuditProofReportEntry {
  const proof = expectation.proof

  return {
    actionId: action.id,
    auditAction: expectation.action,
    auditRecorderPaths: proof?.auditRecorderPaths ?? [],
    exceptionReason: proof?.exceptionReason ?? null,
    outcomes: expectation.outcomes ?? [],
    owner: action.owner,
    resourceType: expectation.resourceType ?? null,
    servicePaths: proof?.servicePaths ?? [],
    status: classifyProofStatus(expectation),
    tests: proof?.tests ?? [],
  }
}

function classifyProofStatus(expectation: ActionAuditExpectation): ActionAuditProofStatus {
  const proof = expectation.proof

  if (proof?.exceptionReason !== undefined) {
    return "exception"
  }

  if (proof?.tests.some((test) => test.kind === "rollback") === true) {
    return "rollback-proven"
  }

  if (proof?.tests.some((test) => test.kind === "unit") === true) {
    return "unit-only"
  }

  return "missing-proof"
}

const validateEvidencePathsEffect = Effect.fn("actions.auditProof.validateEvidencePaths")(
  function* (input: {
    readonly actionId: string
    readonly availablePaths: ReadonlySet<string>
    readonly expectation: ActionAuditExpectation
  }) {
    const proof = input.expectation.proof

    if (proof === undefined) {
      return
    }

    const paths = [
      ...proof.auditRecorderPaths,
      ...proof.servicePaths,
      ...proof.tests.map((test) => test.path),
    ]

    for (const filePath of paths) {
      if (input.availablePaths.has(filePath)) {
        continue
      }

      return yield* Effect.fail(
        new ActionAuditProofError({
          actionId: input.actionId,
          auditAction: input.expectation.action,
          filePath,
          reason: "Evidence path does not exist in the repository source inventory.",
        })
      )
    }
  }
)

function countStatus(
  entries: readonly ActionAuditProofReportEntry[],
  status: ActionAuditProofStatus
): number {
  return entries.filter((entry) => entry.status === status).length
}
