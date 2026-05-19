import { memberBuilder, organizationBuilder, userBuilder } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { apiKeyConfigIds } from "./policy.js"

type AuthServerModule = typeof import("./server.js")
type DbClientModule = typeof import("@repo/db/client")

let authServer: AuthServerModule
let dbClient: DbClientModule

const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  assertHarnessEnv()
  ;[authServer, dbClient] = await Promise.all([import("./server.js"), import("@repo/db/client")])

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  if (createdOrganizationIds.length > 0) {
    await dbClient.pool.query('delete from "apikey" where "reference_id" = any($1::text[])', [
      createdOrganizationIds,
    ])
    await dbClient.pool.query('delete from "member" where "organization_id" = any($1::text[])', [
      createdOrganizationIds,
    ])
    await dbClient.pool.query('delete from "organization" where "id" = any($1::text[])', [
      createdOrganizationIds,
    ])
  }

  if (createdUserIds.length > 0) {
    await dbClient.pool.query('delete from "apikey" where "reference_id" = any($1::text[])', [
      createdUserIds,
    ])
    await dbClient.pool.query('delete from "member" where "user_id" = any($1::text[])', [
      createdUserIds,
    ])
    await dbClient.pool.query('delete from "user" where "id" = any($1::text[])', [createdUserIds])
  }

  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("Better Auth API keys", () => {
  it("creates and verifies an organization-owned API key", async () => {
    const { testOrganization, testUser } = await createAdminOrganizationFixture({
      emailPrefix: "api-key",
      name: "API Key Test User",
      slugPrefix: "api-key",
    })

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

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)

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
    const { testOrganization, testUser } = await createAdminOrganizationFixture({
      emailPrefix: "api-key-revoke",
      name: "API Key Revoke Test User",
      slugPrefix: "api-key-revoke",
    })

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

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)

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

  it("rejects invalid managed API key inputs before touching Better Auth", async () => {
    await expect(
      authServer.verifyApiKey({
        configId: "unknown",
        key: "unknown_key",
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_CONFIG_UNKNOWN",
    })

    await expect(
      authServer.createManagedApiKey({
        configId: "unknown",
        name: "Invalid config key",
        organizationId: "org_test",
        userId: "user_test",
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_CONFIG_UNKNOWN",
    })

    await expect(
      authServer.createManagedApiKey({
        configId: apiKeyConfigIds.orgTest,
        name: "Missing owner key",
        userId: "user_test",
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_OWNER_REQUIRED",
    })

    await expect(
      authServer.createManagedApiKey({
        configId: apiKeyConfigIds.userDev,
        name: "Conflicting owner key",
        organizationId: "org_test",
        userId: "user_test",
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_OWNER_CONFLICT",
    })

    await expect(
      authServer.listManagedApiKeys({
        limit: 101,
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_LIMIT_EXCEEDED",
    })

    await expect(
      authServer.listManagedApiKeys({
        offset: -1,
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_PAGINATION_INVALID",
    })

    await expect(
      authServer.listManagedApiKeys({
        organizationId: "org_test",
        userId: "user_test",
      })
    ).rejects.toMatchObject({
      code: "AUTH_API_KEY_OWNER_FILTER_CONFLICT",
    })
  })
})

async function createAdminOrganizationFixture(options: {
  emailPrefix: string
  name: string
  slugPrefix: string
}) {
  const suffix = crypto.randomUUID()
  const testUser = await userBuilder()
    .id(`user_${suffix}`)
    .email(`${options.emailPrefix}-${suffix}@example.test`)
    .name(options.name)
    .insert(dbClient.db)
  const testOrganization = await organizationBuilder()
    .id(`org_${suffix}`)
    .slug(`${options.slugPrefix}-${suffix}`)
    .insert(dbClient.db)

  await memberBuilder()
    .id(`member_${suffix}`)
    .forUser(testUser)
    .forOrganization(testOrganization)
    .admin()
    .insert(dbClient.db)

  createdUserIds.push(testUser.id)
  createdOrganizationIds.push(testOrganization.id)

  return {
    testOrganization,
    testUser,
  }
}

function assertHarnessEnv(): void {
  const missing = ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "DATABASE_URL"].filter(
    (key) => !process.env[key]
  )

  if (missing.length > 0) {
    throw new Error(
      `Auth integration tests require worktree runtime env. Run pnpm runtime:setup before testing. Missing: ${missing.join(", ")}.`
    )
  }
}
