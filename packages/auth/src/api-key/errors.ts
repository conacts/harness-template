import { Schema } from "effect"

export const authErrorCodes = [
  "AUTH_API_KEY_CONFIG_UNKNOWN",
  "AUTH_API_KEY_LIMIT_EXCEEDED",
  "AUTH_API_KEY_NOT_FOUND",
  "AUTH_API_KEY_OWNER_CONFLICT",
  "AUTH_API_KEY_OWNER_FILTER_CONFLICT",
  "AUTH_API_KEY_OWNER_REQUIRED",
  "AUTH_API_KEY_OWNER_TYPE_MISMATCH",
  "AUTH_API_KEY_OPERATION_FAILED",
  "AUTH_API_KEY_PAGINATION_INVALID",
  "AUTH_API_KEY_RAW_KEY_MISSING",
  "AUTH_API_KEY_VERIFICATION_FAILED",
] as const

export type AuthErrorCode = (typeof authErrorCodes)[number]

const authErrorCodeSet: ReadonlySet<string> = new Set(authErrorCodes)

export class UnknownApiKeyConfigError extends Schema.TaggedErrorClass<UnknownApiKeyConfigError>()(
  "UnknownApiKeyConfigError",
  {
    code: Schema.Literal("AUTH_API_KEY_CONFIG_UNKNOWN"),
    configId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly configId: string }) {
    super({
      ...args,
      code: "AUTH_API_KEY_CONFIG_UNKNOWN",
      message: `Unknown API key config id: ${args.configId}.`,
    })
  }
}

export class ApiKeyOwnerConflictError extends Schema.TaggedErrorClass<ApiKeyOwnerConflictError>()(
  "ApiKeyOwnerConflictError",
  {
    code: Schema.Literal("AUTH_API_KEY_OWNER_CONFLICT"),
    configId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly configId: string }) {
    super({
      ...args,
      code: "AUTH_API_KEY_OWNER_CONFLICT",
      message: `organizationId cannot be provided when creating ${args.configId} user-owned API keys.`,
    })
  }
}

export class ApiKeyOwnerFilterConflictError extends Schema.TaggedErrorClass<ApiKeyOwnerFilterConflictError>()(
  "ApiKeyOwnerFilterConflictError",
  {
    code: Schema.Literal("AUTH_API_KEY_OWNER_FILTER_CONFLICT"),
    message: Schema.String,
  }
) {
  constructor() {
    super({
      code: "AUTH_API_KEY_OWNER_FILTER_CONFLICT",
      message: "List API keys by organizationId or userId, not both.",
    })
  }
}

export class ApiKeyOwnerRequiredError extends Schema.TaggedErrorClass<ApiKeyOwnerRequiredError>()(
  "ApiKeyOwnerRequiredError",
  {
    code: Schema.Literal("AUTH_API_KEY_OWNER_REQUIRED"),
    configId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly configId: string }) {
    super({
      ...args,
      code: "AUTH_API_KEY_OWNER_REQUIRED",
      message: `organizationId is required when creating ${args.configId} API keys.`,
    })
  }
}

export class ApiKeyOwnerTypeMismatchError extends Schema.TaggedErrorClass<ApiKeyOwnerTypeMismatchError>()(
  "ApiKeyOwnerTypeMismatchError",
  {
    code: Schema.Literal("AUTH_API_KEY_OWNER_TYPE_MISMATCH"),
    configId: Schema.String,
    expectedOwnerType: Schema.Literals(["organization", "user"]),
    message: Schema.String,
    receivedOwnerType: Schema.Literals(["organization", "user"]),
  }
) {
  constructor(args: {
    readonly configId: string
    readonly expectedOwnerType: "organization" | "user"
    readonly receivedOwnerType: "organization" | "user"
  }) {
    super({
      ...args,
      code: "AUTH_API_KEY_OWNER_TYPE_MISMATCH",
      message: `API key config ${args.configId} is ${args.expectedOwnerType}-owned, not ${args.receivedOwnerType}-owned.`,
    })
  }
}

export class ApiKeyLimitExceededError extends Schema.TaggedErrorClass<ApiKeyLimitExceededError>()(
  "ApiKeyLimitExceededError",
  {
    code: Schema.Literal("AUTH_API_KEY_LIMIT_EXCEEDED"),
    limit: Schema.Number,
    maximum: Schema.Number,
    message: Schema.String,
  }
) {
  constructor(args: { readonly limit: number; readonly maximum: number }) {
    super({
      ...args,
      code: "AUTH_API_KEY_LIMIT_EXCEEDED",
      message: `API key list limit must be less than or equal to ${args.maximum}. Received: ${args.limit}.`,
    })
  }
}

export class ApiKeyNotFoundError extends Schema.TaggedErrorClass<ApiKeyNotFoundError>()(
  "ApiKeyNotFoundError",
  {
    code: Schema.Literal("AUTH_API_KEY_NOT_FOUND"),
    keyId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly keyId: string }) {
    super({
      ...args,
      code: "AUTH_API_KEY_NOT_FOUND",
      message: "API key was not found for the active organization.",
    })
  }
}

export class ApiKeyPaginationInvalidError extends Schema.TaggedErrorClass<ApiKeyPaginationInvalidError>()(
  "ApiKeyPaginationInvalidError",
  {
    code: Schema.Literal("AUTH_API_KEY_PAGINATION_INVALID"),
    field: Schema.String,
    message: Schema.String,
    value: Schema.Number,
  }
) {
  constructor(args: { readonly field: string; readonly value: number }) {
    super({
      ...args,
      code: "AUTH_API_KEY_PAGINATION_INVALID",
      message: `API key list ${args.field} must be a non-negative integer. Received: ${args.value}.`,
    })
  }
}

export class ApiKeyRawKeyMissingError extends Schema.TaggedErrorClass<ApiKeyRawKeyMissingError>()(
  "ApiKeyRawKeyMissingError",
  {
    code: Schema.Literal("AUTH_API_KEY_RAW_KEY_MISSING"),
    message: Schema.String,
  }
) {
  constructor() {
    super({
      code: "AUTH_API_KEY_RAW_KEY_MISSING",
      message: "Created API key response did not include the raw key.",
    })
  }
}

export class ApiKeyOperationFailedError extends Schema.TaggedErrorClass<ApiKeyOperationFailedError>()(
  "ApiKeyOperationFailedError",
  {
    cause: Schema.Defect,
    code: Schema.Literal("AUTH_API_KEY_OPERATION_FAILED"),
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      code: "AUTH_API_KEY_OPERATION_FAILED",
      message: `API key operation failed: ${args.operation}.`,
    })
  }
}

export class ApiKeyVerificationFailedError extends Schema.TaggedErrorClass<ApiKeyVerificationFailedError>()(
  "ApiKeyVerificationFailedError",
  {
    cause: Schema.Defect,
    code: Schema.Literal("AUTH_API_KEY_VERIFICATION_FAILED"),
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      code: "AUTH_API_KEY_VERIFICATION_FAILED",
      message: "API key verification failed unexpectedly.",
    })
  }
}

export type AuthError =
  | ApiKeyLimitExceededError
  | ApiKeyNotFoundError
  | ApiKeyOperationFailedError
  | ApiKeyOwnerConflictError
  | ApiKeyOwnerFilterConflictError
  | ApiKeyOwnerRequiredError
  | ApiKeyOwnerTypeMismatchError
  | ApiKeyPaginationInvalidError
  | ApiKeyRawKeyMissingError
  | ApiKeyVerificationFailedError
  | UnknownApiKeyConfigError

export function isAuthError(error: unknown): error is AuthError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    authErrorCodeSet.has(error.code)
  )
}

export function createUnknownApiKeyConfigError(configId: string) {
  return new UnknownApiKeyConfigError({ configId })
}

export function createApiKeyOwnerConflictError(configId: string) {
  return new ApiKeyOwnerConflictError({ configId })
}

export function createApiKeyOwnerFilterConflictError() {
  return new ApiKeyOwnerFilterConflictError()
}

export function createApiKeyOwnerRequiredError(configId: string) {
  return new ApiKeyOwnerRequiredError({ configId })
}

export function createApiKeyOwnerTypeMismatchError(
  configId: string,
  expectedOwnerType: "organization" | "user",
  receivedOwnerType: "organization" | "user"
) {
  return new ApiKeyOwnerTypeMismatchError({ configId, expectedOwnerType, receivedOwnerType })
}

export function createApiKeyLimitExceededError(limit: number, maximum: number) {
  return new ApiKeyLimitExceededError({ limit, maximum })
}

export function createApiKeyNotFoundError(keyId: string) {
  return new ApiKeyNotFoundError({ keyId })
}

export function createApiKeyPaginationInvalidError(field: string, value: number) {
  return new ApiKeyPaginationInvalidError({ field, value })
}

export function createApiKeyRawKeyMissingError() {
  return new ApiKeyRawKeyMissingError()
}

export function createApiKeyOperationFailedError(operation: string, cause: unknown) {
  return new ApiKeyOperationFailedError({ cause, operation })
}

export function createApiKeyVerificationFailedError(cause: unknown) {
  return new ApiKeyVerificationFailedError({ cause })
}
