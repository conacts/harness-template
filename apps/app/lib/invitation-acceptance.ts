const invitationAcceptanceErrorMessages = {
  "invalid-invitation": "This invitation link is invalid.",
  "invitation-unavailable":
    "This invitation cannot be accepted. It may be expired, already used, or intended for another account.",
  "sign-in-required":
    "Sign in or create an account with the invited email address before accepting this invitation.",
  unavailable: "Invitation acceptance is temporarily unavailable. Try again.",
} as const

export type InvitationAcceptanceErrorCode = keyof typeof invitationAcceptanceErrorMessages

export function getInvitationAcceptanceErrorMessage(value: unknown): string | undefined {
  const code = firstQueryValue(value)

  if (code === undefined || code.length === 0 || !isInvitationAcceptanceErrorCode(code)) {
    return undefined
  }

  return invitationAcceptanceErrorMessages[code]
}

export function getInvitationId(value: unknown): string | undefined {
  const invitationId = firstQueryValue(value)?.trim()

  return invitationId !== undefined && invitationId.length > 0 && invitationId.length <= 512
    ? invitationId
    : undefined
}

export function getInvitationReturnTo(invitationId: string): string {
  const search = new URLSearchParams({ id: invitationId })

  return `/accept-invitation?${search.toString()}`
}

function firstQueryValue(value: unknown): string | undefined {
  const candidate = firstArrayEntry(value)

  return typeof candidate === "string" ? candidate : undefined
}

function firstArrayEntry(value: unknown): unknown {
  if (!Array.isArray(value)) {
    return value
  }
  const entries: unknown[] = value
  return entries[0]
}

function isInvitationAcceptanceErrorCode(value: string): value is InvitationAcceptanceErrorCode {
  return Object.hasOwn(invitationAcceptanceErrorMessages, value)
}
