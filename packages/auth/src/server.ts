import { apiKey } from "@better-auth/api-key"
import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { db } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { betterAuth } from "better-auth"
import { admin, organization } from "better-auth/plugins"

import { createApiActorContext } from "./context.js"
import { env } from "./env.js"
import { organizationAccessControl, organizationRoles } from "./permissions.js"
import {
  apiKeyConfigIds,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
  type ApiActorContext,
  type ApiPermissionSet,
} from "./policy.js"

export const auth = betterAuth({
  appName: "Harness Template",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  experimental: {
    joins: true,
  },
  plugins: [
    organization({
      ac: organizationAccessControl,
      roles: organizationRoles,
      async sendInvitationEmail() {
        // Email transport is intentionally app-specific and not part of the template yet.
      },
    }),
    admin(),
    apiKey([
      {
        configId: apiKeyConfigIds.orgLive,
        defaultPrefix: apiKeyPrefixes[apiKeyConfigIds.orgLive],
        enableMetadata: true,
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 600,
          timeWindow: 60_000,
        },
        references: "organization",
        requireName: true,
      },
      {
        configId: apiKeyConfigIds.orgTest,
        defaultPrefix: apiKeyPrefixes[apiKeyConfigIds.orgTest],
        enableMetadata: true,
        keyExpiration: {
          defaultExpiresIn: 60 * 60 * 24 * 30,
        },
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 300,
          timeWindow: 60_000,
        },
        references: "organization",
        requireName: true,
      },
      {
        configId: apiKeyConfigIds.userDev,
        defaultPrefix: apiKeyPrefixes[apiKeyConfigIds.userDev],
        enableMetadata: true,
        keyExpiration: {
          defaultExpiresIn: 60 * 60 * 24 * 14,
        },
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 120,
          timeWindow: 60_000,
        },
        references: "user",
        requireName: true,
      },
    ]),
  ],
})

export type Auth = typeof auth
export type AuthSession = typeof auth.$Infer.Session

export async function verifyApiKey(options: {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
}): Promise<ApiActorContext | null> {
  const result = await auth.api.verifyApiKey({
    body: {
      configId: options.configId,
      key: options.key,
      permissions: options.permissions,
    },
  })

  if (!result.valid || !result.key) {
    return null
  }

  return createApiActorContext(result.key)
}
