import { createApiActorContext } from "./context.js"
import { Effect } from "effect"

import { createApiKeyVerificationFailedError, createUnknownApiKeyConfigError } from "./errors.js"
import {
  isApiKeyConfigId,
  resolveApiKeyConfigIdFromKey,
  type ApiKeyConfigId,
  type ApiPermissionSet,
} from "./policy.js"

export type VerifyApiKeyInput = {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
}

type VerifiedApiKey = Parameters<typeof createApiActorContext>[0]

export type VerifyApiKeyAuthApi = {
  readonly verifyApiKey: (input: {
    readonly body: {
      readonly configId: ApiKeyConfigId
      readonly key: string
      readonly permissions?: ApiPermissionSet
    }
  }) => Promise<{
    readonly key?: VerifiedApiKey | null
    readonly valid: boolean
  }>
}

export type VerifyApiKeyEffectOptions = {
  readonly authApi?: VerifyApiKeyAuthApi
}

export const verifyApiKeyEffect = Effect.fn("auth.verifyApiKey")(function* (
  input: VerifyApiKeyInput,
  options: VerifyApiKeyEffectOptions = {}
) {
  const inferredConfigId = resolveApiKeyConfigIdFromKey(input.key)
  const explicitConfigId =
    input.configId !== undefined && input.configId.length > 0
      ? yield* parseExplicitApiKeyConfigIdEffect(input.configId)
      : null
  const configId = explicitConfigId ?? inferredConfigId

  if (
    configId === null ||
    configId.length === 0 ||
    inferredConfigId === null ||
    inferredConfigId.length === 0 ||
    inferredConfigId !== configId
  ) {
    return null
  }

  const authApi = yield* resolveVerifyApiKeyAuthApiEffect(options.authApi)
  const result = yield* Effect.tryPromise({
    try: () =>
      authApi.verifyApiKey({
        body: {
          configId,
          key: input.key,
          permissions: input.permissions,
        },
      }),
    catch: (cause) => createApiKeyVerificationFailedError(cause),
  })

  if (
    !result.valid ||
    !result.key ||
    result.key.configId !== configId ||
    !result.key.id.trim() ||
    !result.key.referenceId.trim()
  ) {
    return null
  }

  return createApiActorContext(result.key)
})

const resolveVerifyApiKeyAuthApiEffect = Effect.fn("auth.verifyApiKey.resolveAuthApi")(function* (
  authApi: VerifyApiKeyAuthApi | undefined
) {
  if (authApi) {
    return authApi
  }

  return yield* Effect.fail(
    createApiKeyVerificationFailedError(
      new Error("Missing Better Auth API dependency. Use @repo/auth/server or pass authApi.")
    )
  )
})

const parseExplicitApiKeyConfigIdEffect = Effect.fn("auth.verifyApiKey.parseExplicitConfigId")(
  function* (configId: string) {
    if (isApiKeyConfigId(configId)) {
      return configId
    }

    return yield* Effect.fail(createUnknownApiKeyConfigError(configId))
  }
)
