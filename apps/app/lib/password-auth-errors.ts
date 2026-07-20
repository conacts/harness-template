const passwordAuthErrorMessages = {
  "account-unavailable": "An account with this email could not be created. Try signing in instead.",
  "invalid-credentials": "Email or password is incorrect.",
  "invalid-request": "Enter a valid email, name, and password before continuing.",
  unavailable: "Authentication is temporarily unavailable. Try again.",
} as const

export type PasswordAuthErrorCode = keyof typeof passwordAuthErrorMessages

export function getPasswordAuthErrorMessage(value: unknown): string | undefined {
  const code = Array.isArray(value) ? value[0] : value

  if (typeof code !== "string" || !(code in passwordAuthErrorMessages)) {
    return undefined
  }

  return passwordAuthErrorMessages[code as PasswordAuthErrorCode]
}

export function getPasswordAuthReturnTo(value: unknown): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value

  if (
    typeof candidate !== "string" ||
    candidate.length === 0 ||
    candidate.length > 2048 ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//")
  ) {
    return undefined
  }

  try {
    const baseUrl = new URL("https://app.invalid")
    const returnUrl = new URL(candidate, baseUrl)

    if (returnUrl.origin !== baseUrl.origin) {
      return undefined
    }

    return `${returnUrl.pathname}${returnUrl.search}${returnUrl.hash}`
  } catch {
    return undefined
  }
}
