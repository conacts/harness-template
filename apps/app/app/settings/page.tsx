import { headers } from "next/headers"

import { AppFrame } from "@/components/app-frame"
import { ApplicationStatusCard } from "@/components/application-status-card"
import { OrganizationSelection } from "@/components/organization-selection"
import { SettingsForms } from "@/components/settings-forms"
import { env } from "@/env"
import { loadApplicationContext } from "@/lib/application-context"

export default async function SettingsPage(): Promise<React.JSX.Element> {
  const contextState = await loadApplicationContext((await headers()).get("cookie") ?? "", {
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
    </AppFrame>
  )
}
