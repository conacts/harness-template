import { test as base } from "vitest"

import { createE2eApiClient, type E2eApiClient } from "./api-client.js"
import { createApiE2eScenario, type ApiE2eScenario } from "./scenario.js"

type ApiE2eFixtures = {
  api: E2eApiClient
  scenario: ApiE2eScenario
}

export const test = base.extend<ApiE2eFixtures>({
  api: async ({ scenario }, use) => {
    await use(
      createE2eApiClient({
        apiKey: scenario.apiKey,
        baseUrl: scenario.apiUrl,
      })
    )
  },
  // eslint-disable-next-line no-empty-pattern -- Vitest fixtures require object destructuring even when no parent fixture is used.
  scenario: async ({}, use) => {
    const scenario = await createApiE2eScenario()

    try {
      await use(scenario)
    } finally {
      await scenario.cleanup()
    }
  },
})

export { describe, expect } from "vitest"
