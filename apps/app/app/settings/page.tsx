import { headers } from "next/headers"

import { AppFrame } from "@/components/app-frame"
import { ApplicationStatusCard } from "@/components/application-status-card"
import { OrganizationSelection } from "@/components/organization-selection"
import { OrganizationAccessSettings } from "@/components/organization-access-settings"
import { SettingsForms } from "@/components/settings-forms"
import { env } from "@/env"
import { loadApplicationContext } from "@/lib/application-context"
import { loadOrganizationAccessSettings } from "@/lib/organization-access-settings.server"

export default async function SettingsPage(): Promise<React.JSX.Element> {
  const cookie = (await headers()).get("cookie") ?? ""
  const contextState = await loadApplicationContext(cookie, {
    apiUrl: env.NEXT_PUBLIC_API_URL,
  })

  if (contextState.status !== "authenticated") {
    return <ApplicationStatusCard status={contextState.status} />
  }

  const { context } = contextState

  if (context.organizations.length === 0) {
    return <ApplicationStatusCard status="empty" />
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
  const organizationAccessState = await loadOrganizationAccessSettings(
    cookie,
    context.activeOrganization.id,
    {
      apiUrl: env.NEXT_PUBLIC_API_URL,
      includeInvitations: canInvite || canCancelInvitations,
    }
  )

  return (
    <AppFrame activeNavigation="settings" context={activeContext} pageName="Settings">
      <SettingsForms
        canUpdateOrganization={context.actor.permissions.organization?.includes("update") ?? false}
        identity={{
          organization: context.activeOrganization,
          role: context.actor.membership.role,
          user: context.user,
        }}
        key={context.activeOrganization.id}
      />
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
    </AppFrame>
  )
}
