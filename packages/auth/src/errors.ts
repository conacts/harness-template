export const authErrorCodes = [
  "AUTH_API_KEY_CONFIG_UNKNOWN",
  "AUTH_API_KEY_LIMIT_EXCEEDED",
  "AUTH_API_KEY_OWNER_CONFLICT",
  "AUTH_API_KEY_OWNER_FILTER_CONFLICT",
  "AUTH_API_KEY_OWNER_REQUIRED",
  "AUTH_API_KEY_OPERATION_FAILED",
  "AUTH_API_KEY_PAGINATION_INVALID",
  "AUTH_API_KEY_RAW_KEY_MISSING",
  "AUTH_API_KEY_VERIFICATION_FAILED",
] as const

export type AuthErrorCode = (typeof authErrorCodes)[number]

export class AuthError extends Error {
  readonly code: AuthErrorCode

  constructor(code: AuthErrorCode, message: string, options: { cause?: unknown } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = "AuthError"
    this.code = code
  }
}

export function createUnknownApiKeyConfigError(configId: string) {
  return new AuthError("AUTH_API_KEY_CONFIG_UNKNOWN", `Unknown API key config id: ${configId}.`)
}

export function createApiKeyOwnerConflictError(configId: string) {
  return new AuthError(
    "AUTH_API_KEY_OWNER_CONFLICT",
    `organizationId cannot be provided when creating ${configId} user-owned API keys.`
  )
}

export function createApiKeyOwnerFilterConflictError() {
  return new AuthError(
    "AUTH_API_KEY_OWNER_FILTER_CONFLICT",
    "List API keys by organizationId or userId, not both."
  )
}

export function createApiKeyOwnerRequiredError(configId: string) {
  return new AuthError(
    "AUTH_API_KEY_OWNER_REQUIRED",
    `organizationId is required when creating ${configId} API keys.`
  )
}

export function createApiKeyLimitExceededError(limit: number, maximum: number) {
  return new AuthError(
    "AUTH_API_KEY_LIMIT_EXCEEDED",
    `API key list limit must be less than or equal to ${maximum}. Received: ${limit}.`
  )
}

export function createApiKeyPaginationInvalidError(field: string, value: number) {
  return new AuthError(
    "AUTH_API_KEY_PAGINATION_INVALID",
    `API key list ${field} must be a non-negative integer. Received: ${value}.`
  )
}

export function createApiKeyRawKeyMissingError() {
  return new AuthError(
    "AUTH_API_KEY_RAW_KEY_MISSING",
    "Created API key response did not include the raw key."
  )
}

export function createApiKeyOperationFailedError(operation: string, cause: unknown) {
  return new AuthError("AUTH_API_KEY_OPERATION_FAILED", `API key operation failed: ${operation}.`, {
    cause,
  })
}

export function createApiKeyVerificationFailedError(cause: unknown) {
  return new AuthError(
    "AUTH_API_KEY_VERIFICATION_FAILED",
    "API key verification failed unexpectedly.",
    { cause }
  )
}
