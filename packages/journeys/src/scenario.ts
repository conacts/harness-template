import crypto from "node:crypto"

import { apiKeyConfigIds, type ApiPermissionSet } from "@repo/auth"
import {
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { Effect, type Scope } from "effect"

import {
  createJourneyApiClient,
  type JourneyApiClient,
  type JourneyApiClientOptions,
} from "./api-client.js"
import { readJourneysEnv } from "./env.js"
import { JourneyCleanupError, JourneySetupError } from "./errors.js"
import { createWorkspaceStep } from "./steps/workspaces.js"

export type OrganizationAdminWorkspaceJourney = {
  readonly api: JourneyApiClient
  readonly apiClientOptions: JourneyApiClientOptions
  readonly apiKey: string
  readonly apiKeyId: string
  readonly apiUrl: string
  readonly cleanup: () => Promise<void>
  readonly organizationId: string
  readonly trackStorageObjectId: (storageObjectId: string) => void
  readonly userId: string
  readonly workspaceId: string
}

export type CreateOrganizationAdminWorkspaceJourneyOptions = {
  readonly permissions?: ApiPermissionSet
}

export const defaultJourneyPermissions = {
  agent_approval: ["create", "update"],
  agent_artifact: ["create"],
  agent_profile: ["create"],
  agent_run: ["create", "read", "update"],
  agent_tool: ["invoke"],
  ai_generation: ["create"],
  chat: ["create", "read", "update", "write"],
  chat_message: ["create", "read"],
  chat_message_attachment: ["create"],
  chat_message_citation: ["create"],
  chat_participant: ["create"],
  chat_stream: ["create", "update"],
  document: ["create"],
  document_chunk: ["read"],
  document_version: ["create", "parse"],
  evidence_citation: ["create", "read"],
  evidence_claim: ["create", "read", "update"],
  export_artifact: ["create", "read", "update"],
  harness: ["write"],
  organization: ["read", "write"],
  workspace: ["create", "read", "update", "delete"],
} satisfies ApiPermissionSet

type ScenarioResourceIds = {
  apiKeyId?: string
  organizationIds: string[]
  storageObjects: ScenarioStorageObjectResource[]
  userId: string
  workspaceIds: string[]
}

type ScenarioCleanupEnv = {
  readonly BLOB_READ_WRITE_TOKEN?: string
}

type ScenarioStorageObjectResource = {
  readonly organizationId: string
  readonly storageObjectId: string
}

function createJourneyCleanupAggregateError(
  storageCleanupError: Error,
  databaseCleanupError: Error
): AggregateError {
  return new AggregateError(
    [storageCleanupError, databaseCleanupError],
    "Journey scenario cleanup failed for storage and database resources.",
    { cause: databaseCleanupError }
  )
}

function normalizeJourneyThrownValue(value: unknown): Error {
  return value instanceof Error
    ? value
    : new Error("Journey operation failed with a non-Error value.", { cause: value })
}

export async function createOrganizationAdminWorkspaceJourney(
  options: CreateOrganizationAdminWorkspaceJourneyOptions = {}
): Promise<OrganizationAdminWorkspaceJourney> {
  return acquireOrganizationAdminWorkspaceJourney(options)
}

export function createOrganizationAdminWorkspaceJourneyEffect(
  options: CreateOrganizationAdminWorkspaceJourneyOptions = {}
): Effect.Effect<OrganizationAdminWorkspaceJourney, JourneySetupError, Scope.Scope> {
  return Effect.acquireRelease(
    acquireOrganizationAdminWorkspaceJourneyEffect(options),
    (scenario) => cleanupOrganizationAdminWorkspaceJourneyEffect(scenario).pipe(Effect.orDie)
  )
}

export function withOrganizationAdminWorkspaceJourneyEffect<A, E, R>(
  options: CreateOrganizationAdminWorkspaceJourneyOptions,
  use: (scenario: OrganizationAdminWorkspaceJourney) => Effect.Effect<A, E, R>
): Effect.Effect<A, E | JourneyCleanupError | JourneySetupError, R> {
  return Effect.acquireUseRelease(
    acquireOrganizationAdminWorkspaceJourneyEffect(options),
    use,
    (scenario) => cleanupOrganizationAdminWorkspaceJourneyEffect(scenario)
  )
}

function acquireOrganizationAdminWorkspaceJourneyEffect(
  options: CreateOrganizationAdminWorkspaceJourneyOptions
): Effect.Effect<OrganizationAdminWorkspaceJourney, JourneySetupError> {
  return Effect.tryPromise({
    try: () => acquireOrganizationAdminWorkspaceJourney(options),
    catch: (cause) =>
      new JourneySetupError({
        cause,
        operation: "create organization admin workspace journey",
      }),
  })
}

function cleanupOrganizationAdminWorkspaceJourneyEffect(
  scenario: OrganizationAdminWorkspaceJourney
): Effect.Effect<void, JourneyCleanupError> {
  return Effect.tryPromise({
    try: () => scenario.cleanup(),
    catch: (cause) =>
      new JourneyCleanupError({
        cause,
        operation: "cleanup organization admin workspace journey",
      }),
  })
}

async function acquireOrganizationAdminWorkspaceJourney(
  options: CreateOrganizationAdminWorkspaceJourneyOptions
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
    storageObjects: [],
    userId,
    workspaceIds: [],
  }
  const cleanup = createScenarioCleanup(
    pool,
    {
      BLOB_READ_WRITE_TOKEN: env.BLOB_READ_WRITE_TOKEN,
    },
    resourceIds
  )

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
      permissions: options.permissions ?? defaultJourneyPermissions,
      userId: user.id,
    })
    resourceIds.apiKeyId = apiKey.id

    const apiClientOptions = {
      apiKey: apiKey.key,
      baseUrl: env.HARNESS_API_URL,
    } satisfies JourneyApiClientOptions
    const api = createJourneyApiClient(apiClientOptions)
    const workspace = await createWorkspaceStep(api, {
      name: "Journey Workspace",
      organizationId: organization.id,
      slug: `journey-${suffix.slice(0, 24)}`,
    })
    resourceIds.workspaceIds.push(workspace.id)

    return {
      api,
      apiClientOptions,
      apiKey: apiKey.key,
      apiKeyId: apiKey.id,
      apiUrl: env.HARNESS_API_URL,
      cleanup,
      organizationId: organization.id,
      trackStorageObjectId: (storageObjectId) => {
        resourceIds.storageObjects.push({
          organizationId: organization.id,
          storageObjectId,
        })
      },
      userId: user.id,
      workspaceId: workspace.id,
    }
  } catch (error) {
    await cleanup()
    throw normalizeJourneyThrownValue(error)
  }
}

function createScenarioCleanup(
  pool: Parameters<typeof cleanupTestDatabaseResources>[0],
  env: ScenarioCleanupEnv,
  resourceIds: ScenarioResourceIds
) {
  let cleaned = false

  return async () => {
    if (cleaned) {
      return
    }

    cleaned = true
    let storageCleanupError: Error | undefined

    try {
      await cleanupStorageObjects(env, resourceIds.storageObjects)
    } catch (error) {
      storageCleanupError = normalizeJourneyThrownValue(error)
    }

    try {
      await cleanupTestDatabaseResources(pool, {
        apiKeyIds:
          resourceIds.apiKeyId !== undefined && resourceIds.apiKeyId.length > 0
            ? [resourceIds.apiKeyId]
            : undefined,
        organizationIds: resourceIds.organizationIds,
        storageObjectIds: resourceIds.storageObjects.map((resource) => resource.storageObjectId),
        userIds: [resourceIds.userId],
        workspaceIds: resourceIds.workspaceIds,
      })
    } catch (databaseCleanupError) {
      if (storageCleanupError) {
        throw createJourneyCleanupAggregateError(
          storageCleanupError,
          normalizeJourneyThrownValue(databaseCleanupError)
        )
      }

      throw normalizeJourneyThrownValue(databaseCleanupError)
    }

    if (storageCleanupError) {
      throw storageCleanupError
    }
  }
}

async function cleanupStorageObjects(
  env: ScenarioCleanupEnv,
  resources: readonly ScenarioStorageObjectResource[]
): Promise<void> {
  const storageObjects = uniqueStorageObjects(resources)

  if (storageObjects.length === 0) {
    return
  }

  const { createStorageEnv, createStorageService, getBlobReadWriteToken } =
    await import("@repo/storage")
  const storageEnv = createStorageEnv({
    BLOB_READ_WRITE_TOKEN: env.BLOB_READ_WRITE_TOKEN,
  })

  if (
    storageEnv.BLOB_READ_WRITE_TOKEN === undefined ||
    storageEnv.BLOB_READ_WRITE_TOKEN.length === 0
  ) {
    return
  }

  const storage = createStorageService()
  const token = getBlobReadWriteToken(storageEnv)

  for (const resource of storageObjects) {
    await Effect.runPromise(
      storage.deleteStorageObjectEffect({
        owner: {
          organizationId: resource.organizationId,
          type: "organization",
        },
        storageObjectId: resource.storageObjectId,
        token,
      })
    )
  }
}

function uniqueStorageObjects(
  resources: readonly ScenarioStorageObjectResource[]
): ScenarioStorageObjectResource[] {
  const seen = new Set<string>()
  const uniqueResources: ScenarioStorageObjectResource[] = []

  for (const resource of resources) {
    const key = `${resource.organizationId}:${resource.storageObjectId}`

    if (!seen.has(key)) {
      seen.add(key)
      uniqueResources.push(resource)
    }
  }

  return uniqueResources
}
