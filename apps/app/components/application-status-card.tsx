import Link from "next/link"
import { Building2, RefreshCw, ShieldAlert, UserRoundX } from "lucide-react"

import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card"

type ApplicationStatus = "empty" | "failure" | "unauthenticated" | "unauthorized"

const statusContent = {
  empty: {
    description: "Ask an organization owner to invite this account, then reload the application.",
    icon: Building2,
    title: "No organizations yet",
  },
  failure: {
    description: "The application could not load the signed-in account and organization context.",
    icon: ShieldAlert,
    title: "Application context unavailable",
  },
  unauthenticated: {
    description: "Sign in through the configured Better Auth flow, then return to this page.",
    icon: UserRoundX,
    title: "Sign in required",
  },
  unauthorized: {
    description:
      "The active organization is no longer available to this account. Contact an organization owner or sign in again.",
    icon: ShieldAlert,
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
            <Link href="/">
              <RefreshCw aria-hidden="true" />
              Reload
            </Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
