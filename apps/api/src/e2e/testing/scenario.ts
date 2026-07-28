import crypto from "node:crypto"

import { apiKeyConfigIds, type ApiPermissionSet } from "@repo/auth"
import {
  cleanupTestDatabaseResources,
  type OrganizationInsert,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { z } from "zod"

const e2eEnvSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  DATABASE_URL: z
    .url()
    .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
      message: "Expected a Postgres connection string.",
    }),
  HARNESS_API_URL: z.url(),
})

export type ApiE2eScenario = {
  apiKey: string
  apiKeyId: string
  apiUrl: string
  browserSessionCookie: string
  cleanup: () => Promise<void>
  createOrganization: (overrides?: Partial<OrganizationInsert>) => Promise<OrganizationInsert>
  organizationId: string
  revokeApiKey: () => Promise<void>
  userId: string
}

export type CreateApiE2eScenarioOptions = {
  permissions?: ApiPermissionSet
}

const defaultApiE2ePermissions = {
  organization: ["read", "write"],
  workspace: ["create", "delete", "read", "update"],
} satisfies ApiPermissionSet

type ScenarioResourceIds = {
  apiKeyId?: string
  organizationIds: string[]
  primaryOrganizationId: string
  userId: string
}

export async function createApiE2eScenario(
  options: CreateApiE2eScenarioOptions = {}
): Promise<ApiE2eScenario> {
  const env = readApiE2eEnv()
  const [{ db, pool }, authServer, authTesting] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/auth/server"),
    import("@repo/auth/testing"),
  ])
  const suffix = crypto.randomUUID().replaceAll("-", "")
  const primaryOrganizationId = `org_e2e_${suffix}`
  const resourceIds: ScenarioResourceIds = {
    organizationIds: [primaryOrganizationId],
    primaryOrganizationId,
    userId: `user_e2e_${suffix}`,
  }

  try {
    const testUser = await userBuilder()
      .id(resourceIds.userId)
      .email(`api-e2e-${suffix}@example.test`)
      .name("API E2E User")
      .emailVerified()
      .insert(db)
    const testOrganization = await organizationBuilder()
      .id(resourceIds.primaryOrganizationId)
      .name("API E2E Organization")
      .slug(`api-e2e-${suffix}`)
      .insert(db)

    await memberBuilder()
      .id(`member_e2e_${suffix}`)
      .forUser(testUser)
      .forOrganization(testOrganization)
      .admin()
      .insert(db)

    const createdKey = await authServer.createManagedApiKey({
      configId: apiKeyConfigIds.orgTest,
      name: "API e2e key",
      organizationId: testOrganization.id,
      permissions: options.permissions ?? defaultApiE2ePermissions,
      userId: testUser.id,
    })
    const browserSessionCookie = await authTesting.createSignedBrowserSessionForTesting({
      organizationId: testOrganization.id,
      userId: testUser.id,
    })
    resourceIds.apiKeyId = createdKey.id
    let cleaned = false

    return {
      apiKey: createdKey.key,
      apiKeyId: createdKey.id,
      apiUrl: env.HARNESS_API_URL,
      browserSessionCookie,
      async cleanup() {
        if (cleaned) {
          return
        }

        cleaned = true
        await cleanupApiE2eScenario(pool, resourceIds)
      },
      async createOrganization(overrides = {}) {
        const organizationId = overrides.id ?? `org_e2e_${crypto.randomUUID().replaceAll("-", "")}`
        const organization = await organizationBuilder({
          ...overrides,
          id: organizationId,
          name: overrides.name ?? "API E2E Secondary Organization",
          slug: overrides.slug ?? `api-e2e-${organizationId}`,
        }).insert(db)

        resourceIds.organizationIds.push(organization.id)

        return organization
      },
      organizationId: testOrganization.id,
      async revokeApiKey() {
        await authServer.revokeManagedApiKey({
          configId: apiKeyConfigIds.orgTest,
          keyId: createdKey.id,
          userId: testUser.id,
        })
      },
      userId: testUser.id,
    }
  } catch (error) {
    await cleanupApiE2eScenario(pool, resourceIds)
    throw error
  }
}

function readApiE2eEnv(env: NodeJS.ProcessEnv = process.env) {
  loadResolvedHarnessEnv({ env })
  const result = e2eEnvSchema.safeParse(env)

  if (result.success) {
    return result.data
  }

  throw new Error(
    [
      "Missing API e2e environment.",
      "Run `pnpm runtime:setup` before `pnpm test:e2e`, and start the API with `pnpm dev`.",
      ...result.error.issues.map((issue) => {
        const path = issue.path.join(".") || "environment"

        return `- ${path}: ${issue.message}`
      }),
    ].join("\n")
  )
}

async function cleanupApiE2eScenario(
  pool: { query: (sql: string, values: unknown[]) => Promise<unknown> },
  ids: ScenarioResourceIds
): Promise<void> {
  await cleanupTestDatabaseResources(pool, {
    apiKeyIds: ids.apiKeyId !== undefined && ids.apiKeyId.length > 0 ? [ids.apiKeyId] : undefined,
    organizationIds: ids.organizationIds,
    userIds: [ids.userId],
  })
}
