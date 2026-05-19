import crypto from "node:crypto"
import fs from "node:fs"

import { apiKeyConfigIds, type ApiPermissionSet } from "@repo/auth"
import {
  type OrganizationInsert,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { z } from "zod"

const e2eEnvSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  DATABASE_URL: z
    .string()
    .url()
    .refine(
      (value) =>
        value.startsWith("postgres://") || value.startsWith("postgresql://"),
      {
        message: "Expected a Postgres connection string.",
      }
    ),
  HARNESS_API_URL: z.string().url(),
})

export type ApiE2eScenario = {
  apiKey: string
  apiKeyId: string
  apiUrl: string
  cleanup: () => Promise<void>
  createOrganization: (
    overrides?: Partial<OrganizationInsert>
  ) => Promise<OrganizationInsert>
  organizationId: string
  revokeApiKey: () => Promise<void>
  userId: string
}

export type CreateApiE2eScenarioOptions = {
  permissions?: ApiPermissionSet
}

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
  const [{ db, pool }, authServer] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/auth/server"),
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
      permissions: options.permissions ?? {
        organization: ["read", "write"],
      },
      userId: testUser.id,
    })
    resourceIds.apiKeyId = createdKey.id
    let cleaned = false

    return {
      apiKey: createdKey.key,
      apiKeyId: createdKey.id,
      apiUrl: env.HARNESS_API_URL,
      async cleanup() {
        if (cleaned) {
          return
        }

        cleaned = true
        await cleanupApiE2eScenario(pool, resourceIds)
      },
      async createOrganization(overrides = {}) {
        const organizationId =
          overrides.id ?? `org_e2e_${crypto.randomUUID().replaceAll("-", "")}`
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
  loadHarnessEnv(env)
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
  await pool.query(
    'delete from "project" where "organization_id" = any($1::text[])',
    [ids.organizationIds]
  )
  await pool.query(
    'delete from "apikey" where "id" = $1 or "reference_id" = any($2::text[])',
    [ids.apiKeyId ?? "", [...ids.organizationIds, ids.userId]]
  )
  await pool.query(
    'delete from "member" where "organization_id" = any($1::text[]) or "user_id" = $2',
    [ids.organizationIds, ids.userId]
  )
  await pool.query('delete from "organization" where "id" = any($1::text[])', [
    ids.organizationIds,
  ])
  await pool.query('delete from "user" where "id" = $1', [ids.userId])
}

function loadHarnessEnv(env: NodeJS.ProcessEnv): void {
  const envUrl = new URL(
    "../../../../../.harness/local/resolved.env",
    import.meta.url
  )

  if (!fs.existsSync(envUrl)) {
    return
  }

  for (const line of fs.readFileSync(envUrl, "utf8").split("\n")) {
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

    env[key] ??= value
  }
}
