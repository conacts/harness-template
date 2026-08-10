import { execFile } from "node:child_process"
import crypto from "node:crypto"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { cleanupTestDatabaseResources } from "@repo/db/testing"
import {
  assertCurrentWorktreeTestDatabaseTarget,
  loadResolvedHarnessEnv,
} from "@repo/harness/testing/env"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"

import { env as appEnv } from "../env"
import { createBrowserSession } from "../test-support/browser-session"
import { createE2eChildProcessEnv } from "./env"

const execFileAsync = promisify(execFile)
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
const referenceE2eEnvSchema = z.object({
  HARNESS_API_URL: z.url(),
  HARNESS_APP_URL: z.url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
})
const materializationReceiptSchema = z.object({
  command: z.literal("examples materialize-reference-organization"),
  data: z.object({
    actors: z.object({
      admin: z.email(),
      member: z.email(),
      outsider: z.email(),
      owner: z.email(),
    }),
    cleanup: z.unknown(),
    contractVersion: z.literal(1),
    environment: z.object({
      harnessWorkspace: z.string().min(1),
    }),
    runId: z.string(),
    signInUrl: z.url(),
  }),
  ok: z.literal(true),
})

type DbClientModule = typeof import("@repo/db/client")
type AuthTestingModule = typeof import("@repo/auth/testing")
type MaterializationReceipt = z.infer<typeof materializationReceiptSchema>["data"]

let dbClient: DbClientModule
let authTesting: AuthTestingModule
let cleanupReceipt: MaterializationReceipt | undefined
const cleanupOrganizationIds: string[] = []
const cleanupUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  const [loadedDbClient, databaseEnv, loadedAuthTesting] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/db/env"),
    import("@repo/auth/testing"),
  ])
  dbClient = loadedDbClient
  authTesting = loadedAuthTesting
  assertCurrentWorktreeTestDatabaseTarget({ databaseUrl: databaseEnv.env.DATABASE_URL })
  await dbClient.pool.query("select 1")
})

beforeEach(cleanupReferenceE2eResources)
afterEach(cleanupReferenceE2eResources)
afterAll(cleanupReferenceE2eResources)

async function cleanupReferenceE2eResources(): Promise<void> {
  const failures: unknown[] = []

  if (cleanupReceipt) {
    try {
      await runCleanupCli(cleanupReceipt)
    } catch (cause) {
      failures.push(cause)
    }
  }

  try {
    await cleanupTestDatabaseResources(dbClient.pool, {
      organizationIds: cleanupOrganizationIds,
      userIds: cleanupUserIds,
    })
    cleanupReceipt = undefined
    cleanupOrganizationIds.length = 0
    cleanupUserIds.length = 0
  } catch (cause) {
    failures.push(cause)
  }

  if (failures.length > 0) {
    throw new AggregateError(failures, "Reference organization e2e cleanup could not complete.")
  }
}

describe("reference organization materialization", () => {
  it("signs in with the materialized password and exercises all four browser roles", async () => {
    const env = readReferenceE2eEnv()
    const runId = `browser-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`
    const password = `local-${crypto.randomUUID()}`
    const organizationId = `authref_org_${runId}`
    const ownerUserId = `authref_user_owner_${runId}`
    const adminUserId = `authref_user_admin_${runId}`
    const memberUserId = `authref_user_member_${runId}`
    const outsiderUserId = `authref_user_outsider_${runId}`
    cleanupOrganizationIds.push(organizationId)
    cleanupUserIds.push(ownerUserId, adminUserId, memberUserId, outsiderUserId)
    cleanupReceipt = await runMaterializeCli({ password, runId })

    const owner = createBrowserSession(env, `reference-owner-${runId}`)
    const admin = createBrowserSession(env, `reference-admin-${runId}`)
    const member = createBrowserSession(env, `reference-member-${runId}`)
    const outsider = createBrowserSession(env, `reference-outsider-${runId}`)

    try {
      await signInMember(owner, cleanupReceipt.actors.owner, password)
      await owner.open("/settings")
      await owner.waitForText("Settings")
      await expect(owner.readInputValue("#account-name")).resolves.toBe("Reference Owner")
      await expect(owner.isDisabled("#organization-name")).resolves.toBe(false)

      await admin.setCookie(
        await authTesting.createBrowserSessionCookieForTesting({
          organizationId,
          userId: adminUserId,
        })
      )
      await admin.open("/settings")
      await admin.waitForText("Settings")
      await expect(admin.readInputValue("#account-name")).resolves.toBe("Reference Admin")
      await expect(admin.isDisabled("#organization-name")).resolves.toBe(false)

      await member.setCookie(
        await authTesting.createBrowserSessionCookieForTesting({
          organizationId,
          userId: memberUserId,
        })
      )
      await member.open("/settings")
      await member.waitForText("Your member role can view this profile but cannot update it.")
      await expect(member.isDisabled("#organization-name")).resolves.toBe(true)

      await outsider.setCookie(
        await authTesting.createBrowserSessionCookieForTesting({
          userId: outsiderUserId,
        })
      )
      await outsider.open("/")
      await outsider.waitForText("Create your organization")
      await expect(outsider.hasText("Harness Reference Organization")).resolves.toBe(false)

      for (const browser of [owner, admin, member, outsider]) {
        await expect(browser.hasFrameworkError()).resolves.toBe(false)
        await expect(browser.readPageErrors()).resolves.toEqual([])
      }
    } finally {
      await Promise.allSettled([owner.close(), admin.close(), member.close(), outsider.close()])
    }
  }, 120_000)
})

async function runMaterializeCli(input: {
  readonly password: string
  readonly runId: string
}): Promise<MaterializationReceipt> {
  const { stdout } = await execFileAsync(
    "pnpm",
    [
      "--silent",
      "cli",
      "examples",
      "materialize-reference-organization",
      "--allow-local-password",
      "--run-id",
      input.runId,
    ],
    {
      cwd: repoRoot,
      env: createE2eChildProcessEnv({
        HARNESS_REFERENCE_ORGANIZATION_PASSWORD: input.password,
      }),
      maxBuffer: 1_000_000,
    }
  )
  return materializationReceiptSchema.parse(JSON.parse(stdout)).data
}

async function runCleanupCli(receipt: MaterializationReceipt): Promise<void> {
  await execFileAsync(
    "pnpm",
    [
      "--silent",
      "cli",
      "examples",
      "cleanup-reference-organization",
      "--receipt-json",
      JSON.stringify(receipt),
    ],
    { cwd: repoRoot, env: createE2eChildProcessEnv(), maxBuffer: 1_000_000 }
  )
}

async function signInMember(
  browser: ReturnType<typeof createBrowserSession>,
  email: string,
  password: string
): Promise<void> {
  await signIn(browser, email, password)
  await browser.waitForText("Choose an organization")
  await browser.clickButton("Choose an organization")
  await browser.clickRadioMenuItem("Harness Reference Organization")
  await browser.waitForText("Reference Operations")
}

async function signIn(
  browser: ReturnType<typeof createBrowserSession>,
  email: string,
  password: string
): Promise<void> {
  await browser.open("/sign-in")
  await browser.waitForText("Sign in")
  await browser.fill("Email", email)
  await browser.fill("Password", password)
  await browser.clickButton("Sign in")
}

function readReferenceE2eEnv() {
  const parsed = referenceE2eEnvSchema.safeParse(appEnv)
  if (parsed.success) {
    return parsed.data
  }
  throw new Error("Reference organization e2e requires app, API, and browser profile URLs.")
}
