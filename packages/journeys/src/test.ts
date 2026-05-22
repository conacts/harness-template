import { test as base } from "vitest"

import {
  createOrganizationAdminWorkspaceJourney,
  type OrganizationAdminWorkspaceJourney,
} from "./scenario.js"

type JourneyFixtures = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export const test = base.extend<JourneyFixtures>({
  // eslint-disable-next-line no-empty-pattern -- Vitest fixtures require object destructuring even when no parent fixture is used.
  scenario: async ({}, use) => {
    const scenario = await createOrganizationAdminWorkspaceJourney()

    try {
      await use(scenario)
    } finally {
      await scenario.cleanup()
    }
  },
})

export { describe, expect } from "vitest"
