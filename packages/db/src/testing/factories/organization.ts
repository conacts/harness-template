import { type InferInsertModel } from "drizzle-orm"

import { organization } from "../../schema/index.js"
import { nextFactoryId, slugFromFactoryId } from "./ids.js"

export type OrganizationInsert = InferInsertModel<typeof organization>

export function buildOrganization(overrides: Partial<OrganizationInsert> = {}): OrganizationInsert {
  const id = nextFactoryId("organization")

  return {
    id,
    name: `Test Organization ${id}`,
    slug: slugFromFactoryId(id),
    ...overrides,
  }
}
