import {
  Activity,
  CircleCheck,
  Clock3,
  ExternalLink,
  FileDown,
  FileText,
  GitBranch,
  ShieldCheck,
} from "lucide-react"
import { headers } from "next/headers"

import { ApplicationStatusCard } from "@/components/application-status-card"
import { AppFrame } from "@/components/app-frame"
import { MetricPanel } from "@/components/metric-panel"
import { WorkQueue } from "@/components/work-queue"
import { OrganizationSelection } from "@/components/organization-selection"
import { loadApplicationContext } from "@/lib/application-context"
import { env } from "@/env"
import { Badge } from "@repo/ui/components/badge"
import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card"

const metrics = [
  {
    detail: "8 completed since Monday",
    icon: CircleCheck,
    label: "Ready",
    value: "24",
  },
  {
    detail: "3 active review branches",
    icon: GitBranch,
    label: "In Review",
    value: "11",
  },
  {
    detail: "2 blocked by missing context",
    icon: Clock3,
    label: "Queued",
    value: "7",
  },
] as const

const intake = [
  {
    detail: "API adapter and product package boundary",
    icon: FileText,
    status: "Review",
    title: "Workspace lifecycle audit",
  },
  {
    detail: "Journey proof and action manifest coverage",
    icon: ShieldCheck,
    status: "Ready",
    title: "Document import path",
  },
  {
    detail: "Provider env and deployment notes",
    icon: Activity,
    status: "Queued",
    title: "Email digest workflow",
  },
] as const

const activity = [
  "Agent run linked to workspace.created audit event",
  "OpenAPI client regenerated after route update",
  "Runtime setup refreshed app and web service URLs",
] as const

export default async function Page(): Promise<React.JSX.Element> {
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
    <AppFrame context={activeContext}>
      <div className="grid gap-5">
        <Card>
          <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap gap-2">
                <Badge variant="secondary">Live</Badge>
                <Badge variant="outline">Agent-ready</Badge>
              </div>
              <h1 className="text-xl font-semibold tracking-normal sm:text-2xl">Operations</h1>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                Current workspace activity, application workflows, and agent handoff state.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="outline">
                <FileDown className="size-4" aria-hidden="true" />
                Export
              </Button>
              <Button>
                <ExternalLink className="size-4" aria-hidden="true" />
                Open run
              </Button>
            </div>
          </CardContent>
        </Card>

        <section className="grid gap-4 md:grid-cols-3">
          {metrics.map((metric) => (
            <MetricPanel
              key={metric.label}
              detail={metric.detail}
              icon={metric.icon}
              label={metric.label}
              value={metric.value}
            />
          ))}
        </section>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <WorkQueue title="Intake" items={intake} />

          <Card size="sm">
            <CardHeader>
              <CardTitle>Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="grid gap-3">
                {activity.map((item, index) => (
                  <li key={item} className="grid grid-cols-[2rem_1fr] gap-3">
                    <span className="font-mono text-xs text-muted-foreground">{index + 1}</span>
                    <p className="text-sm leading-6">{item}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppFrame>
  )
}
