import { z } from "@hono/zod-openapi"
import { exportArtifactFormats, exportArtifactStatuses } from "@repo/exports"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const metadataSchema = z.record(z.string(), z.unknown()).openapi({
  example: {
    source: "journey",
  },
})

export const exportSourceResourceSchema = z
  .object({
    id: nonBlankStringSchema.openapi({
      example: "eclaim_123",
    }),
    type: nonBlankStringSchema.openapi({
      example: "evidence_claim",
    }),
  })
  .openapi("ExportSourceResource")

const exportBaseRequestSchema = z.object({
  createdByUserId: nonBlankStringSchema.nullable().optional().openapi({
    example: "user_123",
  }),
  fileName: nonBlankStringSchema.optional().openapi({
    example: "evidence-packet.md",
  }),
  metadataJson: metadataSchema.nullable().optional(),
  organizationId: nonBlankStringSchema.openapi({
    example: "org_123",
  }),
  sourceResource: exportSourceResourceSchema,
  title: nonBlankStringSchema.openapi({
    example: "Evidence Packet",
  }),
  workspaceId: nonBlankStringSchema.nullable().optional().openapi({
    example: "workspace_123",
  }),
})

const markdownExportInputSchema = z
  .object({
    body: nonBlankStringSchema.openapi({
      example: "## Summary\n\nThe control is supported by cited evidence.",
    }),
    title: nonBlankStringSchema.nullable().optional().openapi({
      example: "Evidence Packet",
    }),
  })
  .openapi("MarkdownExportInput")

const createJsonExportRequestSchema = exportBaseRequestSchema.extend({
  format: z.literal("json").openapi({
    example: "json",
  }),
  input: z.unknown().openapi({
    example: {
      claims: [
        {
          id: "eclaim_123",
          supportStatus: "supported",
        },
      ],
    },
  }),
})

const createMarkdownExportRequestSchema = exportBaseRequestSchema.extend({
  format: z.literal("markdown").openapi({
    example: "markdown",
  }),
  input: markdownExportInputSchema,
})

export const createExportRequestSchema = z
  .discriminatedUnion("format", [createJsonExportRequestSchema, createMarkdownExportRequestSchema])
  .openapi("CreateExportRequest")

export const exportArtifactResponseSchema = z
  .object({
    byteSize: z.number().int().nonnegative().nullable().openapi({
      example: 4096,
    }),
    checksumSha256: z.string().nullable().openapi({
      example: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-23T00:00:00.000Z",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-23T00:00:00.000Z",
    }),
    createdByUserId: z.string().nullable().openapi({
      example: "user_123",
    }),
    errorCode: z.string().nullable().openapi({
      example: null,
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    failedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    fileName: z.string().openapi({
      example: "evidence-packet.md",
    }),
    format: z.enum(exportArtifactFormats).openapi({
      example: "markdown",
    }),
    id: z.string().openapi({
      example: "export_123",
    }),
    metadataJson: metadataSchema.nullable(),
    mimeType: z.string().openapi({
      example: "text/markdown",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    sourceResource: exportSourceResourceSchema,
    status: z.enum(exportArtifactStatuses).openapi({
      example: "completed",
    }),
    storageObjectId: z.string().nullable().openapi({
      example: "obj_123",
    }),
    title: z.string().openapi({
      example: "Evidence Packet",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-23T00:00:00.000Z",
    }),
    workspaceId: z.string().nullable().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("ExportArtifact")

export const exportListQuerySchema = z.object({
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
  workspaceId: nonBlankStringSchema.optional().openapi({
    example: "workspace_123",
    param: {
      in: "query",
      name: "workspaceId",
    },
  }),
})

export const exportListResponseSchema = z
  .object({
    exports: z.array(exportArtifactResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ExportListResponse")

export const exportParamsSchema = z.object({
  exportId: nonBlankStringSchema.openapi({
    example: "export_123",
    param: {
      in: "path",
      name: "exportId",
    },
  }),
})

export const exportOrganizationQuerySchema = z.object({
  organizationId: nonBlankStringSchema.openapi({
    example: "org_123",
    param: {
      in: "query",
      name: "organizationId",
    },
  }),
})

export const completeExportRequestSchema = z
  .object({
    byteSize: z.number().int().nonnegative().openapi({
      example: 4096,
    }),
    checksumSha256: nonBlankStringSchema.openapi({
      example: "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a",
    }),
    completedAt: z.iso.datetime().optional().openapi({
      example: "2026-05-23T00:00:00.000Z",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    storageObjectId: nonBlankStringSchema.openapi({
      example: "obj_123",
    }),
  })
  .openapi("CompleteExportRequest")

export const failExportRequestSchema = z
  .object({
    errorCode: nonBlankStringSchema.nullable().optional().openapi({
      example: "EXPORT_RENDER_FAILED",
    }),
    errorMessage: nonBlankStringSchema.openapi({
      example: "Export rendering failed.",
    }),
    failedAt: z.iso.datetime().optional().openapi({
      example: "2026-05-23T00:00:00.000Z",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("FailExportRequest")

export type CompleteExportRequest = z.infer<typeof completeExportRequestSchema>
export type CreateExportRequest = z.infer<typeof createExportRequestSchema>
export type ExportArtifactResponse = z.infer<typeof exportArtifactResponseSchema>
export type ExportListQuery = z.infer<typeof exportListQuerySchema>
export type ExportListResponse = z.infer<typeof exportListResponseSchema>
export type ExportOrganizationQuery = z.infer<typeof exportOrganizationQuerySchema>
export type FailExportRequest = z.infer<typeof failExportRequestSchema>
