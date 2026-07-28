import {
  assertTestDatabaseReady,
  cleanupTestDatabaseResources,
  memberBuilder,
  organizationBuilder,
} from "@repo/db/testing"
import {
  assertCurrentWorktreeTestDatabaseTarget,
  loadResolvedHarnessEnv,
} from "@repo/harness/testing/env"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { trustedClientIpHeader } from "./trusted-ingress.js"

type AuthServerModule = typeof import("./server.js")
type DbClientModule = typeof import("@repo/db/client")

const appOrigin = "http://127.0.0.1:4100"
const authOrigin = "http://127.0.0.1:4101"
const email = `self-hosted-http-${crypto.randomUUID()}@example.test`
const password = "self-hosted HTTP password 2026"
const organizationId = `org_${crypto.randomUUID()}`
const scenarioClientIp = "192.0.2.107"
const scenarioRateLimitKeyPattern = `${scenarioClientIp}|%`
const scenarioRateLimitCleanupQuery = 'delete from "rate_limit" where "key" like $1'

let authServer: AuthServerModule
let dbClient: DbClientModule
let userId: string | undefined

beforeAll(async () => {
  loadResolvedHarnessEnv()
  const { env: databaseEnv } = await import("@repo/db/env")
  assertCurrentWorktreeTestDatabaseTarget({
    databaseUrl: databaseEnv.DATABASE_URL,
  })

  process.env.BETTER_AUTH_URL = authOrigin
  process.env.DEPLOYMENT_RUNTIME = "self-hosted"
  process.env.EMAIL_DELIVERY_MODE = "capture"
  process.env.NEXT_PUBLIC_APP_URL = appOrigin
  process.env.NODE_ENV = "production"
  delete process.env.VERCEL_ENV
  delete process.env.VERCEL_RELATED_PROJECTS

  ;[authServer, dbClient] = await Promise.all([import("./server.js"), import("@repo/db/client")])
  await assertTestDatabaseReady(dbClient.pool)
})

afterAll(async () => {
  await dbClient.pool.query(scenarioRateLimitCleanupQuery, [scenarioRateLimitKeyPattern])
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: [organizationId],
    userIds: userId !== undefined && userId.length > 0 ? [userId] : [],
  })
})

describe("self-hosted HTTP browser authentication", () => {
  it("supports sign-up, sign-in, session resolution, organization selection, and logout", async () => {
    const signUpResponse = await requestAuth("/api/auth/sign-up/email", {
      email,
      name: "Self-hosted HTTP User",
      password,
    })

    expect(signUpResponse.status).toBe(200)
    userId = await readResponseUserId(signUpResponse)
    assertHostScopedHttpSessionCookie(signUpResponse)

    const signUpCookie = getSessionCookie(signUpResponse)
    const initialContext = await authServer.resolveApplicationSessionContext({
      cookie: signUpCookie,
    })

    expect(initialContext.user.email).toBe(email)
    expect(initialContext.activeOrganization).toBeNull()

    const signOutAfterSignUp = await requestAuth("/api/auth/sign-out", {}, { cookie: signUpCookie })

    expect(signOutAfterSignUp.status).toBe(200)
    await expect(
      authServer.resolveApplicationSessionContext({ cookie: signUpCookie })
    ).rejects.toMatchObject({
      code: "AUTH_SESSION_UNAUTHENTICATED",
    })

    const signInResponse = await requestAuth("/api/auth/sign-in/email", {
      email,
      password,
    })

    expect(signInResponse.status).toBe(200)
    assertHostScopedHttpSessionCookie(signInResponse)
    const signInCookie = getSessionCookie(signInResponse)

    const organization = await organizationBuilder()
      .id(organizationId)
      .slug(`self-hosted-http-${crypto.randomUUID()}`)
      .insert(dbClient.db)

    await memberBuilder()
      .id(`member_${crypto.randomUUID()}`)
      .forUser({ id: userId })
      .forOrganization(organization)
      .role("member")
      .insert(dbClient.db)

    const switchResponse = await requestAuth(
      "/api/auth/organization/set-active",
      { organizationId },
      { cookie: signInCookie }
    )

    expect(switchResponse.status).toBe(200)
    await expect(
      authServer.resolveApplicationSessionContext({ cookie: signInCookie })
    ).resolves.toMatchObject({
      activeOrganization: { id: organizationId },
      user: { email },
    })

    const signOutResponse = await requestAuth("/api/auth/sign-out", {}, { cookie: signInCookie })

    expect(signOutResponse.status).toBe(200)
    await expect(
      authServer.resolveApplicationSessionContext({ cookie: signInCookie })
    ).rejects.toMatchObject({
      code: "AUTH_SESSION_UNAUTHENTICATED",
    })
  })

  it("cleans up only rate-limit rows owned by this scenario", async () => {
    const client = await dbClient.pool.connect()
    const suffix = crypto.randomUUID()
    const ownedId = `rate_limit_self_hosted_${suffix}`
    const unrelatedId = `rate_limit_unrelated_${suffix}`
    const ownedKey = `${scenarioClientIp}|/cleanup-${suffix}`
    const unrelatedKey = `198.51.100.107|/cleanup-${suffix}`

    await client.query("begin")

    try {
      await client.query(
        `insert into "rate_limit" ("id", "key", "count", "last_request")
         values ($1, $2, 1, $3), ($4, $5, 1, $3)`,
        [ownedId, ownedKey, Date.now(), unrelatedId, unrelatedKey]
      )
      await client.query(scenarioRateLimitCleanupQuery, [scenarioRateLimitKeyPattern])

      const remaining = await client.query<{ id: string; key: string }>(
        `select "id", "key" from "rate_limit"
         where "id" = any($1::text[])`,
        [[ownedId, unrelatedId]]
      )

      expect(remaining.rows).toEqual([{ id: unrelatedId, key: unrelatedKey }])
    } finally {
      await client.query("rollback")
      client.release()
    }
  })
})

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

function requestAuth(
  pathname: string,
  body: Record<string, unknown>,
  options: { readonly cookie?: string } = {}
) {
  const headers = new Headers({
    "content-type": "application/json",
    origin: appOrigin,
    [trustedClientIpHeader]: scenarioClientIp,
  })

  if (options.cookie !== undefined && options.cookie.length > 0) {
    headers.set("cookie", options.cookie)
  }

  return authServer.auth.handler(
    new Request(new URL(pathname, authOrigin), {
      body: JSON.stringify(body),
      headers,
      method: "POST",
    })
  )
}

function assertHostScopedHttpSessionCookie(response: Response): void {
  const setCookie = response.headers
    .getSetCookie()
    .find((value) => value.includes("better-auth.session_token="))

  expect(setCookie).toBeDefined()
  expect(setCookie).toContain("HttpOnly")
  expect(setCookie).toContain("Path=/")
  expect(setCookie).not.toContain("Secure")
  expect(setCookie).not.toMatch(/(?:^|;\s*)Domain=/i)
  expect(setCookie).not.toContain(email)
  expect(setCookie).not.toContain(password)
}

function getSessionCookie(response: Response): string {
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";", 1)[0])
    .find((value) => value?.includes("better-auth.session_token=") === true)

  if (cookie === undefined || cookie.length === 0) {
    throw new Error("Expected a Better Auth session cookie.")
  }

  return cookie
}
