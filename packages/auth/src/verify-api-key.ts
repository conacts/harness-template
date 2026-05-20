import { auth } from "./better-auth.js"
import { createApiActorContext } from "./context.js"
import { parseOptionalApiKeyConfigId } from "./api-key-config-validation.js"
import { Effect } from "effect"
import { AuthError, createApiKeyVerificationFailedError } from "./errors.js"
import {
  resolveApiKeyConfigIdFromKey,
  type ApiActorContext,
  type ApiPermissionSet,
} from "./policy.js"

export async function verifyApiKey(options: {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
}): Promise<ApiActorContext | null> {
  return Effect.runPromise(verifyApiKeyEffect(options))
}

export const verifyApiKeyEffect = Effect.fn("auth.verifyApiKey")(function* (options: {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
}) {
  const configId = options.configId
    ? yield* Effect.try({
        try: () => parseOptionalApiKeyConfigId(options.configId),
        catch: toAuthVerificationError,
      })
    : resolveApiKeyConfigIdFromKey(options.key)

  if (!configId) {
    return null
  }

  const result = yield* Effect.tryPromise({
    try: () =>
      auth.api.verifyApiKey({
        body: {
          configId,
          key: options.key,
          permissions: options.permissions,
        },
      }),
    catch: (cause) => createApiKeyVerificationFailedError(cause),
  })

  if (!result.valid || !result.key) {
    return null
  }

  return createApiActorContext(result.key)
})

function toAuthVerificationError(cause: unknown): AuthError {
  if (cause instanceof AuthError) {
    return cause
  }

  return createApiKeyVerificationFailedError(cause)
}
