import {
  parseJsonRequestBody,
  parseOptionalJsonRequestBody,
  readFetchInputUrl,
} from "@repo/vitest-config/fetch"
import { describe, expect, it } from "vitest"

import {
  runEvidenceCitationAttach,
  runEvidenceCitationList,
  runEvidenceClaimBundleGet,
  runEvidenceClaimCreate,
  runEvidenceClaimGet,
  runEvidenceClaimList,
  runEvidenceSupportStatusUpdate,
} from "./commands.js"

const env = {
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4000",
  HARNESS_API_URL: "https://api.example.test",
  HARNESS_WORKSPACE: "test-workspace",
}

const evidenceClaimResponse = {
  aiGenerationId: null,
  claimKey: "answer.1",
  claimText: "Vendor encrypts customer data at rest.",
  confidenceScore: 80,
  createdAt: "2026-05-21T00:00:00.000Z",
  createdByUserId: "user_123",
  id: "eclaim_123",
  organizationId: "org_123",
  sourceResource: {
    id: "answer_123",
    type: "sec1_answer",
  },
  supportStatus: "unassessed",
  updatedAt: "2026-05-21T00:00:00.000Z",
  workspaceId: "workspace_123",
}

const evidenceCitationResponse = {
  aiGenerationId: null,
  createdAt: "2026-05-21T00:00:00.000Z",
  evidenceClaimId: "eclaim_123",
  id: "ecite_123",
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
  workspaceId: "workspace_123",
}

describe("evidence CLI command handlers", () => {
  it("creates, lists, reads, and bundles evidence claims through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers)

      expect(headers.get("x-api-key")).toBe("test-key")
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (init?.method === "POST") {
        return Response.json(evidenceClaimResponse, {
          status: 201,
        })
      }

      if (readFetchInputUrl(input).includes("/bundle?")) {
        return Response.json({
          citationCount: 0,
          citations: [],
          claim: evidenceClaimResponse,
          sourceResource: evidenceClaimResponse.sourceResource,
          supportStatus: evidenceClaimResponse.supportStatus,
        })
      }

      if (readFetchInputUrl(input).includes("/evidence/claims?")) {
        return Response.json({
          claims: [evidenceClaimResponse],
          total: 1,
        })
      }

      return Response.json(evidenceClaimResponse)
    }

    await expect(
      runEvidenceClaimCreate({
        apiKey: "test-key",
        claimKey: "answer.1",
        claimText: "Vendor encrypts customer data at rest.",
        confidenceScore: 80,
        env,
        fetch,
        organizationId: "org_123",
        sourceResourceId: "answer_123",
        sourceResourceType: "sec1_answer",
        supportStatus: "unassessed",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "evidence create-claim",
      ok: true,
      status: 201,
    })
    await expect(
      runEvidenceClaimList({
        apiKey: "test-key",
        env,
        fetch,
        limit: 100,
        organizationId: "org_123",
        sourceResourceId: "answer_123",
        sourceResourceType: "sec1_answer",
        supportStatus: "unassessed",
        workspaceId: "workspace_123",
      })
    ).resolves.toMatchObject({
      command: "evidence list-claims",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runEvidenceClaimGet({
        apiKey: "test-key",
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "evidence get-claim",
      data: {
        id: "eclaim_123",
      },
      ok: true,
    })
    await expect(
      runEvidenceClaimBundleGet({
        apiKey: "test-key",
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "evidence get-claim-bundle",
      data: {
        claim: {
          id: "eclaim_123",
        },
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
          claimKey: "answer.1",
          claimText: "Vendor encrypts customer data at rest.",
          confidenceScore: 80,
          organizationId: "org_123",
          sourceResource: {
            id: "answer_123",
            type: "sec1_answer",
          },
          supportStatus: "unassessed",
          workspaceId: "workspace_123",
        },
        method: "POST",
        target: "https://api.example.test/evidence/claims",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/evidence/claims?organizationId=org_123&limit=100&sourceResourceId=answer_123&sourceResourceType=sec1_answer&supportStatus=unassessed&workspaceId=workspace_123",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/evidence/claims/eclaim_123?organizationId=org_123",
      },
      {
        body: undefined,
        method: "GET",
        target: "https://api.example.test/evidence/claims/eclaim_123/bundle?organizationId=org_123",
      },
    ])
  })

  it("preserves generated sourceResource input for programmatic claim creation", async () => {
    await expect(
      runEvidenceClaimCreate({
        apiKey: "test-key",
        claimText: "Vendor encrypts customer data at rest.",
        env,
        fetch: async (input, init) => {
          expect(readFetchInputUrl(input)).toBe("https://api.example.test/evidence/claims")
          expect(parseJsonRequestBody(init?.body)).toEqual({
            claimText: "Vendor encrypts customer data at rest.",
            organizationId: "org_123",
            sourceResource: {
              id: "answer_123",
              type: "sec1_answer",
            },
          })

          return Response.json(evidenceClaimResponse, {
            status: 201,
          })
        },
        organizationId: "org_123",
        sourceResource: {
          id: "answer_123",
          type: "sec1_answer",
        },
      })
    ).resolves.toMatchObject({
      command: "evidence create-claim",
      ok: true,
      status: 201,
    })
  })

  it("attaches, lists, and updates evidence citations through the running API", async () => {
    const requests: Array<{
      body?: unknown
      method?: string
      target: string
    }> = []
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      requests.push({
        body: parseOptionalJsonRequestBody(init?.body),
        method: init?.method,
        target: readFetchInputUrl(input),
      })

      if (init?.method === "POST") {
        return Response.json(evidenceCitationResponse, {
          status: 201,
        })
      }

      if (init?.method === "PATCH") {
        return Response.json({
          ...evidenceClaimResponse,
          confidenceScore: null,
          supportStatus: "supported",
        })
      }

      return Response.json({
        citations: [evidenceCitationResponse],
        total: 1,
      })
    }

    await expect(
      runEvidenceCitationAttach({
        apiKey: "test-key",
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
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
      })
    ).resolves.toMatchObject({
      command: "evidence attach-citation",
      ok: true,
      status: 201,
    })
    await expect(
      runEvidenceCitationList({
        apiKey: "test-key",
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
        limit: 50,
        organizationId: "org_123",
      })
    ).resolves.toMatchObject({
      command: "evidence list-citations",
      data: {
        total: 1,
      },
      ok: true,
    })
    await expect(
      runEvidenceSupportStatusUpdate({
        apiKey: "test-key",
        clearConfidenceScore: true,
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
        organizationId: "org_123",
        supportStatus: "supported",
      })
    ).resolves.toMatchObject({
      command: "evidence update-support-status",
      data: {
        confidenceScore: null,
        supportStatus: "supported",
      },
      ok: true,
    })

    expect(requests).toEqual([
      {
        body: {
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
        method: "POST",
        target: "https://api.example.test/evidence/claims/eclaim_123/citations",
      },
      {
        body: undefined,
        method: "GET",
        target:
          "https://api.example.test/evidence/claims/eclaim_123/citations?organizationId=org_123&limit=50",
      },
      {
        body: {
          confidenceScore: null,
          organizationId: "org_123",
          supportStatus: "supported",
        },
        method: "PATCH",
        target: "https://api.example.test/evidence/claims/eclaim_123/support-status",
      },
    ])
  })

  it("validates evidence option combinations before calling the API", async () => {
    const fetch = async () => {
      throw new Error("fetch should not be called")
    }

    await expect(
      runEvidenceClaimCreate({
        apiKey: "test-key",
        claimText: "Vendor encrypts customer data at rest.",
        env,
        fetch,
        organizationId: "org_123",
        sourceResourceId: "answer_123",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass both --source-resource-type and --source-resource-id, or omit both.",
      },
      ok: false,
    })

    await expect(
      runEvidenceSupportStatusUpdate({
        apiKey: "test-key",
        clearConfidenceScore: true,
        confidenceScore: 90,
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
        organizationId: "org_123",
        supportStatus: "supported",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass either --confidence-score or --clear-confidence-score, not both.",
      },
      ok: false,
    })

    await expect(
      runEvidenceClaimList({
        apiKey: "test-key",
        env,
        fetch,
        organizationId: "org_123",
        sourceResourceType: "sec1_answer",
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass both --source-resource-type and --source-resource-id, or omit both.",
      },
      ok: false,
    })

    await expect(
      runEvidenceClaimCreate({
        apiKey: "test-key",
        claimText: "Vendor encrypts customer data at rest.",
        env,
        fetch,
        organizationId: "org_123",
        sourceResource: {
          id: "answer_123",
          type: "sec1_answer",
        },
        sourceResourceId: "answer_123",
        sourceResourceType: "sec1_answer",
      })
    ).resolves.toMatchObject({
      error: {
        message:
          "Pass either sourceResource or --source-resource-type/--source-resource-id, not both.",
      },
      ok: false,
    })

    await expect(
      runEvidenceCitationAttach({
        apiKey: "test-key",
        env,
        evidenceClaimId: "eclaim_123",
        fetch,
        organizationId: "org_123",
        quoteText: "Customer data is encrypted at rest.",
        relation: "supports",
        source: {
          documentChunkId: "docchunk_123",
          documentId: "doc_123",
          documentSourceSpanId: null,
          documentVersionId: "docver_123",
        },
      })
    ).resolves.toMatchObject({
      error: {
        message: "Pass --quote-hash when --quote-text is provided.",
      },
      ok: false,
    })
  })

  it("preserves evidence lifecycle conflict responses", async () => {
    const result = await runEvidenceCitationAttach({
      apiKey: "test-key",
      env,
      evidenceClaimId: "eclaim_123",
      fetch: async () =>
        Response.json(
          {
            code: "EVIDENCE_CITATION_CONFLICT",
            error: "Evidence citation already exists.",
          },
          {
            status: 409,
          }
        ),
      organizationId: "org_123",
      relation: "supports",
      source: {
        documentChunkId: "docchunk_123",
        documentId: "doc_123",
        documentSourceSpanId: null,
        documentVersionId: "docver_123",
      },
    })

    expect(result).toMatchObject({
      error: {
        body: {
          code: "EVIDENCE_CITATION_CONFLICT",
        },
        code: "EVIDENCE_CITATION_CONFLICT",
        message: "Evidence citation already exists.",
      },
      ok: false,
      status: 409,
      target: "https://api.example.test/evidence/claims/eclaim_123/citations",
    })
  })
})
