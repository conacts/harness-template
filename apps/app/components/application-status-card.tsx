import Link from "next/link"
import { Building2, LogIn, RefreshCw, ShieldAlert, UserRoundX } from "lucide-react"

import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card"

type ApplicationStatus =
  | "dashboard-failure"
  | "empty"
  | "failure"
  | "unauthenticated"
  | "unauthorized"

const statusContent = {
  "dashboard-failure": {
    actionHref: "/",
    actionLabel: "Reload",
    description:
      "The account and organization are available, but the latest dashboard data could not be loaded.",
    icon: ShieldAlert,
    actionIcon: RefreshCw,
    title: "Dashboard unavailable",
  },
  empty: {
    actionHref: "/",
    actionLabel: "Reload",
    description: "Ask an organization owner to invite this account, then reload the application.",
    icon: Building2,
    actionIcon: RefreshCw,
    title: "No organizations yet",
  },
  failure: {
    actionHref: "/",
    actionLabel: "Reload",
    description: "The application could not load the signed-in account and organization context.",
    icon: ShieldAlert,
    actionIcon: RefreshCw,
    title: "Application context unavailable",
  },
  unauthenticated: {
    actionHref: "/sign-in",
    actionLabel: "Sign in",
    description: "Sign in with email and password to continue to the application.",
    icon: UserRoundX,
    actionIcon: LogIn,
    title: "Sign in required",
  },
  unauthorized: {
    actionHref: "/",
    actionLabel: "Reload",
    description:
      "The active organization is no longer available to this account. Contact an organization owner or sign in again.",
    icon: ShieldAlert,
    actionIcon: RefreshCw,
    title: "Organization access unavailable",
  },
} as const

export function ApplicationStatusCard({
  status,
}: {
  readonly status: ApplicationStatus
}): React.JSX.Element {
  const content = statusContent[status]
  const Icon = content.icon
  const ActionIcon = content.actionIcon

  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted">
            <Icon className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>{content.title}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <p className="text-sm leading-6 text-muted-foreground">{content.description}</p>
          <Button asChild variant="outline" className="w-fit">
            <Link href={content.actionHref}>
              <ActionIcon aria-hidden="true" />
              {content.actionLabel}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
