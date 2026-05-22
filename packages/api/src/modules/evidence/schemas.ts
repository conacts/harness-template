import { z } from "@hono/zod-openapi"
import { evidenceCitationRelations, evidenceClaimSupportStatuses } from "@repo/evidence"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const confidenceScoreSchema = z.number().int().min(0).max(100).nullable()

export const evidenceSourceResourceSchema = z
  .object({
    id: nonBlankStringSchema.openapi({
      example: "answer_123",
    }),
    type: nonBlankStringSchema.openapi({
      example: "sec1_answer",
    }),
  })
  .openapi("EvidenceSourceResource")

export const evidenceCitationSourceSchema = z
  .object({
    documentChunkId: nonBlankStringSchema.openapi({
      example: "docchunk_123",
    }),
    documentId: nonBlankStringSchema.openapi({
      example: "doc_123",
    }),
    documentSourceSpanId: nonBlankStringSchema.nullable().openapi({
      example: "docspan_123",
    }),
    documentVersionId: nonBlankStringSchema.openapi({
      example: "docver_123",
    }),
  })
  .openapi("EvidenceCitationSource")

export const evidenceClaimResponseSchema = z
  .object({
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    claimKey: z.string().nullable().openapi({
      example: "answer.1",
    }),
    claimText: z.string().openapi({
      example: "Vendor encrypts customer data at rest.",
    }),
    confidenceScore: confidenceScoreSchema.openapi({
      example: 90,
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdByUserId: z.string().nullable().openapi({
      example: "user_123",
    }),
    id: z.string().openapi({
      example: "eclaim_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    sourceResource: evidenceSourceResourceSchema.nullable(),
    supportStatus: z.enum(evidenceClaimSupportStatuses).openapi({
      example: "unassessed",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("EvidenceClaim")

export const evidenceCitationResponseSchema = z
  .object({
    aiGenerationId: z.string().nullable().openapi({
      example: "aigen_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    evidenceClaimId: z.string().openapi({
      example: "eclaim_123",
    }),
    id: z.string().openapi({
      example: "ecite_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    quoteHash: z.string().nullable().openapi({
      example: "sha256:quote",
    }),
    quoteText: z.string().nullable().openapi({
      example: "Customer data is encrypted at rest.",
    }),
    relation: z.enum(evidenceCitationRelations).openapi({
      example: "supports",
    }),
    source: evidenceCitationSourceSchema,
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("EvidenceCitation")

export const evidenceClaimBundleResponseSchema = z
  .object({
    citationCount: z.number().int().nonnegative().openapi({
      example: 1,
    }),
    citations: z.array(evidenceCitationResponseSchema),
    claim: evidenceClaimResponseSchema,
    sourceResource: evidenceSourceResourceSchema.nullable(),
    supportStatus: z.enum(evidenceClaimSupportStatuses).openapi({
      example: "supported",
    }),
  })
  .openapi("EvidenceClaimBundle")

export const createEvidenceClaimRequestSchema = z
  .object({
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    claimKey: nonBlankStringSchema.nullable().optional().openapi({
      example: "answer.1",
    }),
    claimText: nonBlankStringSchema.openapi({
      example: "Vendor encrypts customer data at rest.",
    }),
    confidenceScore: confidenceScoreSchema.optional().openapi({
      example: 80,
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    sourceResource: evidenceSourceResourceSchema.nullable().optional(),
    supportStatus: z.enum(evidenceClaimSupportStatuses).optional().openapi({
      example: "unassessed",
    }),
    workspaceId: nonBlankStringSchema.nullable().optional().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("CreateEvidenceClaimRequest")

export const evidenceClaimListQuerySchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .positive()
      .max(500)
      .optional()
      .openapi({
        example: 100,
        param: {
          in: "query",
          name: "limit",
        },
      }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
      param: {
        in: "query",
        name: "organizationId",
      },
    }),
    sourceResourceId: nonBlankStringSchema.optional().openapi({
      example: "answer_123",
      param: {
        in: "query",
        name: "sourceResourceId",
      },
    }),
    sourceResourceType: nonBlankStringSchema.optional().openapi({
      example: "sec1_answer",
      param: {
        in: "query",
        name: "sourceResourceType",
      },
    }),
    supportStatus: z
      .enum(evidenceClaimSupportStatuses)
      .optional()
      .openapi({
        example: "supported",
        param: {
          in: "query",
          name: "supportStatus",
        },
      }),
    workspaceId: nonBlankStringSchema.optional().openapi({
      example: "workspace_123",
      param: {
        in: "query",
        name: "workspaceId",
      },
    }),
  })
  .refine(
    (value) => (value.sourceResourceId === undefined) === (value.sourceResourceType === undefined),
    {
      message: "sourceResourceType and sourceResourceId must be provided together.",
      path: ["sourceResource"],
    }
  )

export const evidenceClaimParamsSchema = z.object({
  evidenceClaimId: nonBlankStringSchema.openapi({
    example: "eclaim_123",
    param: {
      in: "path",
      name: "evidenceClaimId",
    },
  }),
})

export const evidenceOrganizationQuerySchema = z.object({
  organizationId: nonBlankStringSchema.openapi({
    example: "org_123",
    param: {
      in: "query",
      name: "organizationId",
    },
  }),
})

export const attachEvidenceCitationRequestSchema = z
  .object({
    aiGenerationId: nonBlankStringSchema.nullable().optional().openapi({
      example: "aigen_123",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    quoteHash: nonBlankStringSchema.nullable().optional().openapi({
      example: "sha256:quote",
    }),
    quoteText: nonBlankStringSchema.nullable().optional().openapi({
      example: "Customer data is encrypted at rest.",
    }),
    relation: z.enum(evidenceCitationRelations).openapi({
      example: "supports",
    }),
    source: evidenceCitationSourceSchema,
  })
  .openapi("AttachEvidenceCitationRequest")

export const evidenceCitationListQuerySchema = evidenceOrganizationQuerySchema.extend({
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(1000)
    .optional()
    .openapi({
      example: 100,
      param: {
        in: "query",
        name: "limit",
      },
    }),
})

export const updateEvidenceSupportStatusRequestSchema = z
  .object({
    confidenceScore: confidenceScoreSchema.optional().openapi({
      example: 95,
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    supportStatus: z.enum(evidenceClaimSupportStatuses).openapi({
      example: "supported",
    }),
  })
  .openapi("UpdateEvidenceSupportStatusRequest")

export const evidenceClaimListResponseSchema = z
  .object({
    claims: z.array(evidenceClaimResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("EvidenceClaimListResponse")

export const evidenceCitationListResponseSchema = z
  .object({
    citations: z.array(evidenceCitationResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("EvidenceCitationListResponse")

export type AttachEvidenceCitationRequest = z.infer<typeof attachEvidenceCitationRequestSchema>
export type CreateEvidenceClaimRequest = z.infer<typeof createEvidenceClaimRequestSchema>
export type EvidenceCitationListQuery = z.infer<typeof evidenceCitationListQuerySchema>
export type EvidenceCitationListResponse = z.infer<typeof evidenceCitationListResponseSchema>
export type EvidenceCitationResponse = z.infer<typeof evidenceCitationResponseSchema>
export type EvidenceClaimBundleResponse = z.infer<typeof evidenceClaimBundleResponseSchema>
export type EvidenceClaimListQuery = z.infer<typeof evidenceClaimListQuerySchema>
export type EvidenceClaimListResponse = z.infer<typeof evidenceClaimListResponseSchema>
export type EvidenceClaimResponse = z.infer<typeof evidenceClaimResponseSchema>
export type EvidenceOrganizationQuery = z.infer<typeof evidenceOrganizationQuerySchema>
export type UpdateEvidenceSupportStatusRequest = z.infer<
  typeof updateEvidenceSupportStatusRequestSchema
>
