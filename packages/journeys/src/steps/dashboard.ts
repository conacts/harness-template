import { Effect } from "effect"

import type { JourneyApiClient } from "../api-client.js"
import {
  decodeRecordEffect,
  readNumberFieldEffect,
  readRecordArrayFieldEffect,
  readRecordFieldEffect,
  readStringFieldEffect,
} from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type DashboardJourneyStep = {
  readonly activityActions: readonly string[]
  readonly organizationId: string
  readonly setupState: string
  readonly workspaceIds: readonly string[]
  readonly workspaceTotal: number
}

export async function getDashboardStep(api: JourneyApiClient): Promise<DashboardJourneyStep> {
  return Effect.runPromise(parseDashboardEffect(await api.getDashboard()))
}

function parseDashboardEffect(
  value: unknown
): Effect.Effect<DashboardJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const dashboard = yield* decodeRecordEffect(value, "getDashboard response")
    const workspaces = yield* readRecordFieldEffect(dashboard, "workspaces", "dashboard")
    const recentWorkspaces = yield* readRecordArrayFieldEffect(workspaces, "recent", "workspaces")
    const recentActivity = yield* readRecordArrayFieldEffect(
      dashboard,
      "recentActivity",
      "dashboard"
    )

    return {
      activityActions: yield* Effect.all(
        recentActivity.map((event) => readStringFieldEffect(event, "action", "activity"))
      ),
      organizationId: yield* readStringFieldEffect(dashboard, "organizationId", "dashboard"),
      setupState: yield* readStringFieldEffect(dashboard, "setupState", "dashboard"),
      workspaceIds: yield* Effect.all(
        recentWorkspaces.map((workspace) => readStringFieldEffect(workspace, "id", "workspace"))
      ),
      workspaceTotal: yield* readNumberFieldEffect(workspaces, "total", "workspaces"),
    }
  })
}
