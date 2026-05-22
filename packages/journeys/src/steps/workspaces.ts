import type { CreateWorkspaceRequest, JourneyApiClient } from "../api-client.js"
import { assertRecord, readStringField } from "../assertions.js"

export type WorkspaceJourneyStep = {
  readonly id: string
  readonly organizationId: string
  readonly slug: string
}

export async function createWorkspaceStep(
  api: JourneyApiClient,
  input: CreateWorkspaceRequest
): Promise<WorkspaceJourneyStep> {
  const workspace = assertRecord(await api.createWorkspace(input), "createWorkspace response")

  return {
    id: readStringField(workspace, "id", "workspace"),
    organizationId: readStringField(workspace, "organizationId", "workspace"),
    slug: readStringField(workspace, "slug", "workspace"),
  }
}
