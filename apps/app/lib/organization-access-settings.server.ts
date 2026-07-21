import { createOrganizationInvitationReference } from "@repo/auth/invitation-reference"
import { z } from "zod"

import {
  organizationAccessSettingsSchema,
  type OrganizationAccessSettingsState,
} from "./organization-access-settings"

const rawMemberListSchema = z.object({
  members: z.array(
    z.object({
      createdAt: z.string(),
      id: z.string(),
      organizationId: z.string(),
      role: z.string(),
      user: z.object({
        email: z.email(),
        id: z.string(),
        image: z.string().nullable().optional(),
        name: z.string(),
      }),
      userId: z.string(),
    })
  ),
  total: z.number().int().nonnegative(),
})

const rawInvitationSchema = z.object({
  createdAt: z.string(),
  email: z.email(),
  expiresAt: z.string(),
  id: z.string(),
  organizationId: z.string(),
  role: z.string(),
  status: z.enum(["pending", "accepted", "rejected", "canceled"]),
})

type LoadOrganizationAccessSettingsOptions = {
  readonly apiUrl: string
  readonly fetch?: typeof fetch
  readonly includeInvitations: boolean
}

export class OrganizationInvitationResolutionError extends Error {
  constructor(
    readonly reason: "authorization" | "failure",
    options?: ErrorOptions
  ) {
    super("The organization invitation reference could not be resolved.", options)
    this.name = "OrganizationInvitationResolutionError"
  }
}

export async function loadOrganizationAccessSettings(
  cookie: string,
  organizationId: string,
  options: LoadOrganizationAccessSettingsOptions
): Promise<OrganizationAccessSettingsState> {
  const request = options.fetch ?? fetch
  const headers = cookie ? { cookie } : undefined

  try {
    const memberUrl = new URL("/api/auth/organization/list-members", options.apiUrl)
    memberUrl.searchParams.set("organizationId", organizationId)
    memberUrl.searchParams.set("limit", "100")
    memberUrl.searchParams.set("sortBy", "createdAt")
    memberUrl.searchParams.set("sortDirection", "asc")

    const invitationUrl = new URL("/api/auth/organization/list-invitations", options.apiUrl)
    invitationUrl.searchParams.set("organizationId", organizationId)

    const [membersResponse, invitationsResponse] = await Promise.all([
      request(memberUrl, { cache: "no-store", headers }),
      options.includeInvitations
        ? request(invitationUrl, { cache: "no-store", headers })
        : Promise.resolve(Response.json([])),
    ])

    if ([membersResponse.status, invitationsResponse.status].includes(401)) {
      return { status: "unauthorized" }
    }

    if ([membersResponse.status, invitationsResponse.status].includes(403)) {
      return { status: "unauthorized" }
    }

    if (!membersResponse.ok || !invitationsResponse.ok) {
      return { status: "failure" }
    }

    const members = rawMemberListSchema.safeParse(await membersResponse.json())
    const invitations = z.array(rawInvitationSchema).safeParse(await invitationsResponse.json())

    if (!members.success || !invitations.success) {
      return { status: "failure" }
    }

    const data = organizationAccessSettingsSchema.parse({
      invitations: invitations.data
        .filter((invitation) => invitation.organizationId === organizationId)
        .map(({ id, organizationId: _organizationId, ...invitation }) => ({
          ...invitation,
          expired:
            invitation.status === "pending" &&
            new Date(invitation.expiresAt).getTime() <= Date.now(),
          reference: createOrganizationInvitationReference(id),
        })),
      members: members.data.members.filter((member) => member.organizationId === organizationId),
      totalMembers: members.data.total,
    })

    return { data, status: "ready" }
  } catch {
    return { status: "failure" }
  }
}

export async function resolveOrganizationInvitationId(
  cookie: string,
  organizationId: string,
  reference: string,
  options: { readonly apiUrl: string; readonly fetch?: typeof fetch }
): Promise<string | null> {
  const request = options.fetch ?? fetch
  const url = new URL("/api/auth/organization/list-invitations", options.apiUrl)
  url.searchParams.set("organizationId", organizationId)

  let response: Response

  try {
    response = await request(url, {
      cache: "no-store",
      headers: cookie ? { cookie } : undefined,
    })
  } catch (cause) {
    throw new OrganizationInvitationResolutionError("failure", { cause })
  }

  if (response.status === 401 || response.status === 403) {
    throw new OrganizationInvitationResolutionError("authorization")
  }

  if (!response.ok) {
    throw new OrganizationInvitationResolutionError("failure")
  }

  let body: unknown

  try {
    body = await response.json()
  } catch (cause) {
    throw new OrganizationInvitationResolutionError("failure", { cause })
  }

  const invitations = z.array(rawInvitationSchema).safeParse(body)

  if (!invitations.success) {
    throw new OrganizationInvitationResolutionError("failure")
  }

  return (
    invitations.data.find(
      (invitation) =>
        invitation.organizationId === organizationId &&
        createOrganizationInvitationReference(invitation.id) === reference
    )?.id ?? null
  )
}
