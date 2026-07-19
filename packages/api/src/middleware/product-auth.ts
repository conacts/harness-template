import {
  hasProductPermission,
  isSessionActorError,
  type ProductActorContext,
  type ProductPermissionSet,
  type SessionActorResolver,
  type UserActorContext,
} from "@repo/auth"
import type { Context, MiddlewareHandler } from "hono"

import { ApiError } from "../errors.js"
import { apiKeyHeaderName, resolveApiKeyActor, type ApiKeyVerifier } from "./api-key-auth.js"

export type ProductAuthVariables = {
  productActor: ProductActorContext
}

export type SessionAuthVariables = {
  sessionActor: UserActorContext
}

export type SessionActorOrganizationIdResolver = (context: Context) => string | undefined

export type RequireSessionActorOptions = {
  organizationId?: SessionActorOrganizationIdResolver
  permissions?: ProductPermissionSet
  resolveSessionActor: SessionActorResolver
}

export type RequireProductActorOptions = RequireSessionActorOptions & {
  configId?: string
  verifyApiKey: ApiKeyVerifier
}

export function requireSessionActor(
  options: RequireSessionActorOptions
): MiddlewareHandler<{ Variables: SessionAuthVariables }> {
  return async (c, next) => {
    const actor = await resolveBrowserSessionActor(c, options)

    c.set("sessionActor", actor)
    await next()
  }
}

export function requireProductActor(
  options: RequireProductActorOptions
): MiddlewareHandler<{ Variables: ProductAuthVariables }> {
  return async (c, next) => {
    const rawApiKey = c.req.header(apiKeyHeaderName)
    let actor: ProductActorContext

    if (rawApiKey !== undefined) {
      actor = await resolveApiKeyActor({
        configId: options.configId,
        key: rawApiKey,
        permissions: options.permissions,
        verifyApiKey: options.verifyApiKey,
      })
    } else {
      actor = await resolveBrowserSessionActor(c, options)
    }

    c.set("productActor", actor)
    await next()
  }
}

export function getProductActor(c: Context): ProductActorContext {
  const actor = Reflect.get(c.var, "productActor") as ProductActorContext | undefined

  if (!actor) {
    throw new Error(
      "Product actor context is missing. Did this route run requireProductActor middleware?"
    )
  }

  return actor
}

export function getSessionActor(c: Context): UserActorContext {
  const actor = Reflect.get(c.var, "sessionActor") as UserActorContext | undefined

  if (!actor) {
    throw new Error(
      "Session actor context is missing. Did this route run requireSessionActor middleware?"
    )
  }

  return actor
}

async function resolveBrowserSessionActor(
  c: Context,
  options: RequireSessionActorOptions
): Promise<UserActorContext> {
  try {
    const actor = await options.resolveSessionActor({
      cookie: c.req.header("cookie") ?? null,
      organizationId: options.organizationId?.(c),
      permissions: options.permissions,
    })

    if (options.permissions && !hasProductPermission(actor, options.permissions)) {
      throw new ApiError(
        403,
        "SESSION_PERMISSION_DENIED",
        "Browser session is missing required permissions."
      )
    }

    return actor
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }

    throw mapSessionActorError(error)
  }
}

export function mapSessionActorError(error: unknown): unknown {
  if (!isSessionActorError(error)) {
    return error
  }

  switch (error.code) {
    case "AUTH_SESSION_UNAUTHENTICATED":
      return new ApiError(401, "SESSION_UNAUTHENTICATED", "Valid browser session required.")
    case "AUTH_SESSION_ORGANIZATION_REQUIRED":
      return new ApiError(
        403,
        "SESSION_ORGANIZATION_REQUIRED",
        "Browser session has no active organization."
      )
    case "AUTH_SESSION_ORGANIZATION_MISMATCH":
      return new ApiError(
        403,
        "SESSION_ORGANIZATION_MISMATCH",
        "Requested organization does not match the browser session."
      )
    case "AUTH_SESSION_MEMBERSHIP_INACTIVE":
      return new ApiError(
        403,
        "SESSION_MEMBERSHIP_INACTIVE",
        "Browser session user is not an active organization member."
      )
    case "AUTH_SESSION_PERMISSION_DENIED":
      return new ApiError(
        403,
        "SESSION_PERMISSION_DENIED",
        "Browser session is missing required permissions."
      )
    case "AUTH_SESSION_RESOLUTION_FAILED":
      return new ApiError(
        500,
        "SESSION_RESOLUTION_FAILED",
        "Browser session could not be resolved."
      )
  }
}
