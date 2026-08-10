import crypto from "node:crypto"

import { createRetryableCleanupSlot } from "@repo/harness/testing/cleanup"
import {
  assertCurrentWorktreeTestDatabaseTarget,
  loadResolvedHarnessEnv,
} from "@repo/harness/testing/env"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"

import { env as appEnv } from "../env"
import { createBrowserSession } from "../test-support/browser-session"
import { readBrowserInteractionRepeatCount } from "./env"

const browserInteractionEnvSchema = z.object({
  HARNESS_API_URL: z.url(),
  HARNESS_APP_URL: z.url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
})
const repeatRuns = Array.from(
  { length: readBrowserInteractionRepeatCount() },
  (_, index) => index + 1
)
const scenarioCleanup = createRetryableCleanupSlot()

type AuthTestingModule = typeof import("@repo/auth/testing")
type DbClientModule = typeof import("@repo/db/client")

let authTesting: AuthTestingModule
let dbClient: DbClientModule
let setupComplete = false

beforeAll(async () => {
  loadResolvedHarnessEnv()
  const [loadedAuthTesting, loadedDbClient, databaseEnv] = await Promise.all([
    import("@repo/auth/testing"),
    import("@repo/db/client"),
    import("@repo/db/env"),
  ])
  authTesting = loadedAuthTesting
  dbClient = loadedDbClient
  assertCurrentWorktreeTestDatabaseTarget({ databaseUrl: databaseEnv.env.DATABASE_URL })
  await dbClient.pool.query("select 1")
  setupComplete = true
})

beforeEach(cleanupBrowserInteractionResources)
afterEach(cleanupBrowserInteractionResources)
afterAll(cleanupBrowserInteractionResources)

describe("agent-browser regression interactions", { concurrent: false }, () => {
  it.each(repeatRuns)(
    "checks the API-key acknowledgement by accessible label (run %i)",
    async () => {
      const env = readBrowserInteractionEnv()
      const suffix = crypto.randomUUID().replaceAll("-", "")
      const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
        scopeId: `key-${suffix.slice(0, 20)}`,
      })
      scenarioCleanup.register(scenario.cleanup)
      const browser = createBrowserSession(env, `browser-key-${suffix}`)

      try {
        await browser.setCookie(await scenario.admin.getBrowserSessionCookie())
        await browser.open("/settings")
        await browser.waitForText("Settings")
        await browser.fill("Key name", `Repeat browser key ${suffix.slice(0, 8)}`)
        await browser.clickButton("Create API key")
        await browser.waitForText("Copy this secret now")
        await expect(browser.isButtonDisabled("Dismiss secret")).resolves.toBe(true)
        await browser.checkCheckbox("I have copied this secret")
        await browser.clickButton("Dismiss secret")
        await expect(browser.hasText("Copy this secret now")).resolves.toBe(false)
        await expect(browser.hasFrameworkError()).resolves.toBe(false)
        await expect(browser.readPageErrors()).resolves.toEqual([])
      } finally {
        await browser.close()
      }
    },
    60_000
  )

  it.each(repeatRuns)(
    "selects the reference organization by menu-item role (run %i)",
    async () => {
      const env = readBrowserInteractionEnv()
      const suffix = crypto.randomUUID().replaceAll("-", "")
      const scenario = await authTesting.createReferenceOrganizationScenarioForTesting({
        scopeId: `org-${suffix.slice(0, 20)}`,
      })
      scenarioCleanup.register(scenario.cleanup)
      const browser = createBrowserSession(env, `browser-org-${suffix}`)

      try {
        await browser.setCookie(
          await authTesting.createBrowserSessionCookieForTesting({
            userId: scenario.owner.user.id,
          })
        )
        await browser.open("/")
        await browser.waitForText("Choose an organization")
        await browser.clickButton("Choose an organization")
        await browser.clickRadioMenuItem("Harness Reference Organization")
        await browser.waitForNetworkIdle()
        await browser.waitForHeading("Harness Reference Organization")
        await expect(browser.hasFrameworkError()).resolves.toBe(false)
        await expect(browser.readPageErrors()).resolves.toEqual([])
      } finally {
        await browser.close()
      }
    },
    60_000
  )
})

async function cleanupBrowserInteractionResources(): Promise<void> {
  if (!setupComplete) {
    return
  }

  await scenarioCleanup.run()
}

function readBrowserInteractionEnv() {
  const parsed = browserInteractionEnvSchema.safeParse(appEnv)

  if (!parsed.success) {
    throw new Error("Browser interaction e2e requires app, API, and browser profile URLs.")
  }

  return parsed.data
}
