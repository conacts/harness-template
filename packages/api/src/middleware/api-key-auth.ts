import { hasApiPermission } from "@repo/auth"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import type { Context, MiddlewareHandler } from "hono"

import { ApiError } from "../errors.js"

export const apiKeyHeaderName = "x-api-key"

export type ApiAuthVariables = {
  apiActor: ApiActorContext
}

export type ApiKeyVerifier = (options: {
  configId?: string
  key: string
}) => Promise<ApiActorContext | null>

export type RequireApiKeyOptions = {
  configId?: string
  permissions?: ApiPermissionSet
  verifyApiKey: ApiKeyVerifier
}

export function requireApiKey(
  options: RequireApiKeyOptions
): MiddlewareHandler<{ Variables: ApiAuthVariables }> {
  return async (c, next) => {
    const key = c.req.header(apiKeyHeaderName)

    if (!key) {
      throw new ApiError(401, "API_KEY_MISSING", "Missing API key.")
    }

    const actor = await options.verifyApiKey({
      configId: options.configId,
      key,
    })

    if (!actor) {
      throw new ApiError(401, "API_KEY_INVALID", "Invalid API key.")
    }

    if (options.permissions && !hasApiPermission(actor, options.permissions)) {
      throw new ApiError(403, "API_KEY_FORBIDDEN", "API key is missing required permissions.")
    }

    c.set("apiActor", actor)
    await next()
  }
}

export function getApiActor(c: Context<{ Variables: ApiAuthVariables }>): ApiActorContext {
  return c.get("apiActor")
}
