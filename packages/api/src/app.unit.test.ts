import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { trustedClientIpHeader } from "@repo/auth/trusted-ingress"
import { createLoggerEnv, type DrainContext } from "@repo/logger"
import {
  WorkspaceNotFoundError,
  type WorkspaceRecord,
  type WorkspacesService,
} from "@repo/workspaces"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { createApiApp, type CreateApiAppOptions } from "./app.js"
import { apiKeyHeaderName } from "./middleware/api-key-auth.js"
import type { AiApiService, GenerateAiTextResponse } from "./modules/ai/index.js"
import { type DocumentResponse, type DocumentsApiService } from "./modules/documents/index.js"
import type {
  BillingCheckoutSessionResponse,
  PaymentsApiService,
} from "./modules/payments/index.js"
import type { ExportArtifactResponse, ExportsApiService } from "./modules/exports/index.js"
import type { WorkspaceResponse } from "./modules/workspaces/index.js"

const workspaceActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    export_artifact: ["create"],
    organization: ["read", "write"],
    workspace: ["create", "delete", "read", "update"],
  },
} satisfies ApiActorContext
const dashboardActor = {
  ...workspaceActor,
  permissions: {
    ...workspaceActor.permissions,
    workspace: ["read"],
  },
} satisfies ApiActorContext
const workspaceDomainActor = {
  actorId: workspaceActor.apiKeyId,
  actorType: workspaceActor.actorType,
  authorization: {
    actor: {
      apiKeyId: workspaceActor.apiKeyId,
      configId: workspaceActor.configId,
      environment: workspaceActor.environment,
      organizationId: workspaceActor.organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create"], resource: "export_artifact" },
      { permissions: ["read", "write"], resource: "organization" },
      { permissions: ["create", "delete", "read", "update"], resource: "workspace" },
    ],
  },
  configId: workspaceActor.configId,
  environment: workspaceActor.environment,
  organizationId: workspaceActor.organizationId,
}

const workspaceResponse = {
  createdAt: "2026-05-19T00:00:00.000Z",
  description: null,
  id: "workspace_123",
  name: "Control Plane",
  organizationId: "org_123",
  slug: "control-plane",
  updatedAt: "2026-05-19T00:00:00.000Z",
} satisfies WorkspaceResponse
const workspaceRecord = {
  createdAt: new Date(workspaceResponse.createdAt),
  description: workspaceResponse.description,
  id: workspaceResponse.id,
  name: workspaceResponse.name,
  organizationId: workspaceResponse.organizationId,
  slug: workspaceResponse.slug,
  updatedAt: new Date(workspaceResponse.updatedAt),
} satisfies WorkspaceRecord

const documentResponse = {
  createdAt: "2026-05-21T00:00:00.000Z",
  createdByUserId: null,
  description: null,
  id: "doc_123",
  organizationId: "org_123",
  sourceType: "pasted_text",
  status: "active",
  title: "Security Policy",
  updatedAt: "2026-05-21T00:00:00.000Z",
} satisfies DocumentResponse
const aiTextResponse = {
  generation: {
    completedAt: "2026-05-21T00:00:01.000Z",
    createdAt: "2026-05-21T00:00:00.000Z",
    id: "aigen_123",
    inputHash: "input_hash",
    inputTokens: 3,
    latencyMs: 1000,
    mode: "fake",
    model: "fake-model",
    modelProfile: "default",
    operationKind: "generate_text",
    organizationId: "org_123",
    outputHash: "output_hash",
    outputTokens: 4,
    provider: "fake",
    startedAt: "2026-05-21T00:00:00.000Z",
    status: "completed",
    totalTokens: 7,
    workspaceId: "workspace_123",
  },
  text: "Generated response text.",
} satisfies GenerateAiTextResponse
const billingCheckoutSessionResponse = {
  billingCustomerId: "billing_customer_123",
  cancelUrl: "https://app.example.com/billing/cancel",
  completedAt: null,
  createdAt: "2026-05-22T00:00:00.000Z",
  expiresAt: null,
  checkoutUrl: "https://checkout.stripe.com/cs_test_123",
  id: "billing_checkout_123",
  idempotencyKey: "harness:billing.checkout_session.create:org_123:billing_checkout_123",
  mode: "subscription",
  organizationId: "org_123",
  provider: "stripe",
  providerCheckoutSessionId: null,
  status: "pending",
  successUrl: "https://app.example.com/billing/success",
  updatedAt: "2026-05-22T00:00:00.000Z",
} satisfies BillingCheckoutSessionResponse
const exportArtifactResponse = {
  byteSize: 40,
  checksumSha256: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
  completedAt: "2026-05-23T00:00:00.000Z",
  createdAt: "2026-05-23T00:00:00.000Z",
  createdByUserId: null,
  errorCode: null,
  errorMessage: null,
  failedAt: null,
  fileName: "evidence-packet.md",
  format: "markdown",
  id: "export_123",
  metadataJson: null,
  mimeType: "text/markdown",
  organizationId: "org_123",
  sourceResource: {
    id: "eclaim_123",
    type: "evidence_claim",
  },
  status: "completed",
  storageObjectId: "obj_123",
  title: "Evidence Packet",
  updatedAt: "2026-05-23T00:00:00.000Z",
  workspaceId: "workspace_123",
} satisfies ExportArtifactResponse

describe("api app", () => {
  it("can be constructed with injected dependencies", () => {
    expect(() =>
      createApiTestApp({
        checkDatabase: async () => ({ ok: true }),
      })
    ).not.toThrow()
  })

  it("lets direct HTTP runtimes disable HSTS without trusting forwarded protocol", async () => {
    const app = createApiTestApp({
      strictTransportSecurity: false,
    })
    const response = await app.request("/health", {
      headers: { "x-forwarded-proto": "https" },
    })

    expect(response.status).toBe(200)
    expect(response.headers.has("strict-transport-security")).toBe(false)
  })

  it("emits structured request logs at the Hono app boundary", async () => {
    const drainEvents: DrainContext[] = []
    const app = createApiTestApp({
      logger: {
        drain: (context) => {
          drainEvents.push(context)
        },
        env: createSilentTestLoggerEnv(),
        serviceName: "api-test",
      },
    })
    const response = await app.request("/health", {
      headers: {
        "x-request-id": "req_log",
      },
    })

    expect(response.status).toBe(200)
    expect(drainEvents).toHaveLength(1)
    expect(drainEvents[0]?.event).toMatchObject({
      api: {
        path: "/health",
        requestId: "req_log",
      },
      environment: "test",
      path: "/health",
      requestId: "req_log",
      service: "api-test",
      status: 200,
    })
  })

  it("captures unexpected API errors in the request log without leaking the thrown message", async () => {
    const drainEvents: DrainContext[] = []
    const app = createApiTestApp({
      logger: {
        drain: (context) => {
          drainEvents.push(context)
        },
        env: createSilentTestLoggerEnv(),
        serviceName: "api-test",
      },
    })

    app.get("/boom", () => {
      throw new Error("Database password should not leak.")
    })

    const response = await app.request("/boom", {
      headers: {
        "x-request-id": "req_error",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Internal server error",
    })
    expect(response.status).toBe(500)
    expect(response.headers.get("x-request-id")).toBe("req_error")
    expect(drainEvents).toHaveLength(1)
    expect(drainEvents[0]?.event).toMatchObject({
      api: {
        path: "/boom",
        requestId: "req_error",
      },
      apiErrorCode: "INTERNAL_SERVER_ERROR",
      environment: "test",
      path: "/boom",
      requestId: "req_error",
      service: "api-test",
      status: 500,
    })
    expect(JSON.stringify(drainEvents[0]?.event)).not.toContain("Database password")
  })

  it("logs rate-limit denials and sanitized store failures at the Hono app boundary", async () => {
    const denialEvents: DrainContext[] = []
    const deniedApp = createApiTestApp({
      ingressRateLimit: {
        store: {
          consume: async () => ({
            allowed: false,
            remaining: 0,
            resetAt: 2_000,
          }),
        },
      },
      logger: {
        drain: (context) => {
          denialEvents.push(context)
        },
        env: createSilentTestLoggerEnv(),
        serviceName: "api-test",
      },
    })
    const deniedResponse = await deniedApp.request("/ready", {
      headers: {
        "x-request-id": "req_limited",
        [trustedClientIpHeader]: "198.51.100.10",
      },
    })

    expect(deniedResponse.status).toBe(429)
    expect(denialEvents).toHaveLength(1)
    expect(denialEvents[0]?.event).toMatchObject({
      api: {
        path: "/ready",
        requestId: "req_limited",
      },
      status: 429,
    })

    const failureEvents: DrainContext[] = []
    const failedApp = createApiTestApp({
      ingressRateLimit: {
        store: {
          consume: async () => {
            throw new Error("PostgreSQL password should not leak")
          },
        },
      },
      logger: {
        drain: (context) => {
          failureEvents.push(context)
        },
        env: createSilentTestLoggerEnv(),
        serviceName: "api-test",
      },
    })
    const failedResponse = await failedApp.request("/ready", {
      headers: {
        "x-request-id": "req_limiter_failed",
        [trustedClientIpHeader]: "198.51.100.10",
      },
    })

    await expect(failedResponse.json()).resolves.toEqual({
      code: "INGRESS_RATE_LIMIT_UNAVAILABLE",
      error: "Request rate limiting is temporarily unavailable.",
    })
    expect(failedResponse.status).toBe(503)
    expect(failureEvents).toHaveLength(1)
    expect(failureEvents[0]?.event).toMatchObject({
      api: {
        path: "/ready",
        requestId: "req_limiter_failed",
      },
      status: 503,
    })
    expect(JSON.stringify(failureEvents[0]?.event)).not.toContain("PostgreSQL password")
  })

  it("mounts the Better Auth handler under the auth base path", async () => {
    const app = createApiTestApp({
      authRequestHandler: (request) =>
        Response.json({
          method: request.method,
          pathname: new URL(request.url).pathname,
        }),
    })
    const response = await app.request("/api/auth/ok")

    await expect(response.json()).resolves.toEqual({
      method: "GET",
      pathname: "/api/auth/ok",
    })
    expect(response.status).toBe(200)
  })

  it("routes workspace requests through API key auth and the injected service", async () => {
    const workspacesService = createWorkspacesServiceStub()
    const app = createApiTestApp({
      workspacesService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? workspaceActor : null),
    })
    const listResponse = await app.request("/workspaces?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const createResponse = await app.request("/workspaces", {
      body: JSON.stringify({
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(listResponse.json()).resolves.toEqual({
      workspaces: [workspaceResponse],
      total: 1,
    })
    expect(listResponse.status).toBe(200)
    expect(workspacesService.listWorkspacesEffect).toHaveBeenCalledWith(workspaceDomainActor, {
      organizationId: "org_123",
    })
    await expect(createResponse.json()).resolves.toEqual(workspaceResponse)
    expect(createResponse.status).toBe(201)
    expect(workspacesService.createWorkspaceEffect).toHaveBeenCalledWith(workspaceDomainActor, {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
  })

  it("builds the default dashboard service from injected composition-root dependencies", async () => {
    const workspacesService = createWorkspacesServiceStub()
    const auditRepository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      createId: () => "audit_dashboard",
      getRepository: () => auditRepository,
      now: () => new Date("2026-07-20T06:00:00.000Z"),
    })
    await Effect.runPromise(
      audit.recordAuditEventEffect({
        action: "workspace.created",
        actor: { id: "key_123", type: "api_key" },
        organizationId: "org_123",
        outcome: "success",
        resource: { id: "workspace_123", type: "workspace" },
      })
    )
    const app = createApiTestApp({
      audit,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? dashboardActor : null),
      workspacesService,
    })

    const response = await app.request("/dashboard", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      organizationId: "org_123",
      recentActivity: [
        {
          action: "workspace.created",
          id: "audit_dashboard",
          resourceId: "workspace_123",
        },
      ],
      workspaces: {
        recent: [{ id: "workspace_123" }],
        total: 1,
      },
    })
    expect(workspacesService.getWorkspaceSummaryEffect).toHaveBeenCalledOnce()
  })

  it("mounts document routes through API key auth and the injected service", async () => {
    const documentsService = createDocumentsServiceStub()
    const app = createApiTestApp({
      documentsService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? workspaceActor : null),
    })
    const response = await app.request("/documents", {
      body: JSON.stringify({
        organizationId: "org_123",
        title: "Security Policy",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(documentResponse)
    expect(response.status).toBe(201)
    expect(documentsService.createDocumentEffect).toHaveBeenCalledWith(workspaceActor, {
      organizationId: "org_123",
      title: "Security Policy",
    })
  })

  it("mounts AI routes through API key auth and the injected service", async () => {
    const aiService = createAiServiceStub()
    const app = createApiTestApp({
      aiService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? workspaceActor : null),
    })
    const response = await app.request("/ai/generations/text", {
      body: JSON.stringify({
        organizationId: "org_123",
        prompt: "Summarize this document.",
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(aiTextResponse)
    expect(response.status).toBe(200)
    expect(aiService.generateTextEffect).toHaveBeenCalledWith(workspaceActor, {
      organizationId: "org_123",
      prompt: "Summarize this document.",
      workspaceId: "workspace_123",
    })
  })

  it("mounts payments routes through API key auth and the injected service", async () => {
    const paymentsService = createPaymentsServiceStub()
    const app = createApiTestApp({
      paymentsService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? workspaceActor : null),
    })
    const response = await app.request("/payments/checkout-sessions", {
      body: JSON.stringify({
        cancelUrl: "https://app.example.com/billing/cancel",
        organizationId: "org_123",
        successUrl: "https://app.example.com/billing/success",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(billingCheckoutSessionResponse)
    expect(response.status).toBe(201)
    expect(paymentsService.createCheckoutSessionEffect).toHaveBeenCalledWith(workspaceActor, {
      cancelUrl: "https://app.example.com/billing/cancel",
      organizationId: "org_123",
      successUrl: "https://app.example.com/billing/success",
    })
  })

  it("mounts export routes through API key auth and the injected service", async () => {
    const exportsService = createExportsServiceStub()
    const app = createApiTestApp({
      exportsService,
      verifyApiKey: async ({ key }) => (key === "valid-key" ? workspaceActor : null),
    })
    const response = await app.request("/exports", {
      body: JSON.stringify({
        format: "markdown",
        input: {
          body: "The export body.",
        },
        organizationId: "org_123",
        sourceResource: {
          id: "eclaim_123",
          type: "evidence_claim",
        },
        title: "Evidence Packet",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(exportArtifactResponse)
    expect(response.status).toBe(201)
    expect(exportsService.createExportEffect).toHaveBeenCalledWith(workspaceActor, {
      format: "markdown",
      input: {
        body: "The export body.",
      },
      organizationId: "org_123",
      sourceResource: {
        id: "eclaim_123",
        type: "evidence_claim",
      },
      title: "Evidence Packet",
    })
  })

  it("rejects workspace creation without workspace:create", async () => {
    const workspacesService = createWorkspacesServiceStub()
    const app = createApiTestApp({
      workspacesService,
      verifyApiKey: async () => ({
        ...workspaceActor,
        permissions: {
          organization: ["read"],
        },
      }),
    })
    const response = await app.request("/workspaces", {
      body: JSON.stringify({
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      }),
      headers: {
        [apiKeyHeaderName]: "read-only-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_FORBIDDEN",
      error: "API key is missing required permissions.",
    })
    expect(response.status).toBe(403)
    expect(workspacesService.createWorkspaceEffect).not.toHaveBeenCalled()
  })

  it("maps workspace service errors to API error responses", async () => {
    const workspacesService = createWorkspacesServiceStub({
      getWorkspaceEffect: vi.fn<WorkspacesService["getWorkspaceEffect"]>(() =>
        Effect.fail(new WorkspaceNotFoundError({ workspaceId: "workspace_missing" }))
      ),
    })
    const app = createApiTestApp({
      workspacesService,
      verifyApiKey: async () => workspaceActor,
    })
    const response = await app.request("/workspaces/workspace_missing", {
      headers: {
        [apiKeyHeaderName]: "read-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "WORKSPACE_NOT_FOUND",
      error: "Workspace not found.",
    })
    expect(response.status).toBe(404)
  })

  it("rejects empty workspace update requests before service dispatch", async () => {
    const workspacesService = createWorkspacesServiceStub()
    const app = createApiTestApp({
      workspacesService,
      verifyApiKey: async () => workspaceActor,
    })
    const response = await app.request("/workspaces/workspace_123", {
      body: JSON.stringify({}),
      headers: {
        [apiKeyHeaderName]: "write-key",
        "content-type": "application/json",
      },
      method: "PATCH",
    })

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "At least one workspace field must be provided.",
          path: [],
        },
      ],
      error: "Validation failed",
    })
    expect(response.status).toBe(400)
    expect(workspacesService.updateWorkspaceEffect).not.toHaveBeenCalled()
  })

  it("returns JSON for missing routes", async () => {
    const app = createApiTestApp()
    const response = await app.request("/missing")

    await expect(response.json()).resolves.toEqual({
      code: "NOT_FOUND",
      error: "Not found",
    })
    expect(response.status).toBe(404)
  })

  it("exposes an OpenAPI document", async () => {
    const app = createApiTestApp()
    const response = await app.request("/openapi.json")
    const document = await response.json()

    expect(response.status).toBe(200)
    expect(document.info.title).toBe("Harness Template API")
    expect(document.paths["/health"]).toBeDefined()
    expect(document.paths["/ready"]).toBeDefined()
    expect(document.paths["/health"].get.responses["429"]).toBeUndefined()
    expect(document.paths["/ready"].get.responses["429"]).toMatchObject({
      description: "The ingress rate limit was exceeded.",
      headers: {
        "RateLimit-Reset": {
          description: "Seconds until the current window resets.",
        },
        "Retry-After": {
          description: "Seconds to wait before retrying the request.",
        },
      },
    })
    expect(document.paths["/ready"].get.responses["503"]).toMatchObject({
      description: "The shared ingress rate-limit store is temporarily unavailable.",
    })
    const operationsMissingIngressResponse: string[] = []

    for (const [pathname, pathItem] of Object.entries(document.paths)) {
      for (const operation of Object.values(pathItem as Record<string, unknown>)) {
        if (typeof operation !== "object" || operation === null || !("responses" in operation)) {
          continue
        }

        const responses = (operation as { responses: Record<string, unknown> }).responses

        if (pathname !== "/health" && (!responses["429"] || !responses["503"])) {
          operationsMissingIngressResponse.push(pathname)
        }
      }
    }
    expect(operationsMissingIngressResponse).toEqual([])
    expect(document.paths["/api/cron/organization-digest"]).toBeUndefined()
    expect(document.paths["/identity"] ?? document.paths["/identity/"]).toBeDefined()
    expect(document.paths["/identity/session/context"].get.security).toEqual([
      {
        BrowserSessionAuth: [],
      },
    ])
    expect(document.components.securitySchemes.BrowserSessionAuth).toEqual({
      in: "cookie",
      name: "better-auth.session_token",
      type: "apiKey",
    })
    const workspacesPath = document.paths["/workspaces"] ?? document.paths["/workspaces/"]

    expect(workspacesPath).toBeDefined()
    expect(workspacesPath.get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
      {
        BrowserSessionAuth: [],
      },
    ])
    expect(workspacesPath.post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
      {
        BrowserSessionAuth: [],
      },
    ])
    expect(Object.keys(workspacesPath.post.responses).sort()).toEqual([
      "201",
      "400",
      "401",
      "403",
      "409",
      "429",
      "500",
      "503",
    ])
    expect(document.paths["/workspaces/{workspaceId}"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
      {
        BrowserSessionAuth: [],
      },
    ])
    expect(Object.keys(document.paths["/workspaces/{workspaceId}"].patch.responses).sort()).toEqual(
      ["200", "400", "401", "403", "404", "409", "429", "500", "503"]
    )
    const documentsPath = document.paths["/documents"] ?? document.paths["/documents/"]

    expect(documentsPath).toBeDefined()
    expect(documentsPath.post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/documents/{documentId}/versions/text"].post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(
      document.paths["/documents/versions/{documentVersionId}/parse/text"].post.security
    ).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/documents/versions/{documentVersionId}/chunks"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/ai/generations/text"].post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/payments/checkout-sessions"].post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(
      Object.keys(document.paths["/payments/checkout-sessions"].post.responses).sort()
    ).toEqual(["201", "400", "401", "403", "404", "409", "429", "500", "503"])
    expect(document.paths["/payments/status"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
      {
        BrowserSessionAuth: [],
      },
    ])
    const stripeWebhookOperation = document.paths["/webhooks/stripe"].post

    expect(stripeWebhookOperation.security).toBeUndefined()
    expect(stripeWebhookOperation.parameters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          in: "header",
          name: "stripe-signature",
          required: true,
        }),
      ])
    )
    expect(stripeWebhookOperation.requestBody).toMatchObject({
      content: {
        "application/json": {
          schema: {
            description: expect.stringContaining("exact raw request body"),
            example: {
              id: "evt_123",
              type: "checkout.session.completed",
            },
            type: "object",
          },
        },
      },
      required: true,
    })
    expect(Object.keys(stripeWebhookOperation.responses).sort()).toEqual([
      "200",
      "400",
      "429",
      "500",
      "503",
    ])
    const exportsPath = document.paths["/exports"] ?? document.paths["/exports/"]

    expect(exportsPath).toBeDefined()
    expect(exportsPath.get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(exportsPath.post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(Object.keys(exportsPath.post.responses).sort()).toEqual([
      "201",
      "400",
      "401",
      "403",
      "404",
      "429",
      "500",
      "502",
      "503",
    ])
    expect(document.paths["/exports/{exportId}"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/exports/{exportId}/complete"].post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/exports/{exportId}/fail"].post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    const chatsPath = document.paths["/chats"] ?? document.paths["/chats/"]

    expect(chatsPath).toBeDefined()
    expect(chatsPath.get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(chatsPath.post.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.paths["/chats/{chatId}"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
    expect(document.components.securitySchemes.ApiKeyAuth).toEqual({
      in: "header",
      name: "x-api-key",
      type: "apiKey",
    })
    expect(document.components.schemas.ApiErrorCode.enum).toContain("API_KEY_INVALID")
    expect(document.components.schemas.ErrorResponse.required).toEqual(["code", "error"])
    expect(document.components.schemas.ConnectorMaterializationErrorDetails).toEqual({
      properties: {
        storageObjectId: {
          description:
            "The reserved storage object that must be reconciled before retrying the materialization.",
          example: "obj_123",
          type: "string",
        },
      },
      required: ["storageObjectId"],
      type: "object",
    })
    expect(
      document.paths["/connectors/resources/{externalResourceId}/materialize"].post.responses[500]
        .content["application/json"].schema
    ).toEqual({
      $ref: "#/components/schemas/ConnectorMaterializationErrorResponse",
    })
    expect(document.paths["/identity/api-key/context"].get.security).toEqual([
      {
        ApiKeyAuth: [],
      },
    ])
  })
})

function createApiTestApp(options: CreateApiAppOptions = {}) {
  return createApiApp({
    logger: false,
    ...options,
  })
}

function createSilentTestLoggerEnv() {
  return createLoggerEnv({
    LOGGER_DRAIN: "none",
    LOGGER_ENVIRONMENT: "test",
    LOGGER_SERVICE_NAME: "api-test",
  })
}

function createWorkspacesServiceStub(
  overrides: Partial<WorkspacesService> = {}
): WorkspacesService {
  return {
    createWorkspaceEffect:
      overrides.createWorkspaceEffect ??
      vi.fn<WorkspacesService["createWorkspaceEffect"]>(() => Effect.succeed(workspaceRecord)),
    deleteWorkspaceEffect:
      overrides.deleteWorkspaceEffect ??
      vi.fn<WorkspacesService["deleteWorkspaceEffect"]>(() =>
        Effect.succeed({
          deleted: true,
          workspaceId: "workspace_123",
        })
      ),
    getWorkspaceEffect:
      overrides.getWorkspaceEffect ??
      vi.fn<WorkspacesService["getWorkspaceEffect"]>(() => Effect.succeed(workspaceRecord)),
    getWorkspaceSummaryEffect:
      overrides.getWorkspaceSummaryEffect ??
      vi.fn<WorkspacesService["getWorkspaceSummaryEffect"]>(() =>
        Effect.succeed({
          workspaces: [workspaceRecord],
          total: 1,
        })
      ),
    listWorkspacesEffect:
      overrides.listWorkspacesEffect ??
      vi.fn<WorkspacesService["listWorkspacesEffect"]>(() =>
        Effect.succeed({
          workspaces: [workspaceRecord],
          total: 1,
        })
      ),
    updateWorkspaceEffect:
      overrides.updateWorkspaceEffect ??
      vi.fn<WorkspacesService["updateWorkspaceEffect"]>(() => Effect.succeed(workspaceRecord)),
  }
}

function createDocumentsServiceStub(
  overrides: Partial<DocumentsApiService> = {}
): DocumentsApiService {
  return {
    createDocumentEffect:
      overrides.createDocumentEffect ??
      vi.fn<DocumentsApiService["createDocumentEffect"]>(() => Effect.succeed(documentResponse)),
    createTextVersionEffect:
      overrides.createTextVersionEffect ??
      vi.fn<DocumentsApiService["createTextVersionEffect"]>(() =>
        Effect.die("Unexpected document version creation call.")
      ),
    createUploadedTextVersionEffect:
      overrides.createUploadedTextVersionEffect ??
      vi.fn<DocumentsApiService["createUploadedTextVersionEffect"]>(() =>
        Effect.die("Unexpected uploaded document version creation call.")
      ),
    finalizeUploadedTextVersionEffect:
      overrides.finalizeUploadedTextVersionEffect ??
      vi.fn<DocumentsApiService["finalizeUploadedTextVersionEffect"]>(() =>
        Effect.die("Unexpected uploaded document version finalization call.")
      ),
    listChunksEffect:
      overrides.listChunksEffect ??
      vi.fn<DocumentsApiService["listChunksEffect"]>(() =>
        Effect.die("Unexpected document chunk listing call.")
      ),
    parseUploadedTextVersionEffect:
      overrides.parseUploadedTextVersionEffect ??
      vi.fn<DocumentsApiService["parseUploadedTextVersionEffect"]>(() =>
        Effect.die("Unexpected uploaded document parsing call.")
      ),
    parseStorageBackedTextVersionEffect:
      overrides.parseStorageBackedTextVersionEffect ??
      vi.fn<DocumentsApiService["parseStorageBackedTextVersionEffect"]>(() =>
        Effect.die("Unexpected storage-backed document parsing call.")
      ),
    parseTextVersionEffect:
      overrides.parseTextVersionEffect ??
      vi.fn<DocumentsApiService["parseTextVersionEffect"]>(() =>
        Effect.die("Unexpected document parsing call.")
      ),
    reserveTextUploadEffect:
      overrides.reserveTextUploadEffect ??
      vi.fn<DocumentsApiService["reserveTextUploadEffect"]>(() =>
        Effect.die("Unexpected text upload reservation call.")
      ),
  }
}

function createAiServiceStub(overrides: Partial<AiApiService> = {}): AiApiService {
  return {
    generateTextEffect:
      overrides.generateTextEffect ??
      vi.fn<AiApiService["generateTextEffect"]>(() => Effect.succeed(aiTextResponse)),
  }
}

function createPaymentsServiceStub(
  overrides: Partial<PaymentsApiService> = {}
): PaymentsApiService {
  return {
    createCheckoutSessionEffect:
      overrides.createCheckoutSessionEffect ??
      vi.fn<PaymentsApiService["createCheckoutSessionEffect"]>(() =>
        Effect.succeed(billingCheckoutSessionResponse)
      ),
    getBillingStatusEffect:
      overrides.getBillingStatusEffect ??
      vi.fn<PaymentsApiService["getBillingStatusEffect"]>(() =>
        Effect.succeed({
          access: {
            active: false,
            reason: "no_subscription",
          },
          customer: null,
          subscription: null,
        })
      ),
    syncStripeWebhookEffect:
      overrides.syncStripeWebhookEffect ??
      vi.fn<PaymentsApiService["syncStripeWebhookEffect"]>(() =>
        Effect.succeed({
          eventId: "evt_123",
          eventType: "checkout.session.completed",
          handled: true,
          received: true,
        })
      ),
  }
}

function createExportsServiceStub(overrides: Partial<ExportsApiService> = {}): ExportsApiService {
  return {
    completeExportEffect:
      overrides.completeExportEffect ??
      vi.fn<ExportsApiService["completeExportEffect"]>(() =>
        Effect.succeed(exportArtifactResponse)
      ),
    createExportEffect:
      overrides.createExportEffect ??
      vi.fn<ExportsApiService["createExportEffect"]>(() => Effect.succeed(exportArtifactResponse)),
    failExportEffect:
      overrides.failExportEffect ??
      vi.fn<ExportsApiService["failExportEffect"]>(() => Effect.succeed(exportArtifactResponse)),
    getExportEffect:
      overrides.getExportEffect ??
      vi.fn<ExportsApiService["getExportEffect"]>(() => Effect.succeed(exportArtifactResponse)),
    listExportsEffect:
      overrides.listExportsEffect ??
      vi.fn<ExportsApiService["listExportsEffect"]>(() =>
        Effect.succeed({
          exports: [exportArtifactResponse],
          total: 1,
        })
      ),
  }
}
