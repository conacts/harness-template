"use client"

import { useState, useTransition, type SubmitEvent } from "react"
import { Building2, LoaderCircle } from "lucide-react"
import { useRouter } from "next/navigation"

import {
  createOrganization,
  createOrganizationSlug,
  shouldReconcileOrganizationCreation,
  type OrganizationCreationResult,
} from "../lib/organization-creation"
import { Alert, AlertDescription } from "@repo/ui/components/alert"
import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"

export function OrganizationCreationCard(): React.JSX.Element {
  const router = useRouter()
  const [name, setName] = useState("")
  const [slug, setSlug] = useState("")
  const [slugCustomized, setSlugCustomized] = useState(false)
  const [result, setResult] = useState<OrganizationCreationResult | null>(null)
  const [isPending, startTransition] = useTransition()

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setResult(null)

    startTransition(async () => {
      const nextResult = await createOrganization({ name, slug })

      setResult(nextResult)
      if (shouldReconcileOrganizationCreation(nextResult)) {
        router.refresh()
      }
    })
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-muted">
            <Building2 className="size-5" aria-hidden="true" />
          </div>
          <CardTitle>Create your organization</CardTitle>
          <CardDescription>
            Set up an organization to continue. You will become its owner.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            aria-busy={isPending}
            className="grid gap-5"
            onSubmit={(event) => {
              submit(event)
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="organization-name">Organization name</Label>
              <Input
                autoComplete="organization"
                disabled={isPending}
                id="organization-name"
                maxLength={128}
                name="name"
                onChange={(event) => {
                  const nextName = event.target.value
                  setName(nextName)
                  if (!slugCustomized) {
                    setSlug(createOrganizationSlug(nextName))
                  }
                  setResult(null)
                }}
                required
                value={name}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="organization-slug">Organization URL</Label>
              <Input
                aria-describedby="organization-slug-description"
                autoCapitalize="none"
                autoCorrect="off"
                disabled={isPending}
                id="organization-slug"
                maxLength={64}
                name="slug"
                onChange={(event) => {
                  setSlug(event.target.value.toLowerCase())
                  setSlugCustomized(true)
                  setResult(null)
                }}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                required
                spellCheck={false}
                value={slug}
              />
              <p
                className="text-xs leading-5 text-muted-foreground"
                id="organization-slug-description"
              >
                Use lowercase letters, numbers, and hyphens. This identifier cannot be changed
                later.
              </p>
            </div>
            {result !== null && result.status !== "success" ? (
              <Alert role="alert" variant="destructive">
                <AlertDescription>{result.message}</AlertDescription>
              </Alert>
            ) : null}
            <Button disabled={isPending} size="lg" type="submit">
              {isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
              {isPending ? "Creating organization…" : "Create organization"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
