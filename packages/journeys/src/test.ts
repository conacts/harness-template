import { test as base } from "vitest"
import { Effect } from "effect"

import {
  type OrganizationAdminWorkspaceJourney,
  withOrganizationAdminWorkspaceJourneyEffect,
} from "./scenario.js"

type JourneyFixtures = {
  readonly scenario: OrganizationAdminWorkspaceJourney
}

export const test = base.extend<JourneyFixtures>({
  // eslint-disable-next-line no-empty-pattern -- Vitest fixtures require object destructuring even when no parent fixture is used.
  scenario: async ({}, use) =>
    Effect.runPromise(
      withOrganizationAdminWorkspaceJourneyEffect({}, (scenario) =>
        Effect.promise(() => use(scenario))
      )
    ),
})

export { describe, expect } from "vitest"
