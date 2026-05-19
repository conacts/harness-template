import type { OrganizationInsert } from "../../schema/index.js"
import { nextFactoryId, slugFromFactoryId } from "./ids.js"

export type { OrganizationInsert } from "../../schema/index.js"

export function buildOrganization(overrides: Partial<OrganizationInsert> = {}): OrganizationInsert {
  const id = nextFactoryId("organization")

  return {
    id,
    name: `Test Organization ${id}`,
    slug: slugFromFactoryId(id),
    ...overrides,
  }
}
