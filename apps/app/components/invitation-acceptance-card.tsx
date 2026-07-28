import Link from "next/link"
import { Building2, LogIn, ShieldAlert } from "lucide-react"

import { getInvitationReturnTo } from "../lib/invitation-acceptance"
import { Alert, AlertDescription } from "@repo/ui/components/alert"
import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card"

type InvitationAcceptanceCardProps =
  | {
      readonly invitationId: string
      readonly status: "ready"
    }
  | {
      readonly invitationId: string
      readonly status: "unauthenticated"
    }
  | {
      readonly errorMessage: string
      readonly invitationId?: string
      readonly status: "error"
    }

export function InvitationAcceptanceCard(props: InvitationAcceptanceCardProps): React.JSX.Element {
  const isReady = props.status === "ready"
  const isUnauthenticated = props.status === "unauthenticated"
  const Icon = isReady ? Building2 : isUnauthenticated ? LogIn : ShieldAlert

  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted">
            <Icon className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>
            {isReady
              ? "Accept organization invitation"
              : isUnauthenticated
                ? "Continue with the invited email"
                : "Invitation unavailable"}
          </CardTitle>
          <CardDescription>
            {isReady
              ? "Accept this invitation using the signed-in account that received it."
              : isUnauthenticated
                ? "Sign in or create an account with the email address that received this invitation."
                : "The application could not complete this invitation."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          {props.status === "error" ? (
            <Alert variant="destructive">
              <AlertDescription>{props.errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {isReady ? (
            <form action="/auth/invitation" method="post">
              <input type="hidden" name="invitationId" value={props.invitationId} />
              <Button type="submit">Accept invitation</Button>
            </form>
          ) : null}

          {isUnauthenticated ? (
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href={getAuthenticationHref("/sign-in", props.invitationId)}>
                  <LogIn aria-hidden="true" />
                  Sign in
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={getAuthenticationHref("/sign-up", props.invitationId)}>
                  Create account
                </Link>
              </Button>
            </div>
          ) : null}

          {props.status === "error" ? (
            <Button asChild variant="outline" className="w-fit">
              <Link
                href={
                  props.invitationId !== undefined && props.invitationId.length > 0
                    ? getInvitationReturnTo(props.invitationId)
                    : "/"
                }
              >
                {props.invitationId !== undefined && props.invitationId.length > 0
                  ? "Try again"
                  : "Return home"}
              </Link>
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </main>
  )
}

function getAuthenticationHref(pathname: "/sign-in" | "/sign-up", invitationId: string): string {
  return `${pathname}?${new URLSearchParams({
    returnTo: getInvitationReturnTo(invitationId),
  }).toString()}`
}
