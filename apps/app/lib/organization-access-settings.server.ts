import { createOrganizationInvitationReference } from "@repo/auth/invitation-reference"
import { z } from "zod"

import {
  organizationAccessSettingsSchema,
  type OrganizationAccessSettingsState,
} from "./organization-access-settings"
import { mergeServerApiRequestHeaders } from "./api-request-headers"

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

const memberPageSize = 100

type MemberListLoadResult =
  | { readonly status: "failure" }
  | { readonly status: "unauthorized" }
  | { readonly data: z.infer<typeof rawMemberListSchema>; readonly status: "ready" }

type LoadOrganizationAccessSettingsOptions = {
  readonly apiUrl: string
  readonly fetch?: typeof fetch
  readonly includeInvitations: boolean
  readonly trustedHeaders?: HeadersInit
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
  const headers = mergeServerApiRequestHeaders(cookie, options.trustedHeaders)

  try {
    const invitationUrl = new URL("/api/auth/organization/list-invitations", options.apiUrl)
    invitationUrl.searchParams.set("organizationId", organizationId)

    const [membersState, invitationsResponse] = await Promise.all([
      loadAllOrganizationMembers(request, headers, options.apiUrl, organizationId),
      options.includeInvitations
        ? request(invitationUrl, { cache: "no-store", headers })
        : Promise.resolve(Response.json([])),
    ])

    if (membersState.status === "unauthorized" || invitationsResponse.status === 401) {
      return { status: "unauthorized" }
    }

    if (invitationsResponse.status === 403) {
      return { status: "unauthorized" }
    }

    if (membersState.status === "failure" || !invitationsResponse.ok) {
      return { status: "failure" }
    }

    const invitations = z.array(rawInvitationSchema).safeParse(await invitationsResponse.json())

    if (!invitations.success) {
      return { status: "failure" }
    }

    const data = organizationAccessSettingsSchema.parse({
      invitations: invitations.data
        .filter((invitation) => invitation.organizationId === organizationId)
        .map(({ id, organizationId: _organizationId, ...invitation }) => ({
          ...invitation,
          expired: isPendingInvitationExpired(invitation),
          reference: createOrganizationInvitationReference(id),
        })),
      members: membersState.data.members.filter(
        (member) => member.organizationId === organizationId
      ),
      totalMembers: membersState.data.total,
    })

    return { data, status: "ready" }
  } catch {
    return { status: "failure" }
  }
}

async function loadAllOrganizationMembers(
  request: typeof fetch,
  headers: HeadersInit | undefined,
  apiUrl: string,
  organizationId: string
): Promise<MemberListLoadResult> {
  const members: z.infer<typeof rawMemberListSchema>["members"] = []
  let offset = 0
  let total = 0

  do {
    const memberUrl = new URL("/api/auth/organization/list-members", apiUrl)
    memberUrl.searchParams.set("organizationId", organizationId)
    memberUrl.searchParams.set("limit", String(memberPageSize))
    memberUrl.searchParams.set("offset", String(offset))
    memberUrl.searchParams.set("sortBy", "createdAt")
    memberUrl.searchParams.set("sortDirection", "asc")

    const response = await request(memberUrl, { cache: "no-store", headers })

    if (response.status === 401 || response.status === 403) {
      return { status: "unauthorized" }
    }

    if (!response.ok) {
      return { status: "failure" }
    }

    const page = rawMemberListSchema.safeParse(await response.json())

    if (!page.success) {
      return { status: "failure" }
    }

    total = page.data.total
    members.push(...page.data.members)
    offset += page.data.members.length

    if (page.data.members.length === 0 && offset < total) {
      return { status: "failure" }
    }
  } while (offset < total)

  return { data: { members, total }, status: "ready" }
}

export async function resolveOrganizationInvitationId(
  cookie: string,
  organizationId: string,
  reference: string,
  options: {
    readonly apiUrl: string
    readonly fetch?: typeof fetch
    readonly trustedHeaders?: HeadersInit
  }
): Promise<string | null> {
  const request = options.fetch ?? fetch
  const url = new URL("/api/auth/organization/list-invitations", options.apiUrl)
  url.searchParams.set("organizationId", organizationId)

  let response: Response

  try {
    response = await request(url, {
      cache: "no-store",
      headers: mergeServerApiRequestHeaders(cookie, options.trustedHeaders),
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
        invitation.status === "pending" &&
        !isPendingInvitationExpired(invitation) &&
        createOrganizationInvitationReference(invitation.id) === reference
    )?.id ?? null
  )
}

function isPendingInvitationExpired(
  invitation: Pick<z.infer<typeof rawInvitationSchema>, "expiresAt" | "status">
): boolean {
  return invitation.status === "pending" && new Date(invitation.expiresAt).getTime() <= Date.now()
}
