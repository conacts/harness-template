import { betterAuth } from "better-auth"
import { testUtils } from "better-auth/plugins"

import { auth } from "../better-auth.js"

const testAuth = betterAuth({
  ...auth.options,
  plugins: [...auth.options.plugins, testUtils()] as const,
})

export async function createBrowserSessionCookieForTesting(input: {
  readonly organizationId?: string
  readonly userId: string
}): Promise<string> {
  const context = await testAuth.$context
  const login = await context.test.login({ userId: input.userId })

  if (input.organizationId) {
    await testAuth.api.setActiveOrganization({
      body: {
        organizationId: input.organizationId,
      },
      headers: login.headers,
    })
  }

  const cookie = login.headers.get("cookie")

  if (!cookie) {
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

export async function getOrganizationTestHelpersForTesting() {
  const context = await testAuth.$context
  const { addMember, createOrganization, saveOrganization } = context.test

  if (!addMember || !createOrganization || !saveOrganization) {
    throw new Error("Better Auth organization test helpers are unavailable.")
  }

  return {
    addMember,
    createOrganization,
    createUser: context.test.createUser,
    saveOrganization,
    saveUser: context.test.saveUser,
  }
}
