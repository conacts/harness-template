import { headers } from "next/headers"

import { ApplicationStatusCard } from "@/components/application-status-card"
import { AppFrame } from "@/components/app-frame"
import { OrganizationCreationCard } from "@/components/organization-creation-card"
import { OrganizationDashboard } from "@/components/organization-dashboard"
import { OrganizationSelection } from "@/components/organization-selection"
import { deploymentRuntime, env } from "@/env"
import { loadApplicationContext } from "@/lib/application-context"
import { loadDashboard } from "@/lib/dashboard"

import { resolveServerRequestClientIp } from "../lib/request-client-ip.server"
import { createServerApiRequestHeaders } from "../lib/server-api-headers.server"

export default async function Page(): Promise<React.JSX.Element> {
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

  const dashboardState = await loadDashboard(cookie, {
    apiUrl: env.NEXT_PUBLIC_API_URL,
    organizationId: context.activeOrganization.id,
    trustedHeaders,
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
