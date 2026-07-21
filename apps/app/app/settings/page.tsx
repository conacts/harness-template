import { headers } from "next/headers"

import { AppFrame } from "@/components/app-frame"
import { ApiKeySettings } from "@/components/api-key-settings"
import { ApplicationStatusCard } from "@/components/application-status-card"
import { OrganizationSelection } from "@/components/organization-selection"
import { SettingsForms } from "@/components/settings-forms"
import { env } from "@/env"
import { loadApplicationContext } from "@/lib/application-context"
import { loadOrganizationApiKeys } from "@/lib/api-keys"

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
  const apiKeyState = await loadOrganizationApiKeys(cookie, {
    apiUrl: env.NEXT_PUBLIC_API_URL,
  })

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
