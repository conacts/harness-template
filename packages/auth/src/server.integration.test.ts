import fs from "node:fs"
import { fileURLToPath } from "node:url"

import {
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { apiKeyConfigIds } from "./policy.js"

type AuthServerModule = typeof import("./server.js")
type DbClientModule = typeof import("@repo/db/client")

let authServer: AuthServerModule
let dbClient: DbClientModule

const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadHarnessEnv()
  assertHarnessEnv()
  ;[authServer, dbClient] = await Promise.all([
    import("./server.js"),
    import("@repo/db/client"),
  ])

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  if (createdOrganizationIds.length > 0) {
    await dbClient.pool.query(
      'delete from "apikey" where "reference_id" = any($1::text[])',
      [createdOrganizationIds]
    )
    await dbClient.pool.query(
      'delete from "member" where "organization_id" = any($1::text[])',
      [createdOrganizationIds]
    )
    await dbClient.pool.query(
      'delete from "organization" where "id" = any($1::text[])',
      [createdOrganizationIds]
    )
  }

  if (createdUserIds.length > 0) {
    await dbClient.pool.query(
      'delete from "apikey" where "reference_id" = any($1::text[])',
      [createdUserIds]
    )
    await dbClient.pool.query(
      'delete from "member" where "user_id" = any($1::text[])',
      [createdUserIds]
    )
    await dbClient.pool.query(
      'delete from "user" where "id" = any($1::text[])',
      [createdUserIds]
    )
  }

  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("Better Auth API keys", () => {
  it("creates and verifies an organization-owned API key", async () => {
    const suffix = crypto.randomUUID()
    const testUser = await userBuilder()
      .id(`user_${suffix}`)
      .email(`api-key-${suffix}@example.test`)
      .name("API Key Test User")
      .insert(dbClient.db)
    const testOrganization = await organizationBuilder()
      .id(`org_${suffix}`)
      .slug(`api-key-${suffix}`)
      .insert(dbClient.db)

    await memberBuilder()
      .id(`member_${suffix}`)
      .forUser(testUser)
      .forOrganization(testOrganization)
      .admin()
      .insert(dbClient.db)

    createdUserIds.push(testUser.id)
    createdOrganizationIds.push(testOrganization.id)

    const createdKey = await authServer.auth.api.createApiKey({
      body: {
        configId: apiKeyConfigIds.orgTest,
        name: "Integration test key",
        organizationId: testOrganization.id,
        permissions: {
          member: ["read"],
          organization: ["read"],
        },
        userId: testUser.id,
      },
    })

    expect(createdKey.key).toMatch(/^org_test_/)

    const actor = await authServer.verifyApiKey({
      configId: apiKeyConfigIds.orgTest,
      key: createdKey.key,
      permissions: {
        organization: ["read"],
      },
    })

    expect(actor).toEqual({
      actorType: "api_key",
      apiKeyId: createdKey.id,
      configId: apiKeyConfigIds.orgTest,
      environment: "test",
      organizationId: testOrganization.id,
      permissions: {
        member: ["read"],
        organization: ["read"],
      },
    })

    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)

    try {
      await expect(
        authServer.verifyApiKey({
          configId: apiKeyConfigIds.orgTest,
          key: createdKey.key,
          permissions: {
            organization: ["write"],
          },
        })
      ).resolves.toBeNull()

      await expect(
        authServer.verifyApiKey({
          configId: apiKeyConfigIds.orgTest,
          key: "invalid-key",
        })
      ).resolves.toBeNull()
    } finally {
      consoleError.mockRestore()
    }
  })

  it("lists and revokes organization-owned API keys", async () => {
    const suffix = crypto.randomUUID()
    const testUser = await userBuilder()
      .id(`user_${suffix}`)
      .email(`api-key-revoke-${suffix}@example.test`)
      .name("API Key Revoke Test User")
      .insert(dbClient.db)
    const testOrganization = await organizationBuilder()
      .id(`org_${suffix}`)
      .slug(`api-key-revoke-${suffix}`)
      .insert(dbClient.db)

    await memberBuilder()
      .id(`member_${suffix}`)
      .forUser(testUser)
      .forOrganization(testOrganization)
      .admin()
      .insert(dbClient.db)

    createdUserIds.push(testUser.id)
    createdOrganizationIds.push(testOrganization.id)

    const createdKey = await authServer.createManagedApiKey({
      configId: apiKeyConfigIds.orgTest,
      name: "Managed integration test key",
      organizationId: testOrganization.id,
      permissions: {
        member: ["read"],
        organization: ["read"],
      },
      userId: testUser.id,
    })

    expect(createdKey.key).toMatch(/^org_test_/)
    expect(createdKey.enabled).toBe(true)

    const listed = await authServer.listManagedApiKeys({
      configId: apiKeyConfigIds.orgTest,
      organizationId: testOrganization.id,
    })

    expect(listed.total).toBe(1)
    expect(listed.apiKeys[0]).toMatchObject({
      configId: apiKeyConfigIds.orgTest,
      enabled: true,
      id: createdKey.id,
      referenceId: testOrganization.id,
      referenceType: "organization",
    })
    expect("key" in listed.apiKeys[0]!).toBe(false)

    const revoked = await authServer.revokeManagedApiKey({
      configId: apiKeyConfigIds.orgTest,
      keyId: createdKey.id,
      userId: testUser.id,
    })

    expect(revoked).toMatchObject({
      enabled: false,
      id: createdKey.id,
    })

    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined)

    try {
      await expect(
        authServer.verifyApiKey({
          configId: apiKeyConfigIds.orgTest,
          key: createdKey.key,
          permissions: {
            organization: ["read"],
          },
        })
      ).resolves.toBeNull()
    } finally {
      consoleError.mockRestore()
    }
  })
})

function loadHarnessEnv(): void {
  const envPath = fileURLToPath(
    new URL("../../../.harness/local/resolved.env", import.meta.url)
  )

  if (!fs.existsSync(envPath)) {
    return
  }

  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim()

    if (!trimmed || trimmed.startsWith("#")) {
      continue
    }

    const separator = trimmed.indexOf("=")

    if (separator === -1) {
      continue
    }

    const key = trimmed.slice(0, separator)
    const value = trimmed.slice(separator + 1)

    process.env[key] ??= value
  }
}

function assertHarnessEnv(): void {
  const missing = [
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "DATABASE_URL",
  ].filter((key) => !process.env[key])

  if (missing.length > 0) {
    throw new Error(
      `Auth integration tests require worktree runtime env. Run pnpm runtime:setup before testing. Missing: ${missing.join(", ")}.`
    )
  }
}
