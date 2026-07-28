"use client"

import { useState, type SubmitEvent } from "react"
import { AlertCircle, CheckCircle2, LoaderCircle, LockKeyhole, UserPlus } from "lucide-react"
import { useRouter } from "next/navigation"

import { mutateOrganizationAccess } from "../lib/organization-access-mutations"
import type {
  OrganizationAccessMutationResult,
  OrganizationAccessSettingsState,
  OrganizationMember,
  OrganizationRole,
} from "../lib/organization-access-settings"
import { hasOrganizationRole } from "../lib/organization-access-settings"
import { Alert, AlertDescription } from "@repo/ui/components/alert"
import { Badge } from "@repo/ui/components/badge"
import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table"

type OrganizationAccessSettingsProps = {
  readonly actor: {
    readonly role: string
    readonly userId: string
  }
  readonly canCancelInvitations: boolean
  readonly canInvite: boolean
  readonly canRemoveMembers: boolean
  readonly canUpdateMembers: boolean
  readonly organizationId: string
  readonly state: OrganizationAccessSettingsState
}

type MutationViewState =
  | OrganizationAccessMutationResult
  | { readonly message: ""; readonly status: "idle" }

const idleResult = { message: "", status: "idle" } as const

export function OrganizationAccessSettings(
  props: OrganizationAccessSettingsProps
): React.JSX.Element {
  const router = useRouter()

  return (
    <OrganizationAccessSettingsView
      {...props}
      refresh={() => {
        router.refresh()
      }}
    />
  )
}

export function OrganizationAccessSettingsView({
  actor,
  canCancelInvitations,
  canInvite,
  canRemoveMembers,
  canUpdateMembers,
  organizationId,
  refresh,
  state,
}: OrganizationAccessSettingsProps & { readonly refresh: () => void }): React.JSX.Element {
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<OrganizationRole>("member")
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [result, setResult] = useState<MutationViewState>(idleResult)

  if (state.status !== "ready") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Organization access</CardTitle>
          <CardDescription>Members and invitations for the active organization.</CardDescription>
        </CardHeader>
        <CardContent>
          <Alert variant={state.status === "failure" ? "destructive" : "default"}>
            {state.status === "failure" ? (
              <AlertCircle aria-hidden="true" />
            ) : (
              <LockKeyhole aria-hidden="true" />
            )}
            <AlertDescription>
              {state.status === "failure"
                ? "Organization access could not be loaded. Refresh to try again."
                : "Your membership cannot read organization access settings."}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    )
  }

  const actorIsOwner = hasOrganizationRole(actor.role, "owner")
  const availableRoles: readonly OrganizationRole[] = actorIsOwner
    ? ["owner", "admin", "member"]
    : ["admin", "member"]

  async function runMutation(
    actionKey: string,
    input: Parameters<typeof mutateOrganizationAccess>[0]
  ) {
    setPendingAction(actionKey)
    setResult(idleResult)

    try {
      const nextResult = await mutateOrganizationAccess(input)
      setResult(nextResult)
      if (nextResult.status === "success") {
        if (input.action === "invite") {
          setInviteEmail("")
          setInviteRole("member")
        }
        refresh()
      }
    } finally {
      setPendingAction(null)
    }
  }

  function submitInvitation(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void runMutation("invite", {
      action: "invite",
      email: inviteEmail,
      organizationId,
      role: inviteRole,
    })
  }

  return (
    <section aria-labelledby="organization-access-title" className="grid gap-5">
      <div>
        <h2 className="text-lg font-semibold" id="organization-access-title">
          Organization access
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Manage members and invitation delivery for the active organization.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
            <CardDescription>
              {state.data.totalMembers} {state.data.totalMembers === 1 ? "member" : "members"} can
              access this organization.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.data.members.map((member) => (
                  <MemberRow
                    actor={actor}
                    actorIsOwner={actorIsOwner}
                    availableRoles={availableRoles}
                    canRemoveMembers={canRemoveMembers}
                    canUpdateMembers={canUpdateMembers}
                    key={member.id}
                    member={member}
                    organizationId={organizationId}
                    pendingAction={pendingAction}
                    runMutation={runMutation}
                  />
                ))}
              </TableBody>
            </Table>
            {!canUpdateMembers && !canRemoveMembers ? (
              <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                <LockKeyhole className="size-3.5" aria-hidden="true" />
                Your {actor.role} role can view members but cannot change access.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Invite a member</CardTitle>
            <CardDescription>
              Invitations expire automatically and appear below with their current status.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canInvite ? (
              <form
                aria-busy={pendingAction === "invite"}
                className="grid gap-4"
                onSubmit={submitInvitation}
              >
                <div className="grid gap-2">
                  <Label htmlFor="invitation-email">Email address</Label>
                  <Input
                    autoComplete="email"
                    id="invitation-email"
                    onChange={(event) => {
                      setInviteEmail(event.target.value)
                      setResult(idleResult)
                    }}
                    required
                    type="email"
                    value={inviteEmail}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="invitation-role">Role</Label>
                  <NativeSelect
                    className="w-full"
                    id="invitation-role"
                    onChange={(event) => {
                      if (isOrganizationRole(event.target.value)) {
                        setInviteRole(event.target.value)
                      }
                    }}
                    value={inviteRole}
                  >
                    {availableRoles.map((role) => (
                      <NativeSelectOption key={role} value={role}>
                        {capitalize(role)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <Button disabled={pendingAction !== null || !inviteEmail} type="submit">
                  {pendingAction === "invite" ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus aria-hidden="true" />
                  )}
                  Send invitation
                </Button>
              </form>
            ) : (
              <Alert>
                <LockKeyhole aria-hidden="true" />
                <AlertDescription>
                  Your {actor.role} role cannot create or manage invitations.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>

      {canInvite || canCancelInvitations ? (
        <Card>
          <CardHeader>
            <CardTitle>Invitations</CardTitle>
            <CardDescription>
              Delivery and lifecycle status from Better Auth. Expired invitations cannot be used.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {state.data.invitations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No invitations have been created.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.data.invitations.map((invitation) => {
                    const status = invitation.expired ? "expired" : invitation.status
                    const actionKey = `invitation:${invitation.reference}`

                    return (
                      <TableRow key={invitation.reference}>
                        <TableCell>
                          <div className="font-medium">{invitation.email}</div>
                          <div className="text-xs text-muted-foreground">
                            Sent {formatDate(invitation.createdAt)}
                          </div>
                        </TableCell>
                        <TableCell>{capitalize(invitation.role)}</TableCell>
                        <TableCell>
                          <Badge variant={status === "pending" ? "secondary" : "outline"}>
                            {capitalize(status)}
                          </Badge>
                        </TableCell>
                        <TableCell>{formatDate(invitation.expiresAt)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            aria-label={`Cancel invitation for ${invitation.email}`}
                            disabled={
                              !canCancelInvitations ||
                              status !== "pending" ||
                              pendingAction !== null
                            }
                            onClick={() =>
                              void runMutation(actionKey, {
                                action: "cancel-invitation",
                                organizationId,
                                reference: invitation.reference,
                              })
                            }
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            {pendingAction === actionKey ? (
                              <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : null}
                            Cancel
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      ) : null}

      <MutationNotice result={result} />
    </section>
  )
}

function MemberRow({
  actor,
  actorIsOwner,
  availableRoles,
  canRemoveMembers,
  canUpdateMembers,
  member,
  organizationId,
  pendingAction,
  runMutation,
}: {
  readonly actor: OrganizationAccessSettingsProps["actor"]
  readonly actorIsOwner: boolean
  readonly availableRoles: readonly OrganizationRole[]
  readonly canRemoveMembers: boolean
  readonly canUpdateMembers: boolean
  readonly member: OrganizationMember
  readonly organizationId: string
  readonly pendingAction: string | null
  readonly runMutation: (
    actionKey: string,
    input: Parameters<typeof mutateOrganizationAccess>[0]
  ) => Promise<void>
}): React.JSX.Element {
  const currentRole = isOrganizationRole(member.role) ? member.role : "member"
  const [role, setRole] = useState<OrganizationRole>(currentRole)
  const isSelf = member.userId === actor.userId
  const canManageTarget = actorIsOwner || !hasOrganizationRole(member.role, "owner")
  const updateKey = `role:${member.id}`
  const removeKey = `remove:${member.id}`
  const busy = pendingAction !== null

  return (
    <TableRow>
      <TableCell>
        <div className="font-medium">
          {member.user.name} {isSelf ? <span className="text-muted-foreground">(you)</span> : null}
        </div>
        <div className="text-xs text-muted-foreground">{member.user.email}</div>
      </TableCell>
      <TableCell>
        <Label className="sr-only" htmlFor={`member-role-${member.id}`}>
          Role for {member.user.name}
        </Label>
        <NativeSelect
          disabled={!canUpdateMembers || !canManageTarget || busy}
          id={`member-role-${member.id}`}
          onChange={(event) => {
            if (isOrganizationRole(event.target.value)) {
              setRole(event.target.value)
            }
          }}
          size="sm"
          value={role}
        >
          {(availableRoles.includes(currentRole) ? availableRoles : [currentRole]).map(
            (availableRole) => (
              <NativeSelectOption key={availableRole} value={availableRole}>
                {capitalize(availableRole)}
              </NativeSelectOption>
            )
          )}
        </NativeSelect>
      </TableCell>
      <TableCell>
        <div className="flex justify-end gap-2">
          <Button
            aria-label={`Update role for ${member.user.name}`}
            disabled={!canUpdateMembers || !canManageTarget || role === currentRole || busy}
            onClick={() =>
              void runMutation(updateKey, {
                action: "update-member-role",
                memberId: member.id,
                organizationId,
                role,
              })
            }
            size="sm"
            type="button"
            variant="outline"
          >
            {pendingAction === updateKey ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : null}
            Update
          </Button>
          <Button
            aria-label={`Remove ${member.user.name}`}
            disabled={!canRemoveMembers || !canManageTarget || isSelf || busy}
            onClick={() =>
              void runMutation(removeKey, {
                action: "remove-member",
                memberId: member.id,
                organizationId,
              })
            }
            size="sm"
            type="button"
            variant="destructive"
          >
            {pendingAction === removeKey ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : null}
            Remove
          </Button>
        </div>
      </TableCell>
    </TableRow>
  )
}

function MutationNotice({
  result,
}: {
  readonly result: MutationViewState
}): React.JSX.Element | null {
  if (result.status === "idle") {
    return null
  }

  const success = result.status === "success"

  return (
    <Alert aria-live="polite" variant={success ? "default" : "destructive"}>
      {success ? <CheckCircle2 aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
      <AlertDescription>{result.message}</AlertDescription>
    </Alert>
  )
}

function isOrganizationRole(role: string): role is OrganizationRole {
  return role === "owner" || role === "admin" || role === "member"
}

function capitalize(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(value)
  )
}
