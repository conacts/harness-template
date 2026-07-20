import type { ApplicationOrganizationContext } from "@repo/auth"
import { Activity, Boxes, CircleCheck, CircleDashed, ShieldCheck } from "lucide-react"

import type { Dashboard } from "@/lib/dashboard"
import { Badge } from "@repo/ui/components/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card"

export function OrganizationDashboard({
  dashboard,
  organization,
}: {
  readonly dashboard: Dashboard
  readonly organization: ApplicationOrganizationContext
}): React.JSX.Element {
  const hasWorkspaces = dashboard.setupState === "workspace_ready"

  return (
    <div className="grid gap-5">
      <Card>
        <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap gap-2">
              <Badge variant="secondary">Organization data</Badge>
              <Badge variant="outline">{dashboard.membershipRole ?? "API key"}</Badge>
            </div>
            <h1 className="text-xl font-semibold tracking-normal sm:text-2xl">
              {organization.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              Workspace and lifecycle activity for {organization.slug}.
            </p>
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-4 md:grid-cols-3" aria-label="Organization summary">
        <SummaryCard
          detail={dashboard.workspaces.total === 0 ? "No workspaces yet" : "Organization scoped"}
          icon={Boxes}
          label="Workspaces"
          value={String(dashboard.workspaces.total)}
        />
        <SummaryCard
          detail="Latest recorded lifecycle events"
          icon={Activity}
          label="Recent activity"
          value={String(dashboard.recentActivity.length)}
        />
        <SummaryCard
          detail={
            hasWorkspaces ? "Workspace foundation is available" : "Create the first workspace"
          }
          icon={hasWorkspaces ? CircleCheck : CircleDashed}
          label="Setup"
          value={hasWorkspaces ? "Ready" : "Start"}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Recent workspaces</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.workspaces.recent.length === 0 ? (
              <EmptyState
                icon={Boxes}
                title="No workspaces yet"
                description="Create a workspace through the supported API or CLI to establish the first organization work container."
              />
            ) : (
              <ul className="divide-y">
                {dashboard.workspaces.recent.map((workspace) => (
                  <li
                    key={workspace.id}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{workspace.name}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {workspace.slug}
                      </p>
                    </div>
                    <time
                      className="shrink-0 text-xs text-muted-foreground"
                      dateTime={workspace.updatedAt}
                    >
                      {formatDate(workspace.updatedAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle>Lifecycle activity</CardTitle>
          </CardHeader>
          <CardContent>
            {dashboard.recentActivity.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No activity recorded"
                description="Audited lifecycle events for this organization will appear here."
              />
            ) : (
              <ol className="grid gap-4">
                {dashboard.recentActivity.map((event) => (
                  <li key={event.id} className="grid gap-1 border-l-2 pl-3">
                    <p className="text-sm font-medium">{formatAction(event.action)}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {event.resourceType} · {event.resourceId}
                    </p>
                    <time className="text-xs text-muted-foreground" dateTime={event.occurredAt}>
                      {formatDate(event.occurredAt)} · {event.outcome}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function SummaryCard({
  detail,
  icon: Icon,
  label,
  value,
}: {
  readonly detail: string
  readonly icon: typeof Boxes
  readonly label: string
  readonly value: string
}): React.JSX.Element {
  return (
    <Card size="sm">
      <CardContent className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  )
}

function EmptyState({
  description,
  icon: Icon,
  title,
}: {
  readonly description: string
  readonly icon: typeof Boxes
  readonly title: string
}): React.JSX.Element {
  return (
    <div className="grid place-items-center gap-2 py-8 text-center">
      <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-sm text-xs leading-5 text-muted-foreground">{description}</p>
    </div>
  )
}

function formatAction(action: string): string {
  return action
    .split(".")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ")
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(value))
}
