import {
  AlertCircle,
  BadgeCheck,
  CircleAlert,
  CircleOff,
  CreditCard,
  LockKeyhole,
  Settings2,
} from "lucide-react"

import type { BillingSettingsState } from "../lib/billing-settings"
import { Alert, AlertDescription } from "@repo/ui/components/alert"
import { Badge } from "@repo/ui/components/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card"

export function BillingSettings({
  state,
}: {
  readonly state: BillingSettingsState
}): React.JSX.Element {
  const content = contentForState(state)
  const Icon = content.icon

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard aria-hidden="true" /> Billing
        </CardTitle>
        <CardDescription>Current billing status for the active organization.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={content.badgeVariant}>{content.label}</Badge>
          {state.status === "active" && state.cancelAtPeriodEnd ? (
            <span className="text-sm text-muted-foreground">Cancellation is scheduled.</span>
          ) : null}
        </div>
        <Alert variant={content.destructive ? "destructive" : "default"}>
          <Icon aria-hidden="true" />
          <AlertDescription>{content.description}</AlertDescription>
        </Alert>
        {state.status === "active" &&
        state.currentPeriodEnd !== null &&
        state.currentPeriodEnd.length > 0 ? (
          <p className="text-sm text-muted-foreground">
            Current period ends{" "}
            {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
              new Date(state.currentPeriodEnd)
            )}
            .
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

function contentForState(state: BillingSettingsState) {
  switch (state.status) {
    case "active":
      return {
        badgeVariant: "default" as const,
        description: state.cancelAtPeriodEnd
          ? "The subscription remains active until the current period ends."
          : "The organization has an active subscription.",
        destructive: false,
        icon: BadgeCheck,
        label: "Active",
      }
    case "incomplete":
      return {
        badgeVariant: "secondary" as const,
        description:
          "A subscription is not active yet. Complete the required billing step with your billing contact.",
        destructive: false,
        icon: CircleAlert,
        label: "Incomplete",
      }
    case "past-due":
      return {
        badgeVariant: "destructive" as const,
        description:
          "The subscription needs attention. Contact your billing contact to resolve its payment status.",
        destructive: true,
        icon: CircleAlert,
        label: "Past due",
      }
    case "canceled":
      return {
        badgeVariant: "secondary" as const,
        description: "The organization does not have an active subscription.",
        destructive: false,
        icon: CircleOff,
        label: "Canceled",
      }
    case "no-subscription":
      return {
        badgeVariant: "secondary" as const,
        description: "No subscription is recorded for this organization.",
        destructive: false,
        icon: CreditCard,
        label: "No subscription",
      }
    case "unconfigured":
      return {
        badgeVariant: "secondary" as const,
        description: "Billing has not been configured for this application.",
        destructive: false,
        icon: Settings2,
        label: "Unconfigured",
      }
    case "unauthorized":
      return {
        badgeVariant: "secondary" as const,
        description: "You do not have access to this organization's billing status.",
        destructive: false,
        icon: LockKeyhole,
        label: "Access unavailable",
      }
    case "failure":
      return {
        badgeVariant: "destructive" as const,
        description: "Billing status could not be loaded. Refresh to try again.",
        destructive: true,
        icon: AlertCircle,
        label: "Unavailable",
      }
  }
}
