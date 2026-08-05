import { assertCurrentWorktreeTestDatabaseTarget } from "@repo/harness/testing/env"
import type { CleanupTestDatabaseResourcesInput } from "@repo/db/testing"

import {
  createBrowserSessionCookieForTesting,
  getOrganizationTestHelpersForTesting,
  setPasswordForTesting,
} from "../test-auth.js"

const referenceOrganizationScopePattern = /^[a-z0-9](?:[a-z0-9-]{0,31})$/
const activeReferenceOrganizationScopes = new Set<string>()

export type ReferenceOrganizationRole = "admin" | "member" | "owner"

export type ReferenceOrganization = {
  readonly id: string
  readonly name: string
  readonly slug: string
}

export type ReferenceOrganizationUser = {
  readonly email: string
  readonly emailVerified: boolean
  readonly id: string
  readonly image: string | null
  readonly name: string
}

export type ReferenceOrganizationMembership<Role extends ReferenceOrganizationRole> = {
  readonly id: string
  readonly organizationId: string
  readonly role: Role
  readonly userId: string
}

export type ReferenceOrganizationMember<Role extends ReferenceOrganizationRole> = {
  readonly getBrowserSessionCookie: () => Promise<string>
  readonly membership: ReferenceOrganizationMembership<Role>
  readonly role: Role
  readonly setPassword: (password: string) => Promise<void>
  readonly user: ReferenceOrganizationUser
}

export type ReferenceOrganizationOutsider = {
  readonly getBrowserSessionCookie: () => Promise<string>
  readonly membership: null
  readonly role: null
  readonly setPassword: (password: string) => Promise<void>
  readonly user: ReferenceOrganizationUser
}

export type ReferenceOrganizationScenario = {
  readonly admin: ReferenceOrganizationMember<"admin">
  readonly cleanup: () => Promise<void>
  readonly member: ReferenceOrganizationMember<"member">
  readonly organization: ReferenceOrganization
  readonly outsider: ReferenceOrganizationOutsider
  readonly owner: ReferenceOrganizationMember<"owner">
  readonly releaseForLocalMaterialization: () => void
  readonly scopeId: string
}

export type ReferenceOrganizationIdentity = {
  readonly admin: ReferenceOrganizationUser
  readonly member: ReferenceOrganizationUser
  readonly organization: ReferenceOrganization
  readonly outsider: ReferenceOrganizationUser
  readonly owner: ReferenceOrganizationUser
}

export function createReferenceOrganizationIdentityForTesting(input: {
  readonly scopeId: string
}): ReferenceOrganizationIdentity {
  assertReferenceOrganizationScope(input.scopeId)

  return {
    admin: createReferenceUser(input.scopeId, "admin"),
    member: createReferenceUser(input.scopeId, "member"),
    organization: createReferenceOrganization(input.scopeId),
    outsider: createReferenceUser(input.scopeId, null),
    owner: createReferenceUser(input.scopeId, "owner"),
  }
}

type CreatedResourceIds = {
  readonly organizationIds: string[]
  readonly userIds: string[]
}

type ReferenceOrganizationScenarioRuntime = {
  readonly cleanupResources: (resources: CleanupTestDatabaseResourcesInput) => Promise<void>
  readonly ensureDatabaseReady: () => Promise<void>
  readonly getOrganizationHelpers: typeof getOrganizationTestHelpersForTesting
}

type ScenarioLifecycle = {
  readonly pendingCredentialWrites: Set<Promise<void>>
  readonly pendingSessionCookies: Set<Promise<string>>
  state: "active" | "cleaned" | "cleaning" | "materialized"
}

type ReferenceUserDefinition = ReferenceOrganizationUser & {
  readonly role: ReferenceOrganizationRole | null
}

function createReferenceOrganizationAcquisitionError(
  cause: unknown,
  cleanupCause: unknown
): AggregateError {
  return new AggregateError(
    [cause, cleanupCause],
    "Reference organization acquisition failed and cleanup could not complete.",
    { cause }
  )
}

export async function createReferenceOrganizationScenarioForTesting(input: {
  readonly scopeId: string
}): Promise<ReferenceOrganizationScenario> {
  return createReferenceOrganizationScenarioWithRuntimeForTesting(
    input,
    defaultReferenceOrganizationScenarioRuntime
  )
}

export async function createReferenceOrganizationScenarioWithRuntimeForTesting(
  input: {
    readonly scopeId: string
  },
  runtime: ReferenceOrganizationScenarioRuntime
): Promise<ReferenceOrganizationScenario> {
  assertReferenceOrganizationScope(input.scopeId)
  await runtime.ensureDatabaseReady()
  reserveReferenceOrganizationScope(input.scopeId)

  const resources: CreatedResourceIds = {
    organizationIds: [],
    userIds: [],
  }
  const lifecycle: ScenarioLifecycle = {
    pendingCredentialWrites: new Set(),
    pendingSessionCookies: new Set(),
    state: "active",
  }
  const cleanup = createScenarioCleanup(input.scopeId, resources, lifecycle, runtime)

  try {
    const helpers = await runtime.getOrganizationHelpers()
    const identity = createReferenceOrganizationIdentityForTesting(input)
    const expectedOrganization = identity.organization
    const savedOrganization = await helpers.saveOrganization(
      helpers.createOrganization(expectedOrganization)
    )
    if (typeof savedOrganization.id === "string") {
      resources.organizationIds.push(savedOrganization.id)
    }
    if (savedOrganization.id !== expectedOrganization.id) {
      resources.organizationIds.push(expectedOrganization.id)
    }
    const organization = readOrganization(savedOrganization)
    assertCreatedId("organization", organization.id, expectedOrganization.id)

    const ownerUser = await saveReferenceUser(
      helpers,
      { ...identity.owner, role: "owner" },
      resources
    )
    const adminUser = await saveReferenceUser(
      helpers,
      { ...identity.admin, role: "admin" },
      resources
    )
    const memberUser = await saveReferenceUser(
      helpers,
      { ...identity.member, role: "member" },
      resources
    )
    const outsiderUser = await saveReferenceUser(
      helpers,
      { ...identity.outsider, role: null },
      resources
    )

    const owner = await createMemberActor(helpers, organization.id, ownerUser, "owner", lifecycle)
    const admin = await createMemberActor(helpers, organization.id, adminUser, "admin", lifecycle)
    const member = await createMemberActor(
      helpers,
      organization.id,
      memberUser,
      "member",
      lifecycle
    )

    return {
      admin,
      cleanup,
      member,
      organization,
      outsider: createOutsiderActor(outsiderUser, lifecycle),
      owner,
      releaseForLocalMaterialization: () => {
        if (lifecycle.state !== "active") {
          throw new Error("Reference organization scope is no longer active.")
        }
        lifecycle.state = "materialized"
        releaseReferenceOrganizationScope(input.scopeId)
      },
      scopeId: input.scopeId,
    }
  } catch (cause) {
    const [cleanupResult] = await Promise.allSettled([cleanup()])

    if (cleanupResult.status === "rejected") {
      releaseReferenceOrganizationScope(input.scopeId)
      throw createReferenceOrganizationAcquisitionError(cause, cleanupResult.reason)
    }

    throw cause
  }
}

const defaultReferenceOrganizationScenarioRuntime: ReferenceOrganizationScenarioRuntime = {
  cleanupResources: async (resources) => {
    const [{ pool }, { cleanupTestDatabaseResources }] = await Promise.all([
      import("@repo/db/client"),
      import("@repo/db/testing"),
    ])

    await cleanupTestDatabaseResources(pool, resources)
  },
  ensureDatabaseReady: async () => {
    const { env: databaseEnv } = await import("@repo/db/env")

    assertCurrentWorktreeTestDatabaseTarget({
      databaseUrl: databaseEnv.DATABASE_URL,
    })

    const [{ pool }, { assertTestDatabaseReady }] = await Promise.all([
      import("@repo/db/client"),
      import("@repo/db/testing"),
    ])

    await assertTestDatabaseReady(pool)
  },
  getOrganizationHelpers: getOrganizationTestHelpersForTesting,
}

function assertReferenceOrganizationScope(scopeId: string): void {
  if (!referenceOrganizationScopePattern.test(scopeId)) {
    throw new Error(
      "Reference organization scopeId must contain 1-32 lowercase letters, numbers, or hyphens."
    )
  }
}

function reserveReferenceOrganizationScope(scopeId: string): void {
  if (activeReferenceOrganizationScopes.has(scopeId)) {
    throw new Error(`Reference organization scope "${scopeId}" is already active.`)
  }

  activeReferenceOrganizationScopes.add(scopeId)
}

function releaseReferenceOrganizationScope(scopeId: string): void {
  activeReferenceOrganizationScopes.delete(scopeId)
}

function createScenarioCleanup(
  scopeId: string,
  resources: CreatedResourceIds,
  lifecycle: ScenarioLifecycle,
  runtime: ReferenceOrganizationScenarioRuntime
) {
  let cleanupPromise: Promise<void> | undefined

  return (): Promise<void> => {
    cleanupPromise ??= (async () => {
      lifecycle.state = "cleaning"
      await Promise.allSettled([
        ...lifecycle.pendingCredentialWrites,
        ...lifecycle.pendingSessionCookies,
      ])
      await runtime.cleanupResources(resources)
      lifecycle.state = "cleaned"
      releaseReferenceOrganizationScope(scopeId)
    })().catch((cause: unknown) => {
      cleanupPromise = undefined
      throw cause
    })

    return cleanupPromise
  }
}

function createReferenceOrganization(scopeId: string): ReferenceOrganization {
  return {
    id: `authref_org_${scopeId}`,
    name: "Harness Reference Organization",
    slug: `harness-reference-${scopeId}`,
  }
}

function createReferenceUser(
  scopeId: string,
  role: ReferenceOrganizationRole | null
): ReferenceUserDefinition {
  const actor = role ?? "outsider"
  const name = role ? `Reference ${capitalize(role)}` : "Reference Outsider"

  return {
    email: `reference-${actor}-${scopeId}@example.test`,
    emailVerified: true,
    id: `authref_user_${actor}_${scopeId}`,
    image: null,
    name,
    role,
  }
}

async function saveReferenceUser(
  helpers: Awaited<ReturnType<typeof getOrganizationTestHelpersForTesting>>,
  definition: ReferenceUserDefinition,
  resources: CreatedResourceIds
): Promise<ReferenceOrganizationUser> {
  const user = await helpers.saveUser(
    helpers.createUser({
      email: definition.email,
      emailVerified: definition.emailVerified,
      id: definition.id,
      image: definition.image,
      name: definition.name,
    })
  )
  if (typeof user.id === "string") {
    resources.userIds.push(user.id)
  }
  if (user.id !== definition.id) {
    resources.userIds.push(definition.id)
  }
  assertCreatedId(`${definition.role ?? "outsider"} user`, user.id, definition.id)

  return {
    email: user.email,
    emailVerified: user.emailVerified,
    id: user.id,
    image: user.image ?? null,
    name: user.name,
  }
}

async function createMemberActor<Role extends ReferenceOrganizationRole>(
  helpers: Awaited<ReturnType<typeof getOrganizationTestHelpersForTesting>>,
  organizationId: string,
  user: ReferenceOrganizationUser,
  role: Role,
  lifecycle: ScenarioLifecycle
): Promise<ReferenceOrganizationMember<Role>> {
  const membership = readMembership(
    await helpers.addMember({
      organizationId,
      role,
      userId: user.id,
    }),
    role
  )

  return {
    getBrowserSessionCookie: createLazyBrowserSessionCookie(
      {
        organizationId,
        userId: user.id,
      },
      lifecycle
    ),
    membership,
    role,
    setPassword: createPasswordSetter(user.id, lifecycle),
    user,
  }
}

function createOutsiderActor(
  user: ReferenceOrganizationUser,
  lifecycle: ScenarioLifecycle
): ReferenceOrganizationOutsider {
  return {
    getBrowserSessionCookie: createLazyBrowserSessionCookie(
      {
        userId: user.id,
      },
      lifecycle
    ),
    membership: null,
    role: null,
    setPassword: createPasswordSetter(user.id, lifecycle),
    user,
  }
}

function createPasswordSetter(
  userId: string,
  lifecycle: ScenarioLifecycle
): (password: string) => Promise<void> {
  return (password): Promise<void> => {
    if (lifecycle.state !== "active") {
      return Promise.reject(
        new Error("Reference organization credentials are unavailable after cleanup starts.")
      )
    }

    const pendingCredentialWrite = setPasswordForTesting({ password, userId }).then(
      () => {
        lifecycle.pendingCredentialWrites.delete(pendingCredentialWrite)
        return undefined
      },
      (cause: unknown) => {
        lifecycle.pendingCredentialWrites.delete(pendingCredentialWrite)
        throw cause
      }
    )
    lifecycle.pendingCredentialWrites.add(pendingCredentialWrite)

    return pendingCredentialWrite
  }
}

function createLazyBrowserSessionCookie(
  input: {
    readonly organizationId?: string
    readonly userId: string
  },
  lifecycle: ScenarioLifecycle
): () => Promise<string> {
  let cookiePromise: Promise<string> | undefined

  return (): Promise<string> => {
    if (lifecycle.state !== "active") {
      return Promise.reject(
        new Error("Reference organization sessions are unavailable after cleanup starts.")
      )
    }

    if (!cookiePromise) {
      const pendingCookie = createBrowserSessionCookieForTesting(input).then(
        (cookie) => {
          lifecycle.pendingSessionCookies.delete(pendingCookie)
          return cookie
        },
        (cause: unknown) => {
          lifecycle.pendingSessionCookies.delete(pendingCookie)
          cookiePromise = undefined
          throw cause
        }
      )
      cookiePromise = pendingCookie
      lifecycle.pendingSessionCookies.add(pendingCookie)
    }

    return cookiePromise
  }
}

function readOrganization(record: Record<string, unknown>): ReferenceOrganization {
  const { id, name, slug } = record

  if (typeof id !== "string" || typeof name !== "string" || typeof slug !== "string") {
    throw new Error("Better Auth returned an invalid reference organization record.")
  }

  return { id, name, slug }
}

function readMembership<Role extends ReferenceOrganizationRole>(
  record: Record<string, unknown>,
  expectedRole: Role
): ReferenceOrganizationMembership<Role> {
  const { id, organizationId, role, userId } = record

  if (
    typeof id !== "string" ||
    typeof organizationId !== "string" ||
    role !== expectedRole ||
    typeof userId !== "string"
  ) {
    throw new Error("Better Auth returned an invalid reference organization membership.")
  }

  return {
    id,
    organizationId,
    role: expectedRole,
    userId,
  }
}

function assertCreatedId(resource: string, actualId: string, expectedId: string): void {
  if (actualId !== expectedId) {
    throw new Error(`Better Auth did not preserve the scoped ${resource} identifier.`)
  }
}

function capitalize(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`
}
