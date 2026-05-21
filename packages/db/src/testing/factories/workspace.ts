import type { WorkspaceInsert } from "../../schema/index.js"
import { nextFactoryId, slugFromFactoryId } from "./ids.js"

export type { WorkspaceInsert } from "../../schema/index.js"

export function buildWorkspace(
  input: Pick<WorkspaceInsert, "organizationId"> & Partial<Omit<WorkspaceInsert, "organizationId">>
): WorkspaceInsert {
  const { organizationId, ...overrides } = input
  const id = nextFactoryId("workspace")

  return {
    id,
    name: `Test Workspace ${id}`,
    organizationId,
    slug: slugFromFactoryId(id),
    ...overrides,
  }
}
