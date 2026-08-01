import { betterAuth } from "better-auth"
import { testUtils } from "better-auth/plugins"

let testAuthPromise: ReturnType<typeof createTestAuthForTesting> | undefined

export async function createBrowserSessionCookieForTesting(input: {
  readonly organizationId?: string
  readonly userId: string
}): Promise<string> {
  assertOptionalOrganizationId(input.organizationId)
  const testAuth = await getTestAuthForTesting()
  const context = await testAuth.$context
  const login = await context.test.login({ userId: input.userId })

  if (input.organizationId !== undefined) {
    await testAuth.api.setActiveOrganization({
      body: {
        organizationId: input.organizationId,
      },
      headers: login.headers,
    })
  }

  const cookie = login.headers.get("cookie")

  if (cookie === null || cookie.length === 0) {
    throw new Error("Better Auth test login did not return a browser session cookie.")
  }

  return cookie
}

export async function createSignedBrowserSessionForTesting(input: {
  readonly organizationId: string
  readonly userId: string
}): Promise<string> {
  return createBrowserSessionCookieForTesting(input)
}

export async function setPasswordForTesting(input: {
  readonly password: string
  readonly userId: string
}): Promise<void> {
  const testAuth = await getTestAuthForTesting()
  const context = await testAuth.$context
  const login = await context.test.login({ userId: input.userId })

  try {
    await testAuth.api.setPassword({
      body: { newPassword: input.password },
      headers: login.headers,
    })
  } finally {
    await testAuth.api.signOut({ headers: login.headers })
  }
}

export async function getOrganizationTestHelpersForTesting() {
  const testAuth = await getTestAuthForTesting()
  const context = await testAuth.$context
  const testHelpers = context.test

  if (!testHelpers.addMember || !testHelpers.createOrganization || !testHelpers.saveOrganization) {
    throw new Error("Better Auth organization test helpers are unavailable.")
  }

  return {
    addMember: testHelpers.addMember.bind(testHelpers),
    createOrganization: testHelpers.createOrganization.bind(testHelpers),
    createUser: testHelpers.createUser.bind(testHelpers),
    saveOrganization: testHelpers.saveOrganization.bind(testHelpers),
    saveUser: testHelpers.saveUser.bind(testHelpers),
  }
}

function getTestAuthForTesting() {
  testAuthPromise ??= createTestAuthForTesting().catch((cause: unknown) => {
    testAuthPromise = undefined
    throw cause
  })

  return testAuthPromise
}

function assertOptionalOrganizationId(organizationId: string | undefined): void {
  if (organizationId?.length === 0) {
    throw new Error("Better Auth test session organizationId must be non-empty when provided.")
  }
}

async function createTestAuthForTesting() {
  const { auth } = await import("../better-auth.js")

  return betterAuth({
    ...auth.options,
    plugins: [...auth.options.plugins, testUtils()] as const,
  })
}
