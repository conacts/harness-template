import { betterAuth } from "better-auth"
import { testUtils } from "better-auth/plugins"

import { auth } from "../better-auth.js"

const testAuth = betterAuth({
  ...auth.options,
  plugins: [...auth.options.plugins, testUtils()] as const,
})

export async function createSignedBrowserSessionForTesting(input: {
  readonly organizationId: string
  readonly userId: string
}): Promise<string> {
  const context = await testAuth.$context
  const login = await context.test.login({ userId: input.userId })

  await testAuth.api.setActiveOrganization({
    body: {
      organizationId: input.organizationId,
    },
    headers: login.headers,
  })

  const cookie = login.headers.get("cookie")

  if (!cookie) {
    throw new Error("Better Auth test login did not return a browser session cookie.")
  }

  return cookie
}
