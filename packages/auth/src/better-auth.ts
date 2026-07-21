import { apiKey } from "@better-auth/api-key"
import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { db } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { betterAuth } from "better-auth"
import type { BetterAuthOptions } from "better-auth"
import { admin } from "better-auth/plugins/admin"
import { organization } from "better-auth/plugins/organization"

import { apiKeyConfigs } from "./api-key/policy.js"
import { env, trustedAppOrigins } from "./env.js"
import { createOrganizationInvitationEmailSender } from "./invitation-email.js"
import {
  createOrganizationAuditHooks,
  createOrganizationLifecycleAuditHook,
  organizationAccessControl,
  organizationRoles,
  recordOrganizationInvitationDeliveryFailure,
} from "./organization/index.js"

const sendOrganizationInvitationEmail = createOrganizationInvitationEmailSender({
  appUrl: env.NEXT_PUBLIC_APP_URL,
})

const organizationInvitationEmailSender: typeof sendOrganizationInvitationEmail = async (data) => {
  try {
    await sendOrganizationInvitationEmail(data)
  } catch (cause) {
    await recordOrganizationInvitationDeliveryFailure({
      actorId: data.inviter.user.id,
      invitationId: data.id,
      organizationId: data.organization.id,
    })
    throw cause
  }
}

const betterAuthOptions = {
  advanced: {
    disableCSRFCheck: false,
    disableOriginCheck: false,
  },
  appName: "Harness Template",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: trustedAppOrigins,
  emailAndPassword: {
    disableSignUp: false,
    enabled: true,
    maxPasswordLength: 128,
    minPasswordLength: 8,
    requireEmailVerification: false,
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  experimental: {
    joins: true,
  },
  hooks: {
    after: createOrganizationLifecycleAuditHook(),
  },
  plugins: [
    organization({
      ac: organizationAccessControl,
      // The opaque emailed invitation ID plus Better Auth's exact session-email
      // match is the ownership proof until the template owns email verification.
      requireEmailVerificationOnInvitation: false,
      roles: organizationRoles,
      sendInvitationEmail: organizationInvitationEmailSender,
      organizationHooks: createOrganizationAuditHooks(),
    }),
    admin(),
    apiKey(apiKeyConfigs.map(createBetterAuthApiKeyConfig)),
  ] as const,
} satisfies BetterAuthOptions

export const auth = betterAuth(betterAuthOptions)

export type Auth = typeof auth
export type AuthSession = typeof auth.$Infer.Session

function createBetterAuthApiKeyConfig(config: (typeof apiKeyConfigs)[number]) {
  const baseConfig = {
    configId: config.configId,
    defaultPrefix: config.prefix,
    enableMetadata: true,
    permissions: {
      defaultPermissions: config.defaultPermissions,
    },
    rateLimit: config.rateLimit,
    references: config.referenceType,
    requireName: true,
  }

  if (!("keyExpirationSeconds" in config)) {
    return baseConfig
  }

  return {
    ...baseConfig,
    keyExpiration: {
      defaultExpiresIn: config.keyExpirationSeconds,
    },
  }
}
