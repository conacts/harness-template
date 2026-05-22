import crypto from "node:crypto"

import { apiKeyConfigIds, type ApiPermissionSet } from "@repo/auth"
import {
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"

import { createJourneyApiClient, type JourneyApiClient } from "./api-client.js"
import { readJourneysEnv } from "./env.js"
import { createWorkspaceStep } from "./steps/workspaces.js"

export type OrganizationAdminWorkspaceJourney = {
  readonly api: JourneyApiClient
  readonly apiKey: string
  readonly apiKeyId: string
  readonly apiUrl: string
  readonly cleanup: () => Promise<void>
  readonly organizationId: string
  readonly userId: string
  readonly workspaceId: string
}

export type CreateOrganizationAdminWorkspaceJourneyOptions = {
  readonly permissions?: ApiPermissionSet
}

type ScenarioResourceIds = {
  apiKeyId?: string
  organizationIds: string[]
  userId: string
  workspaceIds: string[]
}

export async function createOrganizationAdminWorkspaceJourney(
  options: CreateOrganizationAdminWorkspaceJourneyOptions = {}
): Promise<OrganizationAdminWorkspaceJourney> {
  const env = readJourneysEnv()
  const [{ db, pool }, authServer] = await Promise.all([
    import("@repo/db/client"),
    import("@repo/auth/server"),
  ])
  const suffix = crypto.randomUUID().replaceAll("-", "")
  const organizationId = `org_journey_${suffix}`
  const userId = `user_journey_${suffix}`
  const resourceIds: ScenarioResourceIds = {
    organizationIds: [organizationId],
    userId,
    workspaceIds: [],
  }

  try {
    const user = await userBuilder()
      .id(userId)
      .email(`journey-${suffix}@example.test`)
      .name("Journey User")
      .emailVerified()
      .insert(db)
    const organization = await organizationBuilder()
      .id(organizationId)
      .name("Journey Organization")
      .slug(`journey-${suffix}`)
      .insert(db)

    await memberBuilder()
      .id(`member_journey_${suffix}`)
      .forUser(user)
      .forOrganization(organization)
      .admin()
      .insert(db)

    const apiKey = await authServer.createManagedApiKey({
      configId: apiKeyConfigIds.orgTest,
      name: "Journey API key",
      organizationId: organization.id,
      permissions: options.permissions ?? {
        organization: ["read", "write"],
      },
      userId: user.id,
    })
    resourceIds.apiKeyId = apiKey.id

    const api = createJourneyApiClient({
      apiKey: apiKey.key,
      baseUrl: env.HARNESS_API_URL,
    })
    const workspace = await createWorkspaceStep(api, {
      name: "Journey Workspace",
      organizationId: organization.id,
      slug: `journey-${suffix.slice(0, 24)}`,
    })
    resourceIds.workspaceIds.push(workspace.id)

    let cleaned = false

    return {
      api,
      apiKey: apiKey.key,
      apiKeyId: apiKey.id,
      apiUrl: env.HARNESS_API_URL,
      async cleanup() {
        if (cleaned) {
          return
        }

        cleaned = true
        await cleanupTestDatabaseResources(pool, {
          apiKeyIds: resourceIds.apiKeyId ? [resourceIds.apiKeyId] : undefined,
          organizationIds: resourceIds.organizationIds,
          userIds: [resourceIds.userId],
          workspaceIds: resourceIds.workspaceIds,
        })
      },
      organizationId: organization.id,
      userId: user.id,
      workspaceId: workspace.id,
    }
  } catch (error) {
    await cleanupTestDatabaseResources(pool, {
      apiKeyIds: resourceIds.apiKeyId ? [resourceIds.apiKeyId] : undefined,
      organizationIds: resourceIds.organizationIds,
      userIds: [resourceIds.userId],
      workspaceIds: resourceIds.workspaceIds,
    })
    throw error
  }
}
