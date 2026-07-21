import type { AuthError } from "./errors.js"

export const organizationApiKeyErrorCodes = [
  "AUTH_ORGANIZATION_API_KEY_AUDIT_FAILED",
  "AUTH_ORGANIZATION_API_KEY_CONFIG_UNSUPPORTED",
  "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID",
  "AUTH_ORGANIZATION_API_KEY_PERMISSION_DENIED",
] as const

export type OrganizationApiKeyErrorCode = (typeof organizationApiKeyErrorCodes)[number]

export class OrganizationApiKeyAuditError extends Error {
  readonly code = "AUTH_ORGANIZATION_API_KEY_AUDIT_FAILED"

  constructor(options: { readonly cause: unknown }) {
    super("Required API key audit history could not be recorded.", options)
    this.name = "OrganizationApiKeyAuditError"
  }
}

export class OrganizationApiKeyConfigUnsupportedError extends Error {
  readonly code = "AUTH_ORGANIZATION_API_KEY_CONFIG_UNSUPPORTED"

  constructor(readonly configId: string) {
    super("API key configuration is not available for organization settings.")
    this.name = "OrganizationApiKeyConfigUnsupportedError"
  }
}

export class OrganizationApiKeyInputError extends Error {
  readonly code = "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID"

  constructor(
    readonly field: string,
    message: string
  ) {
    super(message)
    this.name = "OrganizationApiKeyInputError"
  }
}

export class OrganizationApiKeyPermissionDeniedError extends Error {
  readonly code = "AUTH_ORGANIZATION_API_KEY_PERMISSION_DENIED"

  constructor(readonly permission: "create" | "delete" | "read" | "update") {
    super("The active organization membership cannot perform this API key operation.")
    this.name = "OrganizationApiKeyPermissionDeniedError"
  }
}

export type OrganizationApiKeyError =
  | AuthError
  | OrganizationApiKeyAuditError
  | OrganizationApiKeyConfigUnsupportedError
  | OrganizationApiKeyInputError
  | OrganizationApiKeyPermissionDeniedError

export function isOrganizationApiKeyError(error: unknown): error is OrganizationApiKeyError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    (error.code.startsWith("AUTH_API_KEY_") ||
      organizationApiKeyErrorCodes.includes(error.code as OrganizationApiKeyErrorCode))
  )
}
