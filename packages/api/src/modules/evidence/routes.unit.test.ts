import { OpenAPIHono } from "@hono/zod-openapi"
import { createAiGenerationReader } from "@repo/ai"
import { createMemoryAiGenerationRepository } from "@repo/ai/testing"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import {
  createEvidenceService,
  EvidenceClaimUnchangedError,
  EvidenceCitationConflictError,
  EvidenceNotFoundError,
} from "@repo/evidence"
import {
  buildEvidenceCitationRecord,
  buildEvidenceClaimRecord,
  createMemoryEvidenceRepository,
  evidenceTestDate,
} from "@repo/evidence/testing"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createEvidenceRoutes } from "./routes.js"
import type {
  EvidenceCitationResponse,
  EvidenceClaimBundleResponse,
  EvidenceClaimResponse,
} from "./schemas.js"
import { createEvidenceApiService, type EvidenceApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("evidence routes", () => {
  it("creates evidence claims through the service", async () => {
    const service = createEvidenceServiceStub()
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/claims", {
      body: JSON.stringify({
        claimKey: "answer.1",
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_123",
        sourceResource: {
          id: "answer_1",
          type: "sec1_answer",
        },
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildClaimResponse())
    expect(response.status).toBe(201)
    expect(service.createClaimEffect).toHaveBeenCalledWith(validActor, {
      claimKey: "answer.1",
      claimText: "Vendor encrypts customer data at rest.",
      organizationId: "org_123",
      sourceResource: {
        id: "answer_1",
        type: "sec1_answer",
      },
      workspaceId: "workspace_123",
    })
  })

  it("rejects a sibling-workspace AI generation after transport authorization", async () => {
    const aiRepository = createMemoryAiGenerationRepository()
    await Effect.runPromise(
      aiRepository.createGenerationEffect({
        id: "aigen_sibling",
        mode: "fake",
        model: "fake-model",
        modelProfile: "default",
        operationKind: "generate_text",
        organizationId: "org_123",
        provider: "fake",
        workspaceId: "workspace_sibling",
      })
    )
    const evidenceRepository = createMemoryEvidenceRepository({
      workspaceLinks: [{ id: "workspace_123", organizationId: "org_123" }],
    })
    const auditRepository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      getRepository: () => auditRepository,
      now: () => evidenceTestDate,
    })
    const evidence = createEvidenceService({
      audit,
      createClaimId: () => "eclaim_denied",
      generationReader: createAiGenerationReader({ getRepository: () => aiRepository }),
      getRepository: () => evidenceRepository,
      now: () => evidenceTestDate,
      persistenceMode: "direct",
    })
    const service = createEvidenceApiService({ evidence })
    const actor = {
      ...validActor,
      permissions: {
        evidence_claim: ["create"],
        organization: ["read", "write"],
      },
    } satisfies ApiActorContext
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => actor,
    })
    const response = await app.request("/claims", {
      body: JSON.stringify({
        aiGenerationId: "aigen_sibling",
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_123",
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const claims = await Effect.runPromise(
      evidenceRepository.listEvidenceClaimsEffect({
        limit: 10,
        organizationId: "org_123",
      })
    )
    const auditEvents = await Effect.runPromise(
      audit.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_123",
      })
    )

    await expect(response.json()).resolves.toEqual({
      code: "EVIDENCE_VALIDATION_FAILED",
      error:
        "Evidence aiGenerationId must reference an AI generation in the evidence organization and workspace scope.",
    })
    expect(response.status).toBe(400)
    expect(claims).toEqual([])
    expect(auditEvents).toEqual([])
  })

  it("lists, reads, and bundles evidence claims through the service", async () => {
    const service = createEvidenceServiceStub()
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const listResponse = await app.request(
      "/claims?organizationId=org_123&workspaceId=workspace_123&limit=1",
      {
        headers: {
          [apiKeyHeaderName]: "valid-key",
        },
      }
    )
    const getResponse = await app.request("/claims/eclaim_123?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const bundleResponse = await app.request("/claims/eclaim_123/bundle?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(listResponse.json()).resolves.toEqual({
      claims: [buildClaimResponse()],
      total: 1,
    })
    expect(listResponse.status).toBe(200)
    expect(service.listClaimsEffect).toHaveBeenCalledWith(validActor, {
      limit: 1,
      organizationId: "org_123",
      workspaceId: "workspace_123",
    })
    await expect(getResponse.json()).resolves.toEqual(buildClaimResponse())
    expect(getResponse.status).toBe(200)
    expect(service.getClaimEffect).toHaveBeenCalledWith(validActor, {
      evidenceClaimId: "eclaim_123",
      query: {
        organizationId: "org_123",
      },
    })
    await expect(bundleResponse.json()).resolves.toEqual(buildClaimBundleResponse())
    expect(bundleResponse.status).toBe(200)
    expect(service.getClaimBundleEffect).toHaveBeenCalledWith(validActor, {
      evidenceClaimId: "eclaim_123",
      query: {
        organizationId: "org_123",
      },
    })
  })

  it("attaches, lists, and updates claim citations through the service", async () => {
    const service = createEvidenceServiceStub()
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const attachResponse = await app.request("/claims/eclaim_123/citations", {
      body: JSON.stringify({
        organizationId: "org_123",
        quoteHash: "sha256:quote",
        quoteText: "Customer data is encrypted at rest.",
        relation: "supports",
        source: {
          documentChunkId: "docchunk_123",
          documentId: "doc_123",
          documentSourceSpanId: "docspan_123",
          documentVersionId: "docver_123",
        },
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const listResponse = await app.request(
      "/claims/eclaim_123/citations?organizationId=org_123&limit=1",
      {
        headers: {
          [apiKeyHeaderName]: "valid-key",
        },
      }
    )
    const updateResponse = await app.request("/claims/eclaim_123/support-status", {
      body: JSON.stringify({
        confidenceScore: 95,
        organizationId: "org_123",
        supportStatus: "supported",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "PATCH",
    })

    await expect(attachResponse.json()).resolves.toEqual(buildCitationResponse())
    expect(attachResponse.status).toBe(201)
    expect(service.attachCitationEffect).toHaveBeenCalledWith(validActor, {
      evidenceClaimId: "eclaim_123",
      values: {
        organizationId: "org_123",
        quoteHash: "sha256:quote",
        quoteText: "Customer data is encrypted at rest.",
        relation: "supports",
        source: {
          documentChunkId: "docchunk_123",
          documentId: "doc_123",
          documentSourceSpanId: "docspan_123",
          documentVersionId: "docver_123",
        },
      },
    })
    await expect(listResponse.json()).resolves.toEqual({
      citations: [buildCitationResponse()],
      total: 1,
    })
    expect(listResponse.status).toBe(200)
    expect(service.listCitationsEffect).toHaveBeenCalledWith(validActor, {
      evidenceClaimId: "eclaim_123",
      query: {
        limit: 1,
        organizationId: "org_123",
      },
    })
    await expect(updateResponse.json()).resolves.toEqual(
      buildClaimResponse({
        confidenceScore: 95,
        supportStatus: "supported",
      })
    )
    expect(updateResponse.status).toBe(200)
    expect(service.updateSupportStatusEffect).toHaveBeenCalledWith(validActor, {
      evidenceClaimId: "eclaim_123",
      values: {
        confidenceScore: 95,
        organizationId: "org_123",
        supportStatus: "supported",
      },
    })
  })

  it("rejects invalid source resource filters before calling the service", async () => {
    const service = createEvidenceServiceStub()
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/claims?organizationId=org_123&sourceResourceId=answer_1", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "sourceResourceType and sourceResourceId must be provided together.",
          path: ["sourceResource"],
        },
      ],
      error: "Validation failed",
    })
    expect(response.status).toBe(400)
    expect(service.listClaimsEffect).not.toHaveBeenCalled()
  })

  it("maps evidence service errors to JSON responses", async () => {
    const service = createEvidenceServiceStub({
      getClaimEffect: vi.fn<EvidenceApiService["getClaimEffect"]>(() =>
        Effect.fail(
          new EvidenceNotFoundError({
            resourceId: "eclaim_missing",
            resourceType: "evidence_claim",
          })
        )
      ),
    })
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/claims/eclaim_missing?organizationId=org_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "EVIDENCE_RESOURCE_NOT_FOUND",
      error: "Evidence evidence_claim eclaim_missing was not found.",
    })
    expect(response.status).toBe(404)
  })

  it("maps duplicate evidence citation attempts to JSON conflict responses", async () => {
    const service = createEvidenceServiceStub({
      attachCitationEffect: vi.fn<EvidenceApiService["attachCitationEffect"]>(() =>
        Effect.fail(
          new EvidenceCitationConflictError({
            documentChunkId: "docchunk_123",
            documentSourceSpanId: "docspan_123",
            evidenceClaimId: "eclaim_123",
            relation: "supports",
          })
        )
      ),
    })
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/claims/eclaim_123/citations", {
      body: JSON.stringify({
        organizationId: "org_123",
        relation: "supports",
        source: {
          documentChunkId: "docchunk_123",
          documentId: "doc_123",
          documentSourceSpanId: "docspan_123",
          documentVersionId: "docver_123",
        },
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "EVIDENCE_CITATION_CONFLICT",
      error: "Evidence citation already exists for this claim, source, and relation.",
    })
    expect(response.status).toBe(409)
  })

  it("maps unchanged evidence support updates to JSON conflict responses", async () => {
    const service = createEvidenceServiceStub({
      updateSupportStatusEffect: vi.fn<EvidenceApiService["updateSupportStatusEffect"]>(() =>
        Effect.fail(
          new EvidenceClaimUnchangedError({
            evidenceClaimId: "eclaim_123",
          })
        )
      ),
    })
    const app = createTestEvidenceApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/claims/eclaim_123/support-status", {
      body: JSON.stringify({
        organizationId: "org_123",
        supportStatus: "unassessed",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "PATCH",
    })

    await expect(response.json()).resolves.toEqual({
      code: "EVIDENCE_CLAIM_UNCHANGED",
      error: "Evidence claim support update did not change status or confidence score.",
    })
    expect(response.status).toBe(409)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createEvidenceServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestEvidenceApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/claims?organizationId=org_123")

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.listClaimsEffect).not.toHaveBeenCalled()
  })
})

function createTestEvidenceApp(options: Parameters<typeof createEvidenceRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createEvidenceRoutes(options))

  return app
}

function createEvidenceServiceStub(
  overrides: Partial<EvidenceApiService> = {}
): EvidenceApiService {
  const claim = buildClaimResponse()
  const citation = buildCitationResponse()

  return {
    attachCitationEffect:
      overrides.attachCitationEffect ??
      vi.fn<EvidenceApiService["attachCitationEffect"]>(() => Effect.succeed(citation)),
    createClaimEffect:
      overrides.createClaimEffect ??
      vi.fn<EvidenceApiService["createClaimEffect"]>(() => Effect.succeed(claim)),
    getClaimEffect:
      overrides.getClaimEffect ??
      vi.fn<EvidenceApiService["getClaimEffect"]>(() => Effect.succeed(claim)),
    getClaimBundleEffect:
      overrides.getClaimBundleEffect ??
      vi.fn<EvidenceApiService["getClaimBundleEffect"]>(() =>
        Effect.succeed(buildClaimBundleResponse())
      ),
    listCitationsEffect:
      overrides.listCitationsEffect ??
      vi.fn<EvidenceApiService["listCitationsEffect"]>(() =>
        Effect.succeed({
          citations: [citation],
          total: 1,
        })
      ),
    listClaimsEffect:
      overrides.listClaimsEffect ??
      vi.fn<EvidenceApiService["listClaimsEffect"]>(() =>
        Effect.succeed({
          claims: [claim],
          total: 1,
        })
      ),
    updateSupportStatusEffect:
      overrides.updateSupportStatusEffect ??
      vi.fn<EvidenceApiService["updateSupportStatusEffect"]>(() =>
        Effect.succeed(
          buildClaimResponse({
            confidenceScore: 95,
            supportStatus: "supported",
          })
        )
      ),
  }
}

function buildClaimResponse(overrides: Partial<EvidenceClaimResponse> = {}): EvidenceClaimResponse {
  const claim = buildEvidenceClaimRecord({
    id: "eclaim_123",
    organizationId: "org_123",
    sourceResourceId: "answer_1",
    sourceResourceType: "sec1_answer",
    workspaceId: "workspace_123",
  })

  return {
    aiGenerationId: claim.aiGenerationId,
    claimKey: claim.claimKey,
    claimText: claim.claimText,
    confidenceScore: claim.confidenceScore,
    createdAt: claim.createdAt.toISOString(),
    createdByUserId: claim.createdByUserId,
    id: claim.id,
    organizationId: claim.organizationId,
    sourceResource: {
      id: "answer_1",
      type: "sec1_answer",
    },
    supportStatus: claim.supportStatus,
    updatedAt: claim.updatedAt.toISOString(),
    workspaceId: claim.workspaceId,
    ...overrides,
  }
}

function buildClaimBundleResponse(
  overrides: Partial<EvidenceClaimBundleResponse> = {}
): EvidenceClaimBundleResponse {
  const claim = buildClaimResponse()
  const citation = buildCitationResponse()

  return {
    citationCount: 1,
    citations: [citation],
    claim,
    sourceResource: claim.sourceResource,
    supportStatus: claim.supportStatus,
    ...overrides,
  }
}

function buildCitationResponse(
  overrides: Partial<EvidenceCitationResponse> = {}
): EvidenceCitationResponse {
  const citation = buildEvidenceCitationRecord({
    documentChunkId: "docchunk_123",
    documentId: "doc_123",
    documentSourceSpanId: "docspan_123",
    documentVersionId: "docver_123",
    evidenceClaimId: "eclaim_123",
    id: "ecite_123",
    organizationId: "org_123",
    workspaceId: "workspace_123",
  })

  return {
    aiGenerationId: citation.aiGenerationId,
    createdAt: citation.createdAt.toISOString(),
    evidenceClaimId: citation.evidenceClaimId,
    id: citation.id,
    organizationId: citation.organizationId,
    quoteHash: citation.quoteHash,
    quoteText: citation.quoteText,
    relation: citation.relation,
    source: {
      documentChunkId: citation.documentChunkId,
      documentId: citation.documentId,
      documentSourceSpanId: citation.documentSourceSpanId,
      documentVersionId: citation.documentVersionId,
    },
    workspaceId: citation.workspaceId,
    ...overrides,
  }
}
