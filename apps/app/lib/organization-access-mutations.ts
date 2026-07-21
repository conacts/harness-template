import type {
  OrganizationAccessMutationResult,
  OrganizationRole,
} from "./organization-access-settings"

type OrganizationAccessMutationInput =
  | {
      readonly action: "cancel-invitation"
      readonly organizationId: string
      readonly reference: string
    }
  | {
      readonly action: "invite"
      readonly email: string
      readonly organizationId: string
      readonly role: OrganizationRole
    }
  | {
      readonly action: "remove-member"
      readonly memberId: string
      readonly organizationId: string
    }
  | {
      readonly action: "update-member-role"
      readonly memberId: string
      readonly organizationId: string
      readonly role: OrganizationRole
    }

export async function mutateOrganizationAccess(
  input: OrganizationAccessMutationInput,
  request: typeof fetch = fetch
): Promise<OrganizationAccessMutationResult> {
  let response: Response

  try {
    response = await request("/auth/organization-settings", {
      body: JSON.stringify(input),
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      method: "POST",
    })
  } catch {
    return unavailableResult()
  }

  if (response.ok) {
    return {
      message: successMessages[input.action],
      status: "success",
    }
  }

  if (response.status === 401 || response.status === 403) {
    return {
      message: "You do not have permission to make this change. Refresh and try again.",
      status: "authorization",
    }
  }

  if (response.status === 400 || response.status === 409 || response.status === 422) {
    return {
      message:
        "The requested membership or invitation change is no longer valid. Refresh and try again.",
      status: "validation",
    }
  }

  return unavailableResult()
}

const successMessages = {
  "cancel-invitation": "Invitation canceled.",
  invite: "Invitation sent.",
  "remove-member": "Member removed.",
  "update-member-role": "Member role updated.",
} as const

function unavailableResult(): OrganizationAccessMutationResult {
  return {
    message:
      "Organization access is temporarily unavailable. Refresh to confirm whether the change saved.",
    status: "failure",
  }
}
