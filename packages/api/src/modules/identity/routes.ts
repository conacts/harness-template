import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import type { ApplicationSessionContextResolver, SessionActorResolver } from "@repo/auth"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import {
  getSessionActor,
  mapSessionActorError,
  requireSessionActor,
  type SessionAuthVariables,
} from "../../middleware/product-auth.js"
import { jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import {
  applicationSessionContextResponseSchema,
  apiActorContextResponseSchema,
  identityOverviewResponseSchema,
  sessionActorContextQuerySchema,
  sessionActorContextResponseSchema,
} from "./schemas.js"
import { createIdentityService, type IdentityService } from "./service.js"

type CreateIdentityRoutesOptions = {
  authBasePath: string
  resolveApplicationSessionContext: ApplicationSessionContextResolver
  resolveSessionActor: SessionActorResolver
  service?: IdentityService
  verifyApiKey: ApiKeyVerifier
}

const identityOverviewRoute = createRoute({
  method: "get",
  operationId: "getIdentity",
  path: "/",
  summary: "Describe the identity domain module.",
  tags: ["Identity"],
  responses: {
    200: jsonResponse("Identity module metadata.", identityOverviewResponseSchema),
  },
})

const apiKeyContextRoute = createRoute({
  method: "get",
  operationId: "getApiKeyContext",
  path: "/api-key/context",
  summary: "Return the normalized actor context for the current API key.",
  tags: ["Identity"],
  security: [
    {
      ApiKeyAuth: [],
    },
  ],
  responses: {
    200: jsonResponse("The verified API key actor context.", apiActorContextResponseSchema),
    401: jsonResponse("The request is missing a valid API key.", errorResponseSchema),
  },
})

const sessionContextRoute = createRoute({
  method: "get",
  operationId: "getSessionActorContext",
  path: "/session/context",
  request: {
    query: sessionActorContextQuerySchema,
  },
  summary: "Return the normalized product actor for the current browser session.",
  tags: ["Identity"],
  security: [
    {
      BrowserSessionAuth: [],
    },
  ],
  responses: {
    200: jsonResponse(
      "The validated browser session actor context.",
      sessionActorContextResponseSchema
    ),
    401: jsonResponse("The request has no valid browser session.", errorResponseSchema),
    403: jsonResponse(
      "The session has no active membership in the requested organization.",
      errorResponseSchema
    ),
    500: jsonResponse("The browser session could not be resolved.", errorResponseSchema),
  },
})

const applicationSessionContextRoute = createRoute({
  method: "get",
  operationId: "getApplicationSessionContext",
  path: "/session/application-context",
  summary: "Return signed-in application identity and authorized organization choices.",
  tags: ["Identity"],
  security: [
    {
      BrowserSessionAuth: [],
    },
  ],
  responses: {
    200: jsonResponse(
      "The signed-in application identity and organization context.",
      applicationSessionContextResponseSchema
    ),
    401: jsonResponse("The request has no valid browser session.", errorResponseSchema),
    403: jsonResponse(
      "The session is not authorized for its active organization.",
      errorResponseSchema
    ),
    500: jsonResponse(
      "The application session context could not be resolved.",
      errorResponseSchema
    ),
  },
})

export function createIdentityRoutes(options: CreateIdentityRoutesOptions) {
  const service =
    options.service ??
    createIdentityService({
      authBasePath: options.authBasePath,
    })
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables & SessionAuthVariables }>({
    defaultHook: validationErrorHook,
  })

  app.openapi(identityOverviewRoute, (c) => c.json(service.getOverview(), 200))

  app.openapi(
    {
      ...apiKeyContextRoute,
      middleware: requireApiKey({
        verifyApiKey: options.verifyApiKey,
      }),
    },
    (c) => c.json(getApiActor(c), 200)
  )

  app.openapi(
    {
      ...sessionContextRoute,
      middleware: requireSessionActor({
        organizationId: (c) => c.req.query("organizationId"),
        resolveSessionActor: options.resolveSessionActor,
      }),
    },
    (c) => c.json(getSessionActor(c), 200)
  )

  app.openapi(applicationSessionContextRoute, async (c) => {
    try {
      const context = await options.resolveApplicationSessionContext({
        cookie: c.req.header("cookie") ?? null,
      })

      return c.json(context, 200)
    } catch (error) {
      throw mapSessionActorError(error)
    }
  })

  return app
}
