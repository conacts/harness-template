import { headers } from "next/headers"

import { AppFrame } from "@/components/app-frame"
import { ApiKeySettings } from "@/components/api-key-settings"
import { ApplicationStatusCard } from "@/components/application-status-card"
import { BillingSettings } from "@/components/billing-settings"
import { OrganizationCreationCard } from "@/components/organization-creation-card"
import { OrganizationSelection } from "@/components/organization-selection"
import { OrganizationAccessSettings } from "@/components/organization-access-settings"
import { SettingsForms } from "@/components/settings-forms"
import { deploymentRuntime, env } from "@/env"
import { loadApplicationContext } from "@/lib/application-context"
import { loadOrganizationAccessSettings } from "@/lib/organization-access-settings.server"
import { loadOrganizationApiKeys } from "@/lib/api-keys"
import { loadBillingSettings } from "@/lib/billing-settings"

import { resolveServerRequestClientIp } from "../../lib/request-client-ip.server"
import { createServerApiRequestHeaders } from "../../lib/server-api-headers.server"

export default async function SettingsPage(): Promise<React.JSX.Element> {
  const requestHeaders = await headers()
  const cookie = requestHeaders.get("cookie") ?? ""
  const trustedHeaders = createServerApiRequestHeaders(requestHeaders, {
    clientIp: resolveServerRequestClientIp(requestHeaders, deploymentRuntime.kind),
    includeCookie: false,
    secret: env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
  })
  const contextState = await loadApplicationContext(cookie, {
    apiUrl: env.NEXT_PUBLIC_API_URL,
    trustedHeaders,
  })

  if (contextState.status !== "authenticated") {
    return <ApplicationStatusCard status={contextState.status} />
  }

  const { context } = contextState

  if (context.organizations.length === 0) {
    return <OrganizationCreationCard />
  }

  if (!context.actor || !context.activeOrganization) {
    return <OrganizationSelection context={context} />
  }

  const activeContext = {
    ...context,
    activeOrganization: context.activeOrganization,
  }
  const invitationPermissions = context.actor.permissions.invitation ?? []
  const memberPermissions = context.actor.permissions.member ?? []
  const canInvite = invitationPermissions.includes("create")
  const canCancelInvitations = invitationPermissions.includes("cancel")
  const [billingState, organizationAccessState, apiKeyState] = await Promise.all([
    loadBillingSettings(cookie, context.activeOrganization.id, {
      apiUrl: env.NEXT_PUBLIC_API_URL,
      trustedHeaders,
    }),
    loadOrganizationAccessSettings(cookie, context.activeOrganization.id, {
      apiUrl: env.NEXT_PUBLIC_API_URL,
      includeInvitations: canInvite || canCancelInvitations,
      trustedHeaders,
    }),
    loadOrganizationApiKeys(cookie, {
      apiUrl: env.NEXT_PUBLIC_API_URL,
      trustedHeaders,
    }),
  ])

  return (
    <AppFrame activeNavigation="settings" context={activeContext} pageName="Settings">
      <div className="grid gap-5">
        <SettingsForms
          canUpdateOrganization={
            context.actor.permissions.organization?.includes("update") ?? false
          }
          identity={{
            organization: context.activeOrganization,
            role: context.actor.membership.role,
            user: context.user,
          }}
          key={context.activeOrganization.id}
        />
        <BillingSettings key={`billing-${context.activeOrganization.id}`} state={billingState} />
        <OrganizationAccessSettings
          actor={{
            role: context.actor.membership.role,
            userId: context.actor.userId,
          }}
          canCancelInvitations={canCancelInvitations}
          canInvite={canInvite}
          canRemoveMembers={memberPermissions.includes("delete")}
          canUpdateMembers={memberPermissions.includes("update")}
          key={`access-${context.activeOrganization.id}`}
          organizationId={context.activeOrganization.id}
          state={organizationAccessState}
        />
        <ApiKeySettings
          canCreate={context.actor.permissions.apiKey?.includes("create") ?? false}
          canRevoke={context.actor.permissions.apiKey?.includes("delete") ?? false}
          canUpdate={context.actor.permissions.apiKey?.includes("update") ?? false}
          initialState={apiKeyState}
          key={context.activeOrganization.id}
          membershipRole={context.actor.membership.role}
        />
      </div>
    </AppFrame>
  )
}
