import { type InferInsertModel } from "drizzle-orm"

import { project } from "../../schema/index.js"
import { nextFactoryId, slugFromFactoryId } from "./ids.js"

export type ProjectInsert = InferInsertModel<typeof project>

export function buildProject(
  input: Pick<ProjectInsert, "organizationId"> & Partial<Omit<ProjectInsert, "organizationId">>
): ProjectInsert {
  const { organizationId, ...overrides } = input
  const id = nextFactoryId("project")

  return {
    id,
    name: `Test Project ${id}`,
    organizationId,
    slug: slugFromFactoryId(id),
    ...overrides,
  }
}
