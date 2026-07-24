import { OpenAPIHono } from "@hono/zod-openapi"
import type { AuditService } from "@repo/audit"
import { isCronJobEnabled, organizationDigestCronJob } from "@repo/cron"
import type { ApplicationSessionContextResolver, SessionActorResolver } from "@repo/auth"
import type { WorkspaceQueuePublisher, WorkspacesService } from "@repo/workspaces"
import { requestId } from "hono/request-id"
import type { RequestIdVariables } from "hono/request-id"
import { secureHeaders } from "hono/secure-headers"

import { errorHandler, notFoundHandler } from "./middleware/error-handler.js"
import type { ApiAuthVariables, ApiKeyVerifier } from "./middleware/api-key-auth.js"
import {
  classifyIngressRoute,
  createIngressRateLimitMiddleware,
  createMemoryIngressRateLimitStore,
  createTrustedIngressRequest,
  type IngressRateLimitOptions,
} from "./middleware/ingress-rate-limit.js"
import type { ProductAuthVariables, SessionAuthVariables } from "./middleware/product-auth.js"
import {
  createApiRequestLoggingMiddleware,
  type ApiLoggerVariables,
  type ApiRequestLoggingOptions,
} from "./middleware/request-logging.js"
import { validationErrorHook } from "./middleware/validation.js"
import { createAgentRoutes, type AgentsApiService } from "./modules/agents/index.js"
import { createAiRoutes, type AiApiService } from "./modules/ai/index.js"
import { createChatRoutes, type ChatsApiService } from "./modules/chats/index.js"
import { createConnectorsRoutes, type ConnectorsApiService } from "./modules/connectors/index.js"
import {
  createCronRoutes,
  type CronService,
  type OrganizationDigestWorkflowStarter,
} from "./modules/cron/index.js"
import { createDocumentRoutes, type DocumentsApiService } from "./modules/documents/index.js"
import { createEvidenceRoutes, type EvidenceApiService } from "./modules/evidence/index.js"
import { createExportRoutes, type ExportsApiService } from "./modules/exports/index.js"
import { createIdentityRoutes } from "./modules/identity/index.js"
import {
  createOrganizationApiKeyRoutes,
  type ApiKeyMutationOriginValidator,
  type OrganizationApiKeyManager,
} from "./modules/api-keys/index.js"
import {
  createPaymentRoutes,
  createPaymentWebhookRoutes,
  type PaymentsApiService,
} from "./modules/payments/index.js"
import { createWorkspaceRoutes } from "./modules/workspaces/index.js"
import {
  createDashboardRoutes,
  createDashboardService,
  type DashboardService,
} from "./modules/dashboard/index.js"
// Generator insertion point: API module imports.
import { createSystemRoutes, type ReadinessCheck } from "./modules/system/index.js"

export type { ReadinessCheck } from "./modules/system/index.js"

export type AuthRequestHandler = (request: Request) => Promise<Response> | Response
export type ApiAppVariables = ApiAuthVariables &
  ApiLoggerVariables &
  ProductAuthVariables &
  RequestIdVariables &
  SessionAuthVariables

export type CreateApiAppOptions = {
  agentsService?: AgentsApiService
  aiService?: AiApiService
  audit?: AuditService
  authRequestHandler?: AuthRequestHandler
  checkDatabase?: () => Promise<ReadinessCheck>
  chatsService?: ChatsApiService
  connectorsService?: ConnectorsApiService
  cronSecret?: string
  cronService?: CronService
  documentsService?: DocumentsApiService
  evidenceService?: EvidenceApiService
  exportsService?: ExportsApiService
  ingressRateLimit?: IngressRateLimitOptions
  /** Hosted runtimes must inject an atomic store instead of using local memory. */
  requireSharedIngressRateLimitStore?: boolean
  workflows?: OrganizationDigestWorkflowStarter
  logger?: false | ApiRequestLoggingOptions
  organizationApiKeyManager?: OrganizationApiKeyManager
  validateApiKeyMutationOrigin?: ApiKeyMutationOriginValidator
  paymentsService?: PaymentsApiService
  resolveApplicationSessionContext?: ApplicationSessionContextResolver
  resolveSessionActor?: SessionActorResolver
  workspaceQueuePublisher?: WorkspaceQueuePublisher
  workspacesService?: WorkspacesService
  dashboardService?: DashboardService
  // Generator insertion point: API module options.
  verifyApiKey?: ApiKeyVerifier
}

async function defaultAuthRequestHandler(request: Request): Promise<Response> {
  const { auth } = await import("@repo/auth/server")

  return auth.handler(request)
}

async function defaultVerifyApiKey(
  options: Parameters<ApiKeyVerifier>[0]
): ReturnType<ApiKeyVerifier> {
  const { verifyApiKey } = await import("@repo/auth/server")

  return verifyApiKey(options)
}

async function defaultResolveSessionActor(
  options: Parameters<SessionActorResolver>[0]
): ReturnType<SessionActorResolver> {
  const { resolveSessionActor } = await import("@repo/auth/server")

  return resolveSessionActor(options)
}

async function defaultResolveApplicationSessionContext(
  options: Parameters<ApplicationSessionContextResolver>[0]
): ReturnType<ApplicationSessionContextResolver> {
  const { resolveApplicationSessionContext } = await import("@repo/auth/server")

  return resolveApplicationSessionContext(options)
}

export function createApiApp(options: CreateApiAppOptions = {}) {
  if (options.requireSharedIngressRateLimitStore && !options.ingressRateLimit) {
    throw new Error(
      "Ingress rate limiting requires a shared IngressRateLimitStore in this runtime."
    )
  }
  if (
    options.requireSharedIngressRateLimitStore &&
    (!options.ingressRateLimit?.trustedIdentitySecret ||
      options.ingressRateLimit.trustedIdentitySecret.length < 32)
  ) {
    throw new Error(
      "Ingress rate limiting requires a trusted server identity secret in this runtime."
    )
  }

  const authRequestHandler = options.authRequestHandler ?? defaultAuthRequestHandler
  const verifyApiKey = options.verifyApiKey ?? defaultVerifyApiKey
  const resolveApplicationSessionContext =
    options.resolveApplicationSessionContext ?? defaultResolveApplicationSessionContext
  const resolveSessionActor = options.resolveSessionActor ?? defaultResolveSessionActor
  const app = new OpenAPIHono<{ Variables: ApiAppVariables }>({
    defaultHook: validationErrorHook,
  })

  app.use("*", requestId())
  app.use("*", secureHeaders())
  if (options.logger !== false) {
    app.use("*", createApiRequestLoggingMiddleware(options.logger))
  }
  app.use(
    "*",
    createIngressRateLimitMiddleware(
      options.ingressRateLimit ?? { store: createMemoryIngressRateLimitStore() }
    )
  )
  app.onError(errorHandler)
  app.notFound(notFoundHandler)

  app.route(
    "/",
    createSystemRoutes({
      checkDatabase: options.checkDatabase,
    })
  )
  if (isCronJobEnabled(organizationDigestCronJob)) {
    app.route(
      "/api/cron",
      createCronRoutes({
        cronSecret: options.cronSecret,
        service: options.cronService,
        workflows: options.workflows,
      })
    )
  }

  app.route(
    "/identity",
    createIdentityRoutes({
      authBasePath: "/api/auth",
      resolveApplicationSessionContext,
      resolveSessionActor,
      verifyApiKey,
    })
  )
  app.route(
    "/api-keys",
    createOrganizationApiKeyRoutes({
      manager: options.organizationApiKeyManager,
      resolveSessionActor,
      validateMutationOrigin: options.validateApiKeyMutationOrigin,
    })
  )
  app.route(
    "/workspaces",
    createWorkspaceRoutes({
      audit: options.audit,
      queuePublisher: options.workspaceQueuePublisher,
      resolveSessionActor,
      service: options.workspacesService,
      verifyApiKey,
    })
  )
  app.route(
    "/documents",
    createDocumentRoutes({
      service: options.documentsService,
      verifyApiKey,
    })
  )
  app.route(
    "/evidence",
    createEvidenceRoutes({
      service: options.evidenceService,
      verifyApiKey,
    })
  )
  app.route(
    "/exports",
    createExportRoutes({
      service: options.exportsService,
      verifyApiKey,
    })
  )
  app.route(
    "/agents",
    createAgentRoutes({
      service: options.agentsService,
      verifyApiKey,
    })
  )
  app.route(
    "/ai",
    createAiRoutes({
      service: options.aiService,
      verifyApiKey,
    })
  )
  app.route(
    "/chats",
    createChatRoutes({
      service: options.chatsService,
      verifyApiKey,
    })
  )
  app.route(
    "/connectors",
    createConnectorsRoutes({
      service: options.connectorsService,
      verifyApiKey,
    })
  )
  app.route(
    "/payments",
    createPaymentRoutes({
      resolveSessionActor,
      service: options.paymentsService,
      verifyApiKey,
    })
  )
  app.route(
    "/webhooks",
    createPaymentWebhookRoutes({
      service: options.paymentsService,
    })
  )
  app.route(
    "/dashboard",
    createDashboardRoutes({
      resolveSessionActor,
      service:
        options.dashboardService ??
        createDashboardService({
          audit: options.audit,
          workspaces: options.workspacesService,
        }),
      verifyApiKey,
    })
  )
  // Generator insertion point: API module routes.
  app.on(["GET", "POST"], "/api/auth/*", (c) =>
    authRequestHandler(
      createTrustedIngressRequest(c.req.raw, {
        now: options.ingressRateLimit?.clock?.(),
        secret: options.ingressRateLimit?.trustedIdentitySecret,
      })
    )
  )
  app.openAPIRegistry.registerComponent("securitySchemes", "ApiKeyAuth", {
    in: "header",
    name: "x-api-key",
    type: "apiKey",
  })
  app.openAPIRegistry.registerComponent("securitySchemes", "BrowserSessionAuth", {
    in: "cookie",
    name: "better-auth.session_token",
    type: "apiKey",
  })
  const openApiConfiguration = {
    info: {
      description: "Internal API for harness-built applications.",
      title: "Harness Template API",
      version: "0.0.0",
    },
    openapi: "3.0.0",
    servers: [
      {
        description: "Current API origin.",
        url: "/",
      },
    ],
  } satisfies Parameters<OpenAPIHono["getOpenAPIDocument"]>[0]
  app.get("/openapi.json", (c) =>
    c.json(addIngressRateLimitResponses(app.getOpenAPIDocument(openApiConfiguration)))
  )

  return app
}

type ApiOpenApiDocument = ReturnType<OpenAPIHono["getOpenAPIDocument"]>

const openApiHttpMethods = [
  "delete",
  "get",
  "head",
  "options",
  "patch",
  "post",
  "put",
  "trace",
] as const

function addIngressRateLimitResponses(document: ApiOpenApiDocument): ApiOpenApiDocument {
  for (const [pathname, pathItem] of Object.entries(document.paths)) {
    if (!pathItem || classifyIngressRoute(pathname) === "liveness") {
      continue
    }

    for (const method of openApiHttpMethods) {
      const operation = pathItem[method]

      if (operation) {
        operation.responses["429"] = {
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/ErrorResponse",
              },
            },
          },
          description: "The ingress rate limit was exceeded.",
          headers: {
            "RateLimit-Limit": {
              description: "Maximum requests allowed in the current window.",
              schema: { minimum: 0, type: "integer" },
            },
            "RateLimit-Remaining": {
              description: "Requests remaining in the current window.",
              schema: { minimum: 0, type: "integer" },
            },
            "RateLimit-Reset": {
              description: "Seconds until the current window resets.",
              schema: { minimum: 0, type: "integer" },
            },
            "Retry-After": {
              description: "Seconds to wait before retrying the request.",
              schema: { minimum: 1, type: "integer" },
            },
          },
        }
        operation.responses["503"] = {
          content: {
            "application/json": {
              schema: {
                $ref: "#/components/schemas/ErrorResponse",
              },
            },
          },
          description: "The shared ingress rate-limit store is temporarily unavailable.",
        }
      }
    }
  }

  return document
}

export const app = createApiApp()

export type ApiApp = ReturnType<typeof createApiApp>
export type AppType = typeof app
