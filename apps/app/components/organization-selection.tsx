import type { ApplicationSessionContext } from "@repo/auth"

import { OrganizationSwitcher } from "./organization-switcher"
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card"

export function OrganizationSelection({
  context,
}: {
  readonly context: ApplicationSessionContext
}): React.JSX.Element {
  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>Choose an organization</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          <p className="text-sm leading-6 text-muted-foreground">
            Select the organization whose application context you want to use. Your choice is stored
            with this Better Auth session.
          </p>
          <OrganizationSwitcher
            activeOrganization={null}
            organizations={context.organizations}
            triggerVariant="standalone"
          />
        </CardContent>
      </Card>
    </main>
  )
}
