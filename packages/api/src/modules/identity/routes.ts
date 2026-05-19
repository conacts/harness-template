import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { errorResponseSchema } from "../../schemas.js"

import {
  apiActorContextResponseSchema,
  identityOverviewResponseSchema,
} from "./schemas.js"

type CreateIdentityRoutesOptions = {
  authBasePath: string
  verifyApiKey: ApiKeyVerifier
}

const json = "application/json"

const identityOverviewRoute = createRoute({
  method: "get",
  operationId: "getIdentity",
  path: "/",
  summary: "Describe the identity domain module.",
  tags: ["Identity"],
  responses: {
    200: {
      content: {
        [json]: {
          schema: identityOverviewResponseSchema,
        },
      },
      description: "Identity module metadata.",
    },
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
    200: {
      content: {
        [json]: {
          schema: apiActorContextResponseSchema,
        },
      },
      description: "The verified API key actor context.",
    },
    401: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request is missing a valid API key.",
    },
    403: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The API key is valid but lacks required permissions.",
    },
  },
})

export function createIdentityRoutes(options: CreateIdentityRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })

  app.openapi(identityOverviewRoute, (c) =>
    c.json(
      {
        authBasePath: options.authBasePath,
        module: "identity",
        provider: "better-auth",
        resources: [
          "user",
          "account",
          "session",
          "verification",
          "organization",
          "member",
          "invitation",
          "apikey",
        ],
      },
      200
    )
  )

  app.openapi(
    {
      ...apiKeyContextRoute,
      middleware: requireApiKey({
        permissions: {
          organization: ["read"],
        },
        verifyApiKey: options.verifyApiKey,
      }),
    },
    (c) => c.json(getApiActor(c), 200)
  )

  return app
}
