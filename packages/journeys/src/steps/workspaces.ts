import type { CreateWorkspaceRequest, JourneyApiClient } from "../api-client.js"
import { Effect } from "effect"

import { decodeRecordEffect, readStringFieldEffect, type JsonRecord } from "../assertions.js"
import type { JourneyDecodeError } from "../errors.js"

export type WorkspaceJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly slug: string
}

export async function createWorkspaceStep(
  api: JourneyApiClient,
  input: CreateWorkspaceRequest
): Promise<WorkspaceJourneyStep> {
  const workspace = await api.createWorkspace(input)

  return Effect.runPromise(parseWorkspaceEffect(workspace))
}

function parseWorkspaceEffect(
  value: unknown
): Effect.Effect<WorkspaceJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    const workspace = yield* decodeRecordEffect(value, "createWorkspace response")

    return yield* decodeWorkspaceRecordEffect(workspace)
  })
}

function decodeWorkspaceRecordEffect(
  record: JsonRecord
): Effect.Effect<WorkspaceJourneyStep, JourneyDecodeError> {
  return Effect.gen(function* () {
    return {
      id: yield* readStringFieldEffect(record, "id", "workspace"),
      organizationId: yield* readStringFieldEffect(record, "organizationId", "workspace"),
      slug: yield* readStringFieldEffect(record, "slug", "workspace"),
    }
  })
}
