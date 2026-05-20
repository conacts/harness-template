import { auth } from "./better-auth.js"
import { createApiActorContext } from "./context.js"
import { parseOptionalApiKeyConfigId } from "./api-key-config-validation.js"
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
  const configId = options.configId
    ? parseOptionalApiKeyConfigId(options.configId)
    : resolveApiKeyConfigIdFromKey(options.key)

  if (!configId) {
    return null
  }

  const result = await auth.api.verifyApiKey({
    body: {
      configId,
      key: options.key,
      permissions: options.permissions,
    },
  })

  if (!result.valid || !result.key) {
    return null
  }

  return createApiActorContext(result.key)
}
