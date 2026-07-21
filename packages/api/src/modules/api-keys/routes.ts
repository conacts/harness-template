import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import type {
  CreatedManagedApiKey,
  ManagedApiKey,
  ManagedApiKeyList,
  OrganizationApiKeyRequestContext,
} from "@repo/auth/server"
import type { SessionActorResolver, UserActorContext } from "@repo/auth"

import {
  getSessionActor,
  requireSessionActor,
  type SessionAuthVariables,
} from "../../middleware/product-auth.js"
import { ApiError } from "../../errors.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { mapOrganizationApiKeyRouteError } from "./route-errors.js"
import {
  createdOrganizationApiKeyResponseSchema,
  createOrganizationApiKeyRequestSchema,
  organizationApiKeyListResponseSchema,
  organizationApiKeyParamsSchema,
  organizationApiKeyResponseSchema,
  updateOrganizationApiKeyRequestSchema,
  type CreateOrganizationApiKeyRequest,
  type CreatedOrganizationApiKeyResponse,
  type OrganizationApiKeyListResponse,
  type OrganizationApiKeyResponse,
  type UpdateOrganizationApiKeyRequest,
} from "./schemas.js"

export type OrganizationApiKeyManager = {
  readonly create: (
    actor: UserActorContext,
    input: CreateOrganizationApiKeyRequest
  ) => Promise<CreatedManagedApiKey>
  readonly list: (
    actor: UserActorContext,
    context: OrganizationApiKeyRequestContext
  ) => Promise<ManagedApiKeyList>
  readonly revoke: (
    actor: UserActorContext,
    input: { readonly keyId: string },
    context: OrganizationApiKeyRequestContext
  ) => Promise<ManagedApiKey>
  readonly update: (
    actor: UserActorContext,
    input: UpdateOrganizationApiKeyRequest & { readonly keyId: string },
    context: OrganizationApiKeyRequestContext
  ) => Promise<ManagedApiKey>
}

type CreateOrganizationApiKeyRoutesOptions = {
  readonly manager?: OrganizationApiKeyManager
  readonly resolveSessionActor: SessionActorResolver
  readonly validateMutationOrigin?: ApiKeyMutationOriginValidator
}

export type ApiKeyMutationOriginValidator = (request: Request) => boolean | Promise<boolean>

const browserSecurity = [{ BrowserSessionAuth: [] }]

const listRoute = createRoute({
  method: "get",
  operationId: "listOrganizationApiKeys",
  path: "/",
  responses: {
    200: jsonResponse(
      "Redacted API keys for the active organization.",
      organizationApiKeyListResponseSchema
    ),
    401: jsonResponse("A valid browser session is required.", errorResponseSchema),
    403: jsonResponse("The membership cannot read API keys.", errorResponseSchema),
    500: jsonResponse("API key settings are unavailable.", errorResponseSchema),
  },
  security: browserSecurity,
  summary: "List active-organization API keys.",
  tags: ["API Keys"],
})

const createRouteDefinition = createRoute({
  method: "post",
  operationId: "createOrganizationApiKey",
  path: "/",
  request: {
    body: { content: { "application/json": { schema: createOrganizationApiKeyRequestSchema } } },
  },
  responses: {
    201: jsonResponse(
      "Created API key with its one-time raw secret.",
      createdOrganizationApiKeyResponseSchema
    ),
    400: jsonResponse("The API key request is invalid.", errorResponseSchema),
    401: jsonResponse("A valid browser session is required.", errorResponseSchema),
    403: jsonResponse("The membership cannot create API keys.", errorResponseSchema),
    500: jsonResponse("API key creation failed.", errorResponseSchema),
    503: jsonResponse("The key may exist but required audit history failed.", errorResponseSchema),
  },
  security: browserSecurity,
  summary: "Create an active-organization API key.",
  tags: ["API Keys"],
})

const revokeRoute = createRoute({
  method: "post",
  operationId: "revokeOrganizationApiKey",
  path: "/{keyId}/revoke",
  request: { params: organizationApiKeyParamsSchema },
  responses: {
    200: jsonResponse("Revoked API key metadata.", organizationApiKeyResponseSchema),
    401: jsonResponse("A valid browser session is required.", errorResponseSchema),
    403: jsonResponse("The membership cannot revoke API keys.", errorResponseSchema),
    404: jsonResponse(
      "The API key does not belong to the active organization.",
      errorResponseSchema
    ),
    500: jsonResponse("API key revocation failed.", errorResponseSchema),
    503: jsonResponse(
      "The key may be revoked but required audit history failed.",
      errorResponseSchema
    ),
  },
  security: browserSecurity,
  summary: "Revoke an active-organization API key.",
  tags: ["API Keys"],
})

const updateRoute = createRoute({
  method: "patch",
  operationId: "updateOrganizationApiKey",
  path: "/{keyId}",
  request: {
    body: { content: { "application/json": { schema: updateOrganizationApiKeyRequestSchema } } },
    params: organizationApiKeyParamsSchema,
  },
  responses: {
    200: jsonResponse("Updated API key metadata.", organizationApiKeyResponseSchema),
    400: jsonResponse("The API key update is invalid.", errorResponseSchema),
    401: jsonResponse("A valid browser session is required.", errorResponseSchema),
    403: jsonResponse("The membership cannot update API keys.", errorResponseSchema),
    404: jsonResponse(
      "The API key does not belong to the active organization.",
      errorResponseSchema
    ),
    500: jsonResponse("API key update failed.", errorResponseSchema),
    503: jsonResponse(
      "The key may be updated but required audit history failed.",
      errorResponseSchema
    ),
  },
  security: browserSecurity,
  summary: "Update an active-organization API key.",
  tags: ["API Keys"],
})

export function createOrganizationApiKeyRoutes(options: CreateOrganizationApiKeyRoutesOptions) {
  const manager = options.manager ?? createDefaultOrganizationApiKeyManager()
  const validateMutationOrigin = options.validateMutationOrigin ?? defaultValidateMutationOrigin
  const app = new OpenAPIHono<{ Variables: SessionAuthVariables }>({
    defaultHook: validationErrorHook,
  })

  app.use("*", async (c, next) => {
    if (c.req.method !== "GET" && !(await validateMutationOrigin(c.req.raw))) {
      throw new ApiError(403, "SESSION_ORIGIN_DENIED", "A trusted application origin is required.")
    }

    await next()
  })

  app.openapi(
    {
      ...listRoute,
      middleware: requireSessionActor({
        permissions: { apiKey: ["read"] },
        resolveSessionActor: options.resolveSessionActor,
      }),
    },
    async (c) => {
      try {
        const listed = await manager.list(getSessionActor(c), {
          headers: c.req.raw.headers,
        })
        return c.json(toListResponse(listed), 200)
      } catch (error) {
        throw mapOrganizationApiKeyRouteError(error)
      }
    }
  )

  app.openapi(
    {
      ...createRouteDefinition,
      middleware: requireSessionActor({
        permissions: { apiKey: ["create"] },
        resolveSessionActor: options.resolveSessionActor,
      }),
    },
    async (c) => {
      try {
        const created = await manager.create(getSessionActor(c), c.req.valid("json"))
        return c.json(toCreatedResponse(created), 201)
      } catch (error) {
        throw mapOrganizationApiKeyRouteError(error)
      }
    }
  )

  app.openapi(
    {
      ...updateRoute,
      middleware: requireSessionActor({
        permissions: { apiKey: ["update"] },
        resolveSessionActor: options.resolveSessionActor,
      }),
    },
    async (c) => {
      try {
        const updated = await manager.update(
          getSessionActor(c),
          { ...c.req.valid("json"), ...c.req.valid("param") },
          { headers: c.req.raw.headers }
        )
        return c.json(toResponse(updated), 200)
      } catch (error) {
        throw mapOrganizationApiKeyRouteError(error)
      }
    }
  )

  app.openapi(
    {
      ...revokeRoute,
      middleware: requireSessionActor({
        permissions: { apiKey: ["delete"] },
        resolveSessionActor: options.resolveSessionActor,
      }),
    },
    async (c) => {
      try {
        const revoked = await manager.revoke(getSessionActor(c), c.req.valid("param"), {
          headers: c.req.raw.headers,
        })
        return c.json(toResponse(revoked), 200)
      } catch (error) {
        throw mapOrganizationApiKeyRouteError(error)
      }
    }
  )

  return app
}

async function defaultValidateMutationOrigin(request: Request): Promise<boolean> {
  const server = await import("@repo/auth/server")

  return server.isTrustedAppRequestOrigin(request)
}

function createDefaultOrganizationApiKeyManager(): OrganizationApiKeyManager {
  return {
    create: async (actor, input) => {
      const server = await import("@repo/auth/server")
      return server.createOrganizationApiKey(actor, input)
    },
    list: async (actor, context) => {
      const server = await import("@repo/auth/server")
      return server.listOrganizationApiKeys(actor, context)
    },
    revoke: async (actor, input, context) => {
      const server = await import("@repo/auth/server")
      return server.revokeOrganizationApiKey(actor, input, context)
    },
    update: async (actor, input, context) => {
      const server = await import("@repo/auth/server")
      return server.updateOrganizationApiKey(actor, input, context)
    },
  }
}

function toListResponse(input: ManagedApiKeyList): OrganizationApiKeyListResponse {
  return { apiKeys: input.apiKeys.map(toResponse), total: input.total }
}

function toCreatedResponse(input: CreatedManagedApiKey): CreatedOrganizationApiKeyResponse {
  return { ...toResponse(input), key: input.key }
}

function toResponse(input: ManagedApiKey): OrganizationApiKeyResponse {
  if (input.configId !== "org_live" && input.configId !== "org_test") {
    throw new Error("Organization API key response contained an unsupported configuration.")
  }

  return {
    configId: input.configId,
    createdAt: input.createdAt,
    enabled: input.enabled,
    expiresAt: input.expiresAt,
    id: input.id,
    lastRequest: input.lastRequest,
    name: input.name,
    permissions: input.permissions,
    prefix: input.prefix,
    updatedAt: input.updatedAt,
  }
}
