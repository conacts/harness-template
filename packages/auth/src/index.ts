export { createApiActorContext, hasApiPermission } from "./context.js"
export {
  ApiKeyLimitExceededError,
  ApiKeyOperationFailedError,
  ApiKeyOwnerConflictError,
  ApiKeyOwnerFilterConflictError,
  ApiKeyOwnerRequiredError,
  ApiKeyPaginationInvalidError,
  ApiKeyRawKeyMissingError,
  ApiKeyVerificationFailedError,
  UnknownApiKeyConfigError,
  authErrorCodes,
  isAuthError,
} from "./errors.js"
export { isApiPermissionSet, normalizeApiPermissionSet } from "./permission-set.js"
export {
  apiKeyConfigDefinitions,
  apiKeyConfigIds,
  apiKeyConfigs,
  apiKeyEnvironments,
  apiKeyPermissions,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
  isApiKeyConfigId,
  resolveApiKeyConfigIdFromKey,
  resolveApiKeyEnvironment,
  resolveApiKeyReferenceType,
} from "./policy.js"
export type { AuthError, AuthErrorCode } from "./errors.js"
export type {
  ApiActorContext,
  ApiKeyConfigId,
  ApiKeyEnvironment,
  ApiKeyReferenceType,
  ApiPermissionSet,
} from "./policy.js"
