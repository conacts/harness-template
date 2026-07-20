import { headers } from "next/headers"

import { ApplicationStatusCard } from "@/components/application-status-card"
import { AppFrame } from "@/components/app-frame"
import { OrganizationDashboard } from "@/components/organization-dashboard"
import { OrganizationSelection } from "@/components/organization-selection"
import { env } from "@/env"
import { loadApplicationContext } from "@/lib/application-context"
import { loadDashboard } from "@/lib/dashboard"

export default async function Page(): Promise<React.JSX.Element> {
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

  const dashboardState = await loadDashboard(cookie, {
    apiUrl: env.NEXT_PUBLIC_API_URL,
    organizationId: context.activeOrganization.id,
  })

  if (dashboardState.status === "failure") {
    return <ApplicationStatusCard status="dashboard-failure" />
  }

  if (dashboardState.status !== "ready") {
    return <ApplicationStatusCard status={dashboardState.status} />
  }

  const activeContext = {
    ...context,
    activeOrganization: context.activeOrganization,
  }

  return (
    <AppFrame context={activeContext}>
      <OrganizationDashboard
        dashboard={dashboardState.dashboard}
        organization={context.activeOrganization}
      />
    </AppFrame>
  )
}
