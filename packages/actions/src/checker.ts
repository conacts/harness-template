import { Effect } from "effect"

import { defineActionRegistry } from "./registry.js"
import type { ActionDefinition } from "./action.js"
import {
  checkActionCoverageEffect,
  type ActionCoverageCatalog,
  type ActionCoverageSummary,
} from "./coverage.js"

export type CheckActionManifestInput = {
  readonly actions: readonly ActionDefinition[]
  readonly coverageCatalog?: ActionCoverageCatalog
}

export type ActionManifestCheckReport = {
  readonly actionCount: number
  readonly actionIds: readonly string[]
  readonly coverage?: ActionCoverageSummary
}

export const checkActionManifestEffect = Effect.fn("actions.checker.checkManifest")(function* (
  input: CheckActionManifestInput
) {
  const registry = yield* defineActionRegistry({ actions: input.actions })
  const actions = yield* registry.listActionsEffect()
  const report = {
    actionCount: actions.length,
    actionIds: actions.map((action) => action.id),
  }

  if (input.coverageCatalog === undefined) {
    return report satisfies ActionManifestCheckReport
  }

  const coverage = yield* checkActionCoverageEffect({
    actions,
    catalog: input.coverageCatalog,
  })

  return {
    ...report,
    coverage,
  } satisfies ActionManifestCheckReport
})

export function checkActionManifest(
  input: CheckActionManifestInput
): Promise<ActionManifestCheckReport> {
  return Effect.runPromise(checkActionManifestEffect(input))
}

export function formatActionManifestCheckReport(report: ActionManifestCheckReport): string {
  const noun = report.actionCount === 1 ? "action" : "actions"
  const summary = `Action manifest check passed. ${report.actionCount} ${noun} validated.`

  if (report.actionIds.length === 0) {
    return `${summary}\n${formatOptionalCoverageSummary(report.coverage)}`
  }

  return `${summary}\n${report.actionIds.map((actionId) => `- ${actionId}`).join("\n")}\n${formatOptionalCoverageSummary(report.coverage)}`
}

function formatOptionalCoverageSummary(coverage: ActionCoverageSummary | undefined): string {
  if (coverage === undefined) {
    return ""
  }

  return [
    `Surface coverage: ${coverage.checkedSurfaceReferenceCount}/${coverage.surfaceReferenceCount} checked; ${coverage.uncheckedSurfaceReferenceCount} unchecked.`,
    `Journey coverage: ${coverage.checkedJourneyRequirementCount}/${coverage.journeyRequirementCount} checked; ${coverage.uncheckedJourneyRequirementCount} unchecked.`,
    `Required API coverage: ${coverage.checkedRequiredApiOperationCount}/${coverage.requiredApiOperationCount} checked.`,
    `Required CLI coverage: ${coverage.checkedRequiredCliCommandCount}/${coverage.requiredCliCommandCount} checked.`,
    formatIntentionalCliAbsences(coverage),
    `Required journey coverage: ${coverage.checkedRequiredJourneyCount}/${coverage.requiredJourneyCount} checked.`,
  ]
    .join("\n")
    .concat("\n")
}

function formatIntentionalCliAbsences(coverage: ActionCoverageSummary): string {
  const summary = `Intentional CLI absences: ${coverage.intentionalCliAbsences.length} checked.`

  if (coverage.intentionalCliAbsences.length === 0) {
    return summary
  }

  return `${summary}\n${coverage.intentionalCliAbsences
    .map((absence) => `- ${absence.owner}: ${absence.reason}`)
    .join("\n")}`
}
