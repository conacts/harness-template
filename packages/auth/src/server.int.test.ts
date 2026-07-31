import {
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
  userBuilder,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { betterAuth } from "better-auth"
import { testUtils } from "better-auth/plugins"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { apiKeyConfigIds } from "./api-key/policy.js"
import { apiKeyConfigDefinitions } from "./api-key/config.js"
import { SessionUnauthenticatedError } from "./session-policy.js"

type AuthServerModule = typeof import("./server.js")
type DbClientModule = typeof import("@repo/db/client")
type EmailTestingModule = typeof import("@repo/email/testing")
type ProductionBetterAuthOptions = AuthServerModule["auth"]["options"]

let authServer: AuthServerModule
let dbClient: DbClientModule
let emailTesting: EmailTestingModule
let testAuth: ReturnType<typeof createTestAuth>

const previewAppBranchOrigin = "https://harness-template-app-git-auth-preview.vercel.app"
const previewAppCustomOrigin = "https://auth-preview.example.test"

const createdOrganizationIds: string[] = []
const createdUserIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  assertHarnessEnv()
  process.env.VERCEL_APP_PROJECT_NAME = "harness-template-app"
  process.env.EMAIL_DELIVERY_MODE = "capture"
  process.env.VERCEL_ENV = "preview"
  process.env.NODE_ENV = "production"
  process.env.VERCEL_RELATED_PROJECTS = JSON.stringify([
    {
      project: {
        id: "prj_app",
        name: "harness-template-app",
      },
      production: {},
      preview: {
        branch: previewAppBranchOrigin,
        customEnvironment: previewAppCustomOrigin,
      },
    },
  ])
  const [authModule, databaseModule, emailTestingModule] = await Promise.all([
    import("./server.js"),
    import("@repo/db/client"),
    import("@repo/email/testing"),
  ])

  authServer = authModule
  dbClient = databaseModule
  emailTesting = emailTestingModule
  testAuth = createTestAuth(authModule.auth.options)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  emailTesting.clearLocalCapturedEmails()
  await dbClient.pool.query('delete from "rate_limit"')
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
    userIds: createdUserIds,
  })

  createdOrganizationIds.length = 0
  createdUserIds.length = 0
})

describe("Better Auth API keys", () => {
  it.each([
    ["POST", "/api-key/create"],
    ["POST", "/api-key/delete"],
    ["GET", "/api-key/get"],
    ["GET", "/api-key/list"],
    ["POST", "/api-key/update"],
    ["POST", "/api-key/verify"],
  ])("disables the raw %s %s API key endpoint", async (method, path) => {
    for (const suffix of ["", "/"]) {
      const response = await authServer.auth.handler(
        new Request(new URL(`/api/auth${path}${suffix}`, process.env.BETTER_AUTH_URL), { method })
      )

      expect(response.status).toBe(404)
    }
  })

  it("persists, audits, expires, and revokes product-managed organization keys", async () => {
    const { testOrganization, testUser } = await createAdminOrganizationFixture({
      emailPrefix: "product-api-key",
      name: "Product API Key Admin",
      slugPrefix: "product-api-key",
    })
    const headers = await createActiveOrganizationSession(testUser.id, testOrganization.id)
    const actor = await authServer.resolveSessionActor({
      cookie: headers.get("cookie"),
      organizationId: testOrganization.id,
      permissions: { apiKey: ["create", "delete", "read", "update"] },
    })
    const created = await authServer.createOrganizationApiKey(actor, {
      configId: apiKeyConfigIds.orgTest,
      expiresIn: 86_400,
      name: "Product integration key",
      permissions: {
        member: ["read", "read"],
        organization: ["read"],
      },
    })

    expect(created.key).toMatch(/^org_test_/)
    expect(created.permissions).toEqual({
      member: ["read"],
      organization: ["read"],
    })

    const listed = await authServer.listOrganizationApiKeys(actor, { headers })

    expect(listed.apiKeys).toHaveLength(1)
    const [listedApiKey] = listed.apiKeys

    if (!listedApiKey) {
      throw new Error("Expected the created organization API key to be listed.")
    }

    expect(listedApiKey).toMatchObject({
      configId: apiKeyConfigIds.orgTest,
      enabled: true,
      id: created.id,
      referenceId: testOrganization.id,
    })
    expect("key" in listedApiKey).toBe(false)

    const auditAfterCreate = await dbClient.pool.query<{
      action: string
      metadata: Record<string, unknown>
    }>(
      `select "action", "metadata_json" as "metadata" from "audit_event" where "organization_id" = $1 order by "created_at"`,
      [testOrganization.id]
    )

    expect(auditAfterCreate.rows).toEqual([
      {
        action: "api_key.created",
        metadata: {
          configId: apiKeyConfigIds.orgTest,
          expiresAt: created.expiresAt,
          permissionCount: 2,
          prefix: created.prefix,
        },
      },
    ])
    expect(JSON.stringify(auditAfterCreate.rows)).not.toContain(created.key)

    const updated = await authServer.updateOrganizationApiKey(
      actor,
      {
        expiresIn: 172_800,
        keyId: created.id,
        name: "Renamed product integration key",
        permissions: { workspace: ["read"] },
      },
      { headers }
    )

    expect(updated).toMatchObject({
      id: created.id,
      name: "Renamed product integration key",
      permissions: { workspace: ["read"] },
    })

    const expiring = await authServer.createManagedApiKey({
      configId: apiKeyConfigIds.orgTest,
      expiresIn: 86_400,
      name: "Expiring integration key",
      organizationId: testOrganization.id,
      permissions: { organization: ["read"] },
      userId: testUser.id,
    })
    await dbClient.pool.query(
      `update "apikey" set "expires_at" = now() - interval '1 minute' where "id" = $1`,
      [expiring.id]
    )

    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)

    try {
      await expect(
        authServer.verifyApiKey({
          configId: apiKeyConfigIds.orgTest,
          key: expiring.key,
          permissions: { organization: ["read"] },
        })
      ).resolves.toBeNull()
    } finally {
      consoleError.mockRestore()
    }

    const revoked = await authServer.revokeOrganizationApiKey(
      actor,
      { keyId: created.id },
      { headers }
    )

    expect(revoked.enabled).toBe(false)
    await expect(
      dbClient.pool.query<{ action: string }>(
        `select "action" from "audit_event" where "organization_id" = $1 order by "created_at"`,
        [testOrganization.id]
      )
    ).resolves.toMatchObject({
      rows: [
        { action: "api_key.created" },
        { action: "api_key.updated" },
        { action: "api_key.revoked" },
      ],
    })
  })

  it("keeps organization management isolated across real Better Auth sessions", async () => {
    const owner = await createAdminOrganizationFixture({
      emailPrefix: "api-key-owner-a",
      name: "API Key Owner A",
      slugPrefix: "api-key-owner-a",
    })
    const other = await createAdminOrganizationFixture({
      emailPrefix: "api-key-owner-b",
      name: "API Key Owner B",
      slugPrefix: "api-key-owner-b",
    })
    const ownerHeaders = await createActiveOrganizationSession(
      owner.testUser.id,
      owner.testOrganization.id
    )
    const ownerActor = await authServer.resolveSessionActor({
      cookie: ownerHeaders.get("cookie"),
      organizationId: owner.testOrganization.id,
      permissions: { apiKey: ["delete", "read", "update"] },
    })
    const otherKey = await authServer.createManagedApiKey({
      configId: apiKeyConfigIds.orgTest,
      name: "Other organization key",
      organizationId: other.testOrganization.id,
      permissions: { organization: ["read"] },
      userId: other.testUser.id,
    })

    await expect(
      authServer.listOrganizationApiKeys(ownerActor, { headers: ownerHeaders })
    ).resolves.toMatchObject({ apiKeys: [], total: 0 })
    await expect(
      authServer.updateOrganizationApiKey(
        ownerActor,
        { keyId: otherKey.id, name: "Cross-organization update" },
        { headers: ownerHeaders }
      )
    ).rejects.toMatchObject({ code: "AUTH_API_KEY_NOT_FOUND" })
    await expect(
      authServer.revokeOrganizationApiKey(
        ownerActor,
        { keyId: otherKey.id },
        { headers: ownerHeaders }
      )
    ).rejects.toMatchObject({ code: "AUTH_API_KEY_NOT_FOUND" })
    await expect(
      authServer.verifyApiKey({
        key: otherKey.key,
        permissions: { organization: ["read"] },
      })
    ).resolves.toMatchObject({
      apiKeyId: otherKey.id,
      organizationId: other.testOrganization.id,
    })
  })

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
    const expirationDurationMs =
      new Date(createdKey.expiresAt ?? 0).getTime() - new Date(createdKey.createdAt).getTime()
    const configuredExpirationMs = apiKeyConfigDefinitions.orgTest.keyExpirationSeconds * 1_000
    expect(Math.abs(expirationDurationMs - configuredExpirationMs)).toBeLessThanOrEqual(1_000)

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
    const [listedApiKey] = listed.apiKeys

    if (!listedApiKey) {
      throw new Error("Expected the created managed API key to be listed.")
    }

    expect(listedApiKey).toMatchObject({
      configId: apiKeyConfigIds.orgTest,
      enabled: true,
      id: createdKey.id,
      referenceId: testOrganization.id,
      referenceType: "organization",
    })
    expect("key" in listedApiKey).toBe(false)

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

describe("Better Auth email and password", () => {
  it("creates an account and signs in through the production HTTP boundary", async () => {
    const suffix = crypto.randomUUID()
    const email = `password-${suffix}@example.test`
    const password = "correct horse battery staple"
    const origin = readRequiredHarnessEnv("NEXT_PUBLIC_APP_URL")
    const authBaseUrl = readRequiredHarnessEnv("BETTER_AUTH_URL")

    const signUpResponse = await authServer.auth.handler(
      new Request(new URL("/api/auth/sign-up/email", authBaseUrl), {
        body: JSON.stringify({
          email,
          name: "Password Test User",
          password,
        }),
        headers: {
          "content-type": "application/json",
          origin,
        },
        method: "POST",
      })
    )

    expect(signUpResponse.status).toBe(200)
    createdUserIds.push(await readResponseUserId(signUpResponse))

    const rateLimitRows = await dbClient.pool.query<{ count: number }>(
      'select "count" from "rate_limit"'
    )

    expect(rateLimitRows.rows.some((row) => row.count >= 1)).toBe(true)

    const signInResponse = await authServer.auth.handler(
      new Request(new URL("/api/auth/sign-in/email", authBaseUrl), {
        body: JSON.stringify({ email, password }),
        headers: {
          "content-type": "application/json",
          origin,
        },
        method: "POST",
      })
    )

    expect(signInResponse.status).toBe(200)
    expect(signInResponse.headers.get("set-cookie")).toContain("better-auth.session_token=")

    const rejectedResponse = await authServer.auth.handler(
      new Request(new URL("/api/auth/sign-in/email", authBaseUrl), {
        body: JSON.stringify({ email, password: "incorrect password" }),
        headers: {
          "content-type": "application/json",
          origin,
        },
        method: "POST",
      })
    )

    expect(rejectedResponse.status).toBe(401)
  })
})

describe("Better Auth organization invitation email", () => {
  it("captures a rendered expiring invitation through the local email boundary", async () => {
    const { testOrganization, testUser } = await createAdminOrganizationFixture({
      emailPrefix: "invitation-email",
      name: "Invitation Owner",
      slugPrefix: "invitation-email",
    })
    const headers = await createActiveOrganizationSession(testUser.id, testOrganization.id)
    const recipientEmail = `invitee-${crypto.randomUUID()}@example.test`

    const invitation = await authServer.auth.api.createInvitation({
      body: {
        email: recipientEmail,
        organizationId: testOrganization.id,
        role: "member",
      },
      headers,
    })

    const captured = emailTesting.listLocalCapturedEmails()

    expect(captured).toHaveLength(1)
    expect(captured[0]).toMatchObject({
      from: "Harness Template <no-reply@harness.local>",
      subject: `Join ${testOrganization.name} on Harness Template`,
      to: recipientEmail,
    })
    expect(captured[0]?.html).toContain("Accept invitation")
    expect(captured[0]?.html).toContain(`/accept-invitation?id=${invitation.id}`)
    expect(captured[0]?.text).toContain("This invitation expires at")
    expect(captured[0]?.idempotencyKey).not.toContain(invitation.id)
  })

  it("lets a new invited user create an account and accept the invitation", async () => {
    const { testOrganization, testUser } = await createAdminOrganizationFixture({
      emailPrefix: "invitation-new-user-owner",
      name: "Invitation Owner",
      slugPrefix: "invitation-new-user",
    })
    const ownerHeaders = await createActiveOrganizationSession(testUser.id, testOrganization.id)
    const recipientEmail = `invitee-${crypto.randomUUID()}@example.test`
    const invitation = await authServer.auth.api.createInvitation({
      body: {
        email: recipientEmail,
        organizationId: testOrganization.id,
        role: "member",
      },
      headers: ownerHeaders,
    })
    const otherUser = await createPasswordAccountSession(
      `other-invitee-${crypto.randomUUID()}@example.test`,
      "Other New User"
    )
    const mismatchedResponse = await requestInvitationAcceptance(
      invitation.id,
      otherUser.sessionCookie
    )

    expect(mismatchedResponse.status).toBe(403)

    const invitedUser = await createPasswordAccountSession(recipientEmail, "Invited New User")
    const acceptResponse = await requestInvitationAcceptance(
      invitation.id,
      invitedUser.sessionCookie
    )

    expect(acceptResponse.status).toBe(200)
    const membership = await dbClient.pool.query<{ role: string }>(
      `select "role" from "member" where "user_id" = $1 and "organization_id" = $2`,
      [invitedUser.userId, testOrganization.id]
    )

    expect(membership.rows).toEqual([{ role: "member" }])
    const auditResult = await dbClient.pool.query<{
      action: string
      actor_id: string
      outcome: string
      resource_id: string
      resource_type: string
    }>(
      `select "action", "actor_id", "outcome", "resource_id", "resource_type"
         from "audit_event"
         where "organization_id" = $1 and "action" = $2`,
      [testOrganization.id, "organization.invitation.accepted"]
    )
    const acceptedAudit = auditResult.rows[0]
    expect(acceptedAudit).toMatchObject({
      action: "organization.invitation.accepted",
      actor_id: invitedUser.userId,
      outcome: "success",
      resource_type: "organization-invitation",
    })
    expect(acceptedAudit?.resource_id).toMatch(/^[a-f0-9]{64}$/)
  })
})

describe("Better Auth browser session actors", () => {
  it("creates and activates an owner organization with required audit history", async () => {
    const suffix = crypto.randomUUID()
    const testUser = await userBuilder()
      .id(`user_organization_create_${suffix}`)
      .email(`organization-create-${suffix}@example.test`)
      .name("Organization Creator")
      .insert(dbClient.db)
    createdUserIds.push(testUser.id)

    const context = await testAuth.$context
    const login = await context.test.login({ userId: testUser.id })
    const slug = `created-organization-${suffix}`
    const response = await requestOrganizationMutation(
      "/api/auth/organization/create",
      {
        keepCurrentActiveOrganization: false,
        name: "Created Organization",
        slug,
      },
      login.headers
    )

    expect(response.status).toBe(200)
    const organizationId = await readResponseOrganizationId(response)
    createdOrganizationIds.push(organizationId)

    const applicationContext = await authServer.resolveApplicationSessionContext({
      cookie: login.headers.get("cookie"),
    })

    expect(applicationContext.activeOrganization).toMatchObject({
      id: organizationId,
      name: "Created Organization",
      slug,
    })
    expect(applicationContext.actor).toMatchObject({
      membership: {
        role: "owner",
      },
      organizationId,
      userId: testUser.id,
    })
    await expect(
      dbClient.pool.query<{ action: string; actor_id: string; resource_id: string }>(
        `select "action", "actor_id", "resource_id"
           from "audit_event"
           where "organization_id" = $1 and "action" = $2`,
        [organizationId, "organization.created"]
      )
    ).resolves.toMatchObject({
      rows: [
        {
          action: "organization.created",
          actor_id: testUser.id,
          resource_id: organizationId,
        },
      ],
    })
  })

  it("resolves an active organization member through a signed Better Auth cookie", async () => {
    const { testOrganization, testUser } = await createAdminOrganizationFixture({
      emailPrefix: "session-actor",
      name: "Session Actor User",
      slugPrefix: "session-actor",
    })
    const headers = await createActiveOrganizationSession(testUser.id, testOrganization.id)

    const actor = await authServer.resolveSessionActor({
      cookie: headers.get("cookie"),
      organizationId: testOrganization.id,
      permissions: {
        workspace: ["create", "read"],
      },
    })

    expect(actor).toMatchObject({
      actorType: "user",
      membership: {
        role: "admin",
      },
      organizationId: testOrganization.id,
      userId: testUser.id,
    })
    expect(actor.permissions.workspace).toEqual(["create", "delete", "read", "update"])
    expect(actor).not.toHaveProperty("sessionId")
    expect(actor).not.toHaveProperty("token")
  })

  it("returns typed session, tenant, membership, and permission failures", async () => {
    const { testOrganization, testUser } = await createMemberOrganizationFixture({
      emailPrefix: "session-deny",
      name: "Session Deny User",
      slugPrefix: "session-deny",
    })
    const headers = await createActiveOrganizationSession(testUser.id, testOrganization.id)

    await expect(authServer.resolveSessionActor({ cookie: null })).rejects.toBeInstanceOf(
      SessionUnauthenticatedError
    )

    await expect(
      authServer.resolveSessionActor({
        cookie: headers.get("cookie"),
        organizationId: "org_outside_session",
      })
    ).rejects.toMatchObject({
      code: "AUTH_SESSION_ORGANIZATION_MISMATCH",
    })

    await expect(
      authServer.resolveSessionActor({
        cookie: headers.get("cookie"),
        permissions: {
          workspace: ["create"],
        },
      })
    ).rejects.toMatchObject({
      code: "AUTH_SESSION_PERMISSION_DENIED",
    })

    await dbClient.pool.query(
      `delete from "member" where "user_id" = $1 and "organization_id" = $2`,
      [testUser.id, testOrganization.id]
    )

    await expect(
      authServer.resolveSessionActor({ cookie: headers.get("cookie") })
    ).rejects.toMatchObject({
      code: "AUTH_SESSION_MEMBERSHIP_INACTIVE",
    })
  })

  it("persists an allowlisted preview-origin organization switch and rejects foreign origins", async () => {
    const first = await createAdminOrganizationFixture({
      emailPrefix: "application-context",
      name: "Application Context User",
      slugPrefix: "application-context-primary",
    })
    const secondOrganization = await organizationBuilder()
      .id(`org_${crypto.randomUUID()}`)
      .slug(`application-context-secondary-${crypto.randomUUID()}`)
      .insert(dbClient.db)

    await memberBuilder()
      .id(`member_${crypto.randomUUID()}`)
      .forUser(first.testUser)
      .forOrganization(secondOrganization)
      .role("member")
      .insert(dbClient.db)

    createdOrganizationIds.push(secondOrganization.id)

    const headers = await createActiveOrganizationSession(
      first.testUser.id,
      first.testOrganization.id
    )
    const initialContext = await authServer.resolveApplicationSessionContext({
      cookie: headers.get("cookie"),
    })

    expect(initialContext.activeOrganization?.id).toBe(first.testOrganization.id)
    expect(initialContext.organizations.map(({ id }) => id)).toEqual(
      expect.arrayContaining([first.testOrganization.id, secondOrganization.id])
    )
    expect(initialContext.actor?.membership.role).toBe("admin")

    const acceptedResponse = await requestOrganizationSwitch({
      organizationId: secondOrganization.id,
      origin: previewAppBranchOrigin,
      sessionHeaders: headers,
    })

    expect(acceptedResponse.status).toBe(200)

    const switchedContext = await authServer.resolveApplicationSessionContext({
      cookie: headers.get("cookie"),
    })

    expect(switchedContext.activeOrganization?.id).toBe(secondOrganization.id)
    expect(switchedContext.actor?.membership.role).toBe("member")

    const rejectedResponse = await requestOrganizationSwitch({
      organizationId: first.testOrganization.id,
      origin: "https://foreign.example.test",
      sessionHeaders: headers,
    })

    expect(rejectedResponse.status).toBe(403)
    await expect(rejectedResponse.json()).resolves.toMatchObject({
      code: "INVALID_ORIGIN",
    })
  })
})

describe("Better Auth application settings", () => {
  it("persists account and organization updates, audits organization changes, and denies members", async () => {
    const admin = await createAdminOrganizationFixture({
      emailPrefix: "settings-admin",
      name: "Settings Admin",
      slugPrefix: "settings-admin",
    })
    const adminHeaders = await createActiveOrganizationSession(
      admin.testUser.id,
      admin.testOrganization.id
    )

    const accountResponse = await requestAccountUpdate("Updated Settings Admin", adminHeaders)
    const organizationResponse = await requestOrganizationUpdate(
      admin.testOrganization.id,
      "Updated Settings Organization",
      adminHeaders
    )

    expect(accountResponse.status).toBe(200)
    expect(organizationResponse.status).toBe(200)
    await expect(
      dbClient.pool.query<{ name: string }>(`select "name" from "user" where "id" = $1`, [
        admin.testUser.id,
      ])
    ).resolves.toMatchObject({ rows: [{ name: "Updated Settings Admin" }] })
    await expect(
      dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
        admin.testOrganization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ name: "Updated Settings Organization" }] })
    await expect(
      dbClient.pool.query<{ action: string; actor_id: string; resource_id: string }>(
        `select "action", "actor_id", "resource_id" from "audit_event" where "organization_id" = $1`,
        [admin.testOrganization.id]
      )
    ).resolves.toMatchObject({
      rows: [
        {
          action: "organization.profile.updated",
          actor_id: admin.testUser.id,
          resource_id: admin.testOrganization.id,
        },
      ],
    })

    const member = await createMemberOrganizationFixture({
      emailPrefix: "settings-member",
      name: "Settings Member",
      slugPrefix: "settings-member",
    })
    const memberHeaders = await createActiveOrganizationSession(
      member.testUser.id,
      member.testOrganization.id
    )
    const deniedResponse = await requestOrganizationUpdate(
      member.testOrganization.id,
      "Denied Organization Name",
      memberHeaders
    )

    expect(deniedResponse.status).toBe(403)
    await expect(
      dbClient.pool.query<{ name: string }>(`select "name" from "organization" where "id" = $1`, [
        member.testOrganization.id,
      ])
    ).resolves.toMatchObject({ rows: [{ name: member.testOrganization.name }] })
    await expect(
      dbClient.pool.query(`select "id" from "audit_event" where "organization_id" = $1`, [
        member.testOrganization.id,
      ])
    ).resolves.toMatchObject({ rows: [] })
  })
})

describe("Better Auth organization access settings", () => {
  it("persists member and invitation lifecycles with allow and deny audit history", async () => {
    const admin = await createAdminOrganizationFixture({
      emailPrefix: "access-admin",
      name: "Access Admin",
      slugPrefix: "access-admin",
    })
    const targetUser = await userBuilder()
      .id(`user_${crypto.randomUUID()}`)
      .email(`access-member-${crypto.randomUUID()}@example.test`)
      .name("Access Member")
      .insert(dbClient.db)
    const targetMember = await memberBuilder()
      .id(`member_${crypto.randomUUID()}`)
      .forUser(targetUser)
      .forOrganization(admin.testOrganization)
      .role("member")
      .insert(dbClient.db)
    createdUserIds.push(targetUser.id)

    const adminHeaders = await createActiveOrganizationSession(
      admin.testUser.id,
      admin.testOrganization.id
    )
    const memberHeaders = await createActiveOrganizationSession(
      targetUser.id,
      admin.testOrganization.id
    )
    const recipientEmail = `access-invitee-${crypto.randomUUID()}@example.test`

    const deniedInvite = await requestOrganizationMutation(
      "/api/auth/organization/invite-member",
      {
        email: `denied-${crypto.randomUUID()}@example.test`,
        organizationId: admin.testOrganization.id,
        role: "member",
      },
      memberHeaders
    )
    const deniedRoleUpdate = await requestOrganizationMutation(
      "/api/auth/organization/update-member-role",
      {
        memberId: targetMember.id,
        organizationId: admin.testOrganization.id,
        role: "admin",
      },
      memberHeaders
    )

    expect(deniedInvite.status).toBe(403)
    expect(deniedRoleUpdate.status).toBe(403)

    const inviteResponse = await requestOrganizationMutation(
      "/api/auth/organization/invite-member",
      {
        email: recipientEmail,
        organizationId: admin.testOrganization.id,
        role: "member",
      },
      adminHeaders
    )
    expect(inviteResponse.status).toBe(200)
    const invitation = await readInvitationResponse(inviteResponse)
    expect(invitation.status).toBe("pending")
    expect(emailTesting.listLocalCapturedEmails()).toHaveLength(1)

    const updateResponse = await requestOrganizationMutation(
      "/api/auth/organization/update-member-role",
      {
        memberId: targetMember.id,
        organizationId: admin.testOrganization.id,
        role: "admin",
      },
      adminHeaders
    )
    const cancelResponse = await requestOrganizationMutation(
      "/api/auth/organization/cancel-invitation",
      { invitationId: invitation.id },
      adminHeaders
    )
    const removeResponse = await requestOrganizationMutation(
      "/api/auth/organization/remove-member",
      {
        memberIdOrEmail: targetMember.id,
        organizationId: admin.testOrganization.id,
      },
      adminHeaders
    )

    expect(updateResponse.status).toBe(200)
    expect(cancelResponse.status).toBe(200)
    expect(removeResponse.status).toBe(200)
    await expect(
      dbClient.pool.query(`select "id" from "member" where "id" = $1`, [targetMember.id])
    ).resolves.toMatchObject({ rows: [] })
    await expect(
      dbClient.pool.query<{ status: string }>(`select "status" from "invitation" where "id" = $1`, [
        invitation.id,
      ])
    ).resolves.toMatchObject({ rows: [{ status: "canceled" }] })

    const events = await dbClient.pool.query<{
      action: string
      actor_id: string
      metadata_json: unknown
      outcome: string
      resource_id: string
      resource_type: string
    }>(
      `select "action", "actor_id", "metadata_json", "outcome", "resource_id", "resource_type"
       from "audit_event"
       where "organization_id" = $1
       order by "created_at" asc`,
      [admin.testOrganization.id]
    )

    expect(events.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "organization.invitation.sent",
          actor_id: targetUser.id,
          outcome: "denied",
          resource_id: admin.testOrganization.id,
          resource_type: "organization",
        }),
        expect.objectContaining({
          action: "organization.member.role.updated",
          actor_id: targetUser.id,
          outcome: "denied",
        }),
        expect.objectContaining({
          action: "organization.invitation.sent",
          actor_id: admin.testUser.id,
          outcome: "success",
          resource_type: "organization-invitation",
        }),
        expect.objectContaining({
          action: "organization.member.role.updated",
          actor_id: admin.testUser.id,
          outcome: "success",
          resource_id: targetMember.id,
        }),
        expect.objectContaining({
          action: "organization.invitation.canceled",
          actor_id: admin.testUser.id,
          outcome: "success",
          resource_type: "organization-invitation",
        }),
        expect.objectContaining({
          action: "organization.member.removed",
          actor_id: admin.testUser.id,
          outcome: "success",
          resource_id: targetMember.id,
        }),
      ])
    )
    expect(events.rows.every((event) => event.metadata_json === null)).toBe(true)
    expect(JSON.stringify(events.rows)).not.toContain(invitation.id)
    expect(JSON.stringify(events.rows)).not.toContain(recipientEmail)
  })
})

async function createAdminOrganizationFixture(options: {
  emailPrefix: string
  name: string
  slugPrefix: string
}) {
  return createOrganizationFixture(options, "admin")
}

async function createMemberOrganizationFixture(options: {
  emailPrefix: string
  name: string
  slugPrefix: string
}) {
  return createOrganizationFixture(options, "member")
}

async function createOrganizationFixture(
  options: {
    emailPrefix: string
    name: string
    slugPrefix: string
  },
  role: "admin" | "member"
) {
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
    .role(role)
    .insert(dbClient.db)

  createdUserIds.push(testUser.id)
  createdOrganizationIds.push(testOrganization.id)

  return {
    testOrganization,
    testUser,
  }
}

async function createActiveOrganizationSession(userId: string, organizationId: string) {
  const context = await testAuth.$context
  const login = await context.test.login({ userId })

  await testAuth.api.setActiveOrganization({
    body: {
      organizationId,
    },
    headers: login.headers,
  })

  return login.headers
}

function createTestAuth(options: ProductionBetterAuthOptions) {
  return betterAuth({
    ...options,
    plugins: [...options.plugins, testUtils()] as const,
  })
}

async function createPasswordAccountSession(email: string, name: string) {
  const response = await authServer.auth.handler(
    new Request(new URL("/api/auth/sign-up/email", readRequiredHarnessEnv("BETTER_AUTH_URL")), {
      body: JSON.stringify({
        email,
        name,
        password: "correct horse battery staple",
      }),
      headers: {
        "content-type": "application/json",
        origin: readRequiredHarnessEnv("NEXT_PUBLIC_APP_URL"),
      },
      method: "POST",
    })
  )

  if (!response.ok) {
    throw new Error(`Expected test account creation to succeed, received ${response.status}.`)
  }

  const userId = await readResponseUserId(response)
  const sessionCookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .find((value) => value?.includes("better-auth.session_token=") === true)

  if (sessionCookie === undefined || sessionCookie.length === 0) {
    throw new Error("Expected test account creation to return a Better Auth session cookie.")
  }

  createdUserIds.push(userId)

  return { sessionCookie, userId }
}

async function readResponseUserId(response: Response): Promise<string> {
  const body: unknown = await response.json()

  if (
    typeof body !== "object" ||
    body === null ||
    !("user" in body) ||
    typeof body.user !== "object" ||
    body.user === null ||
    !("id" in body.user) ||
    typeof body.user.id !== "string"
  ) {
    throw new Error("Expected the authentication response to contain a user id.")
  }

  return body.user.id
}

async function readResponseOrganizationId(response: Response): Promise<string> {
  const body: unknown = await response.json()

  if (
    typeof body !== "object" ||
    body === null ||
    !("id" in body) ||
    typeof body.id !== "string" ||
    body.id.length === 0
  ) {
    throw new Error("Expected the organization response to contain an organization id.")
  }

  return body.id
}

async function readInvitationResponse(
  response: Response
): Promise<{ readonly id: string; readonly status: string }> {
  const body: unknown = await response.json()

  if (
    typeof body !== "object" ||
    body === null ||
    !("id" in body) ||
    typeof body.id !== "string" ||
    !("status" in body) ||
    typeof body.status !== "string"
  ) {
    throw new Error("Expected the organization response to contain invitation metadata.")
  }

  return {
    id: body.id,
    status: body.status,
  }
}

function requestInvitationAcceptance(invitationId: string, sessionCookie: string) {
  return authServer.auth.handler(
    new Request(
      new URL(
        "/api/auth/organization/accept-invitation",
        readRequiredHarnessEnv("BETTER_AUTH_URL")
      ),
      {
        body: JSON.stringify({ invitationId }),
        headers: {
          "content-type": "application/json",
          cookie: sessionCookie,
          origin: readRequiredHarnessEnv("NEXT_PUBLIC_APP_URL"),
        },
        method: "POST",
      }
    )
  )
}

function requestOrganizationSwitch(options: {
  organizationId: string
  origin: string
  sessionHeaders: Headers
}) {
  const headers = new Headers(options.sessionHeaders)
  headers.set("content-type", "application/json")
  headers.set("origin", options.origin)

  return authServer.auth.handler(
    new Request(
      new URL("/api/auth/organization/set-active", readRequiredHarnessEnv("BETTER_AUTH_URL")),
      {
        body: JSON.stringify({ organizationId: options.organizationId }),
        headers,
        method: "POST",
      }
    )
  )
}

function requestAccountUpdate(name: string, sessionHeaders: Headers) {
  const headers = new Headers(sessionHeaders)
  headers.set("content-type", "application/json")
  headers.set("origin", readRequiredHarnessEnv("NEXT_PUBLIC_APP_URL"))

  return authServer.auth.handler(
    new Request(new URL("/api/auth/update-user", readRequiredHarnessEnv("BETTER_AUTH_URL")), {
      body: JSON.stringify({ name }),
      headers,
      method: "POST",
    })
  )
}

function requestOrganizationUpdate(organizationId: string, name: string, sessionHeaders: Headers) {
  const headers = new Headers(sessionHeaders)
  headers.set("content-type", "application/json")
  headers.set("origin", readRequiredHarnessEnv("NEXT_PUBLIC_APP_URL"))

  return authServer.auth.handler(
    new Request(
      new URL("/api/auth/organization/update", readRequiredHarnessEnv("BETTER_AUTH_URL")),
      {
        body: JSON.stringify({ data: { name }, organizationId }),
        headers,
        method: "POST",
      }
    )
  )
}

function requestOrganizationMutation(
  pathname: string,
  body: Record<string, unknown>,
  sessionHeaders: Headers
) {
  const headers = new Headers(sessionHeaders)
  headers.set("content-type", "application/json")
  headers.set("origin", readRequiredHarnessEnv("NEXT_PUBLIC_APP_URL"))

  return authServer.auth.handler(
    new Request(new URL(pathname, readRequiredHarnessEnv("BETTER_AUTH_URL")), {
      body: JSON.stringify(body),
      headers,
      method: "POST",
    })
  )
}

function readRequiredHarnessEnv(key: "BETTER_AUTH_URL" | "NEXT_PUBLIC_APP_URL"): string {
  const value = process.env[key]

  if (value === undefined || value.length === 0) {
    throw new Error(`Auth integration tests require ${key}. Run pnpm runtime:setup before testing.`)
  }

  return value
}

function assertHarnessEnv(): void {
  const missing = [
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "DATABASE_URL",
    "NEXT_PUBLIC_APP_URL",
  ].filter((key) => {
    const value = process.env[key]
    return value === undefined || value.length === 0
  })

  if (missing.length > 0) {
    throw new Error(
      `Auth integration tests require worktree runtime env. Run pnpm runtime:setup before testing. Missing: ${missing.join(", ")}.`
    )
  }
}
