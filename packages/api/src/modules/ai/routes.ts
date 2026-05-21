import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { jsonContentType, jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { runAiRouteEffect } from "./route-errors.js"
import { generateAiTextRequestSchema, generateAiTextResponseSchema } from "./schemas.js"
import { createAiApiService, type AiApiService } from "./service.js"

type CreateAiRoutesOptions = {
  readonly service?: AiApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const writeAiPermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const aiForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
const aiProviderFailureResponse = jsonResponse(
  "The AI provider operation failed.",
  errorResponseSchema
)
const aiGenerationNotFoundResponse = jsonResponse(
  "The requested AI generation resource does not exist.",
  errorResponseSchema
)
const aiUnexpectedFailureResponse = jsonResponse(
  "The AI operation failed unexpectedly.",
  errorResponseSchema
)

const generateTextRoute = createRoute({
  method: "post",
  operationId: "generateAiText",
  path: "/generations/text",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: generateAiTextRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    200: jsonResponse("The completed AI text generation.", generateAiTextResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: aiForbiddenResponse,
    404: aiGenerationNotFoundResponse,
    500: aiUnexpectedFailureResponse,
    502: aiProviderFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Generate text through the internal AI service boundary.",
  tags: ["AI"],
})

export function createAiRoutes(options: CreateAiRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createAiApiService()

  app.openapi(
    {
      ...generateTextRoute,
      middleware: requireApiKey({
        permissions: writeAiPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runAiRouteEffect(service.generateTextEffect(getApiActor(c), c.req.valid("json"))),
        200
      )
    }
  )

  return app
}
