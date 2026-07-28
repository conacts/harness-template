import Link from "next/link"
import { LockKeyhole } from "lucide-react"

import { Alert, AlertDescription } from "@repo/ui/components/alert"
import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"

const authContent = {
  "sign-in": {
    alternateHref: "/sign-up",
    alternateLabel: "Create an account",
    description: "Use your Harness account to continue to the application.",
    heading: "Sign in",
    submitLabel: "Sign in",
  },
  "sign-up": {
    alternateHref: "/sign-in",
    alternateLabel: "Sign in instead",
    description: "Create an account with email and password to enter the application.",
    heading: "Create account",
    submitLabel: "Create account",
  },
} as const

export function PasswordAuthForm({
  errorMessage,
  mode,
  returnTo,
}: {
  readonly errorMessage?: string
  readonly mode: "sign-in" | "sign-up"
  readonly returnTo?: string
}): React.JSX.Element {
  const content = authContent[mode]
  const isSignUp = mode === "sign-up"
  const alternateHref =
    returnTo !== undefined && returnTo.length > 0
      ? `${content.alternateHref}?${new URLSearchParams({ returnTo }).toString()}`
      : content.alternateHref

  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted">
            <LockKeyhole className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>{content.heading}</CardTitle>
          <CardDescription>{content.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action="/auth/password" method="post" className="grid gap-4">
            <input type="hidden" name="mode" value={mode} />
            {returnTo !== undefined && returnTo.length > 0 ? (
              <input type="hidden" name="returnTo" value={returnTo} />
            ) : null}
            {isSignUp ? (
              <div className="grid gap-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" autoComplete="name" maxLength={128} required />
              </div>
            ) : null}
            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isSignUp ? "new-password" : "current-password"}
                minLength={8}
                maxLength={128}
                required
              />
            </div>
            {errorMessage !== undefined && errorMessage.length > 0 ? (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}
            <Button type="submit" size="lg" className="w-full">
              {content.submitLabel}
            </Button>
            <Button asChild variant="link" className="justify-self-center">
              <Link href={alternateHref}>{content.alternateLabel}</Link>
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
