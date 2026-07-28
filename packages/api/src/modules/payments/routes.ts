import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import type { SessionActorResolver } from "@repo/auth"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import {
  getProductActor,
  requireProductActor,
  type ProductAuthVariables,
} from "../../middleware/product-auth.js"
import { jsonContentType, jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { runPaymentsRouteEffect } from "./route-errors.js"
import {
  billingCheckoutSessionResponseSchema,
  billingStatusQuerySchema,
  billingStatusResponseSchema,
  createBillingCheckoutSessionRequestSchema,
  stripeWebhookHeadersSchema,
  stripeWebhookPayloadOpenApiSchema,
  stripeWebhookSyncResponseSchema,
} from "./schemas.js"
import { createPaymentsApiService, type PaymentsApiService } from "./service.js"

type CreatePaymentRoutesOptions = {
  readonly resolveSessionActor: SessionActorResolver
  readonly service?: PaymentsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const productActorSecurity: Array<Record<string, string[]>> = [
  { ApiKeyAuth: [] },
  { BrowserSessionAuth: [] },
]
const readPaymentsPermissions = {
  organization: ["read"],
}
const writePaymentsPermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const missingProductActorResponse = jsonResponse(
  "A valid API key or browser session is required.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const paymentsForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
const billingStatusForbiddenResponse = jsonResponse(
  "The actor cannot access billing status for the requested organization.",
  errorResponseSchema
)
const paymentsNotFoundResponse = jsonResponse(
  "The requested billing resource does not exist for the current organization.",
  errorResponseSchema
)
const paymentsConflictResponse = jsonResponse(
  "The payments operation conflicts with the current billing resource state.",
  errorResponseSchema
)
const paymentsUnexpectedFailureResponse = jsonResponse(
  "The payments operation failed unexpectedly.",
  errorResponseSchema
)

const createCheckoutSessionRoute = createRoute({
  method: "post",
  operationId: "createBillingCheckoutSession",
  path: "/checkout-sessions",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createBillingCheckoutSessionRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse(
      "The created Stripe-hosted billing checkout-session.",
      billingCheckoutSessionResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: paymentsForbiddenResponse,
    404: paymentsNotFoundResponse,
    409: paymentsConflictResponse,
    500: paymentsUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create a Stripe-hosted subscription checkout session.",
  tags: ["Payments"],
})

const getBillingStatusRoute = createRoute({
  method: "get",
  operationId: "getBillingStatus",
  path: "/status",
  request: {
    query: billingStatusQuerySchema,
  },
  responses: {
    200: jsonResponse("The current billing status.", billingStatusResponseSchema),
    400: invalidBodyResponse,
    401: missingProductActorResponse,
    403: billingStatusForbiddenResponse,
    500: paymentsUnexpectedFailureResponse,
  },
  security: productActorSecurity,
  summary: "Get organization billing status.",
  tags: ["Payments"],
})

const syncStripeWebhookRuntimeRoute = createRoute({
  hide: true,
  method: "post",
  operationId: "syncStripeWebhook",
  path: "/stripe",
  request: {
    headers: stripeWebhookHeadersSchema,
  },
  responses: {
    200: jsonResponse("The Stripe webhook sync result.", stripeWebhookSyncResponseSchema),
    400: invalidBodyResponse,
    500: paymentsUnexpectedFailureResponse,
  },
  summary: "Sync a verified Stripe webhook event.",
  tags: ["Payments"],
})

const syncStripeWebhookOpenApiRoute = createRoute({
  method: "post",
  operationId: "syncStripeWebhook",
  path: "/stripe",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: stripeWebhookPayloadOpenApiSchema,
        },
      },
      required: true,
    },
    headers: stripeWebhookHeadersSchema,
  },
  responses: {
    200: jsonResponse("The Stripe webhook sync result.", stripeWebhookSyncResponseSchema),
    400: invalidBodyResponse,
    500: paymentsUnexpectedFailureResponse,
  },
  summary: "Sync a verified Stripe webhook event.",
  tags: ["Payments"],
})

export function createPaymentRoutes(options: CreatePaymentRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables & ProductAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createPaymentsApiService()

  app.openapi(
    {
      ...createCheckoutSessionRoute,
      middleware: requireApiKey({
        permissions: writePaymentsPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runPaymentsRouteEffect(
          service.createCheckoutSessionEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...getBillingStatusRoute,
      middleware: requireProductActor({
        organizationId: (c) => c.req.query("organizationId"),
        permissions: readPaymentsPermissions,
        resolveSessionActor: options.resolveSessionActor,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runPaymentsRouteEffect(
          service.getBillingStatusEffect(getProductActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )

  return app
}

export function createPaymentWebhookRoutes(
  options: Pick<CreatePaymentRoutesOptions, "service"> = {}
) {
  const app = new OpenAPIHono()
  const service = options.service ?? createPaymentsApiService()

  // Register the documented JSON body separately from the hidden runtime route.
  // The runtime route must not install Hono's JSON validator before Stripe
  // verifies the signature against the exact raw request bytes.
  app.openAPIRegistry.registerPath(syncStripeWebhookOpenApiRoute)
  app.openapi(syncStripeWebhookRuntimeRoute, async (c) => {
    return c.json(
      await runPaymentsRouteEffect(
        service.syncStripeWebhookEffect({
          payload: await c.req.text(),
          signature: c.req.header("stripe-signature") ?? "",
        })
      ),
      200
    )
  })

  return app
}
