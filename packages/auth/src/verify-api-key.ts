import { createApiActorContext } from "./context.js"
import { Effect } from "effect"
import { createApiKeyVerificationFailedError, createUnknownApiKeyConfigError } from "./errors.js"
import {
  isApiKeyConfigId,
  resolveApiKeyConfigIdFromKey,
  type ApiActorContext,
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

export async function verifyApiKey(
  input: VerifyApiKeyInput,
  options: VerifyApiKeyEffectOptions = {}
): Promise<ApiActorContext | null> {
  return Effect.runPromise(verifyApiKeyEffect(input, options))
}

export const verifyApiKeyEffect = Effect.fn("auth.verifyApiKey")(function* (
  input: VerifyApiKeyInput,
  options: VerifyApiKeyEffectOptions = {}
) {
  const configId = input.configId
    ? yield* parseExplicitApiKeyConfigIdEffect(input.configId)
    : resolveApiKeyConfigIdFromKey(input.key)

  if (!configId) {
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

  if (!result.valid || !result.key) {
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

  const { auth } = yield* Effect.tryPromise({
    try: () => import("./better-auth.js"),
    catch: (cause) => createApiKeyVerificationFailedError(cause),
  })

  return auth.api
})

const parseExplicitApiKeyConfigIdEffect = Effect.fn("auth.verifyApiKey.parseExplicitConfigId")(
  function* (configId: string) {
    if (isApiKeyConfigId(configId)) {
      return configId
    }

    return yield* Effect.fail(createUnknownApiKeyConfigError(configId))
  }
)
