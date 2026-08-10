import { apiKey } from "@better-auth/api-key"
import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { db } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { betterAuth } from "better-auth"
import type { BetterAuthOptions } from "better-auth"
import { admin } from "better-auth/plugins/admin"
import { organization } from "better-auth/plugins/organization"

import {
  betterAuthApiKeyConfigurations,
  disabledBetterAuthApiKeyManagementPaths,
} from "./api-key/better-auth-config.js"
import { shouldUseSecureAuthCookies } from "./cookie-security.js"
import { deploymentRuntime, env, trustedAppOrigins } from "./env.js"
import { createOrganizationInvitationEmailSender } from "./invitation-email.js"
import { shouldAllowHttpInvitationLinks } from "./invitation-link-policy.js"
import {
  createOrganizationAuditHooks,
  createOrganizationLifecycleAuditHook,
  organizationAccessControl,
  organizationRoles,
  recordOrganizationInvitationDeliveryFailure,
} from "./organization/index.js"
import { betterAuthIpAddressOptions, betterAuthRateLimitOptions } from "./rate-limit.js"

const sendOrganizationInvitationEmail = createOrganizationInvitationEmailSender({
  allowInsecureHttp: shouldAllowHttpInvitationLinks(deploymentRuntime),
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
    ipAddress: betterAuthIpAddressOptions,
    useSecureCookies: shouldUseSecureAuthCookies(env.BETTER_AUTH_URL),
  },
  appName: "Harness Template",
  baseURL: env.BETTER_AUTH_URL,
  disabledPaths: disabledBetterAuthApiKeyManagementPaths,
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
    apiKey(betterAuthApiKeyConfigurations),
  ] as const,
  rateLimit: betterAuthRateLimitOptions,
} satisfies BetterAuthOptions

export const auth = betterAuth(betterAuthOptions)

export type Auth = typeof auth
export type AuthSession = typeof auth.$Infer.Session
