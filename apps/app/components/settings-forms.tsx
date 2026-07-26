"use client"

import { useState, type SubmitEvent } from "react"
import { AlertCircle, CheckCircle2, LoaderCircle, LockKeyhole } from "lucide-react"
import { useRouter } from "next/navigation"

import {
  updateAccountSettings,
  updateOrganizationSettings,
  type SettingsMutationResult,
} from "../lib/settings-mutations"
import { Alert, AlertDescription } from "@repo/ui/components/alert"
import { Badge } from "@repo/ui/components/badge"
import { Button } from "@repo/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"

type SettingsIdentity = {
  readonly organization: {
    readonly id: string
    readonly logo: string | null
    readonly name: string
    readonly slug: string
  }
  readonly role: string
  readonly user: {
    readonly email: string
    readonly image: string | null
    readonly name: string
  }
}

type SettingsFormsViewProps = {
  readonly canUpdateOrganization: boolean
  readonly identity: SettingsIdentity
  readonly refresh: () => void
}

const idleResult = { message: "", status: "idle" } as const
type MutationViewState = SettingsMutationResult | typeof idleResult

export function SettingsForms(props: Omit<SettingsFormsViewProps, "refresh">): React.JSX.Element {
  const router = useRouter()

  return (
    <SettingsFormsView
      {...props}
      refresh={() => {
        router.refresh()
      }}
    />
  )
}

export function SettingsFormsView({
  canUpdateOrganization,
  identity,
  refresh,
}: SettingsFormsViewProps): React.JSX.Element {
  const [accountName, setAccountName] = useState(identity.user.name)
  const [savedAccountName, setSavedAccountName] = useState(identity.user.name)
  const [accountPending, setAccountPending] = useState(false)
  const [accountResult, setAccountResult] = useState<MutationViewState>(idleResult)
  const [organizationName, setOrganizationName] = useState(identity.organization.name)
  const [savedOrganizationName, setSavedOrganizationName] = useState(identity.organization.name)
  const [organizationPending, setOrganizationPending] = useState(false)
  const [organizationResult, setOrganizationResult] = useState<MutationViewState>(idleResult)

  const accountDirty = accountName !== savedAccountName
  const organizationDirty = organizationName !== savedOrganizationName

  async function submitAccount(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setAccountPending(true)
    setAccountResult(idleResult)

    try {
      const result = await updateAccountSettings({ name: accountName })

      setAccountResult(result)
      if (result.status === "success") {
        setAccountName(result.value)
        setSavedAccountName(result.value)
        refresh()
      }
    } finally {
      setAccountPending(false)
    }
  }

  async function submitOrganization(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setOrganizationPending(true)
    setOrganizationResult(idleResult)

    try {
      const result = await updateOrganizationSettings({
        name: organizationName,
        organizationId: identity.organization.id,
      })

      setOrganizationResult(result)
      if (result.status === "success") {
        setOrganizationName(result.value)
        setSavedOrganizationName(result.value)
        refresh()
      }
    } finally {
      setOrganizationPending(false)
    }
  }

  return (
    <div className="grid gap-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-normal sm:text-2xl">Settings</h1>
          <Badge variant="secondary">{identity.role}</Badge>
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Manage the account and active organization details owned by Better Auth.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Account profile</CardTitle>
            <CardDescription>
              This profile follows you across every organization you can access.
            </CardDescription>
          </CardHeader>
          <form
            aria-busy={accountPending}
            onSubmit={(event) => {
              void submitAccount(event)
            }}
          >
            <CardContent className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="account-name">Display name</Label>
                <Input
                  autoComplete="name"
                  id="account-name"
                  maxLength={128}
                  name="name"
                  onChange={(event) => {
                    setAccountName(event.target.value)
                    setAccountResult(idleResult)
                  }}
                  required
                  value={accountName}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="account-email">Email</Label>
                <Input id="account-email" readOnly type="email" value={identity.user.email} />
                <p className="text-xs leading-5 text-muted-foreground">
                  Email changes stay unavailable until verification delivery is configured.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="account-image">Profile image</Label>
                <Input
                  id="account-image"
                  readOnly
                  value={identity.user.image ?? "No profile image"}
                />
              </div>
              <MutationNotice dirty={accountDirty} result={accountResult} />
            </CardContent>
            <CardFooter className="mt-4 justify-end">
              <Button disabled={!accountDirty || accountPending} type="submit">
                {accountPending ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : null}
                Save account
              </Button>
            </CardFooter>
          </form>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Organization profile</CardTitle>
            <CardDescription>
              Changes apply only to the active organization and appear in its audit history.
            </CardDescription>
          </CardHeader>
          <form
            aria-busy={organizationPending}
            onSubmit={(event) => {
              void submitOrganization(event)
            }}
          >
            <CardContent className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="organization-name">Organization name</Label>
                <Input
                  disabled={!canUpdateOrganization}
                  id="organization-name"
                  maxLength={128}
                  name="name"
                  onChange={(event) => {
                    setOrganizationName(event.target.value)
                    setOrganizationResult(idleResult)
                  }}
                  required
                  value={organizationName}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="organization-slug">Organization slug</Label>
                <Input id="organization-slug" readOnly value={identity.organization.slug} />
                <p className="text-xs leading-5 text-muted-foreground">
                  Slug changes are withheld because they can invalidate external links.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="organization-logo">Organization logo</Label>
                <Input
                  id="organization-logo"
                  readOnly
                  value={identity.organization.logo ?? "No organization logo"}
                />
              </div>
              {!canUpdateOrganization ? (
                <Alert>
                  <LockKeyhole aria-hidden="true" />
                  <AlertDescription>
                    Your {identity.role} role can view this profile but cannot update it.
                  </AlertDescription>
                </Alert>
              ) : (
                <MutationNotice dirty={organizationDirty} result={organizationResult} />
              )}
            </CardContent>
            <CardFooter className="mt-4 justify-end">
              <Button
                disabled={!canUpdateOrganization || !organizationDirty || organizationPending}
                type="submit"
              >
                {organizationPending ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : null}
                Save organization
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  )
}

function MutationNotice({
  dirty,
  result,
}: {
  readonly dirty: boolean
  readonly result: MutationViewState
}): React.JSX.Element | null {
  if (result.status === "idle") {
    return dirty ? (
      <p aria-live="polite" className="text-xs text-muted-foreground">
        You have unsaved changes.
      </p>
    ) : null
  }

  const isSuccess = result.status === "success"

  return (
    <Alert variant={isSuccess ? "default" : "destructive"} aria-live="polite">
      {isSuccess ? <CheckCircle2 aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
      <AlertDescription>{result.message}</AlertDescription>
    </Alert>
  )
}
