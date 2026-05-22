import { Effect } from "effect"

import { defineActionRegistry } from "./registry.js"
import type { ActionDefinition } from "./action.js"

export type CheckActionManifestInput = {
  readonly actions: readonly ActionDefinition[]
}

export type ActionManifestCheckReport = {
  readonly actionCount: number
  readonly actionIds: readonly string[]
}

export const checkActionManifestEffect = Effect.fn("actions.checker.checkManifest")(function* (
  input: CheckActionManifestInput
) {
  const registry = yield* defineActionRegistry({ actions: input.actions })
  const actions = yield* registry.listActionsEffect()

  return {
    actionCount: actions.length,
    actionIds: actions.map((action) => action.id),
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
    return `${summary}\n`
  }

  return `${summary}\n${report.actionIds.map((actionId) => `- ${actionId}`).join("\n")}\n`
}
