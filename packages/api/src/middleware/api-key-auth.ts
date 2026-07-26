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
    const key = readApiKeyHeader(c)
    const actor = await resolveApiKeyActor({
      configId: options.configId,
      key: key ?? "",
      permissions: options.permissions,
      verifyApiKey: options.verifyApiKey,
    })

    c.set("apiActor", actor)
    await next()
  }
}

export async function resolveApiKeyActor(options: {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
  verifyApiKey: ApiKeyVerifier
}): Promise<ApiActorContext> {
  const key = options.key.trim()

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

  return actor
}

export function getApiActor(c: Context): ApiActorContext {
  const actor = Reflect.get(c.var, "apiActor") as ApiActorContext | undefined

  if (!actor) {
    throw new Error("API actor context is missing. Did this route run requireApiKey middleware?")
  }

  return actor
}

function readApiKeyHeader(c: Context): string | null {
  const key = c.req.header(apiKeyHeaderName)?.trim() ?? ""

  return key.length > 0 ? key : null
}
