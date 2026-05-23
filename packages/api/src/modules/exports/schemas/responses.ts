import { z } from "@hono/zod-openapi"
import { exportArtifactFormats, exportArtifactStatuses } from "@repo/exports"

import { exportSourceResourceSchema, metadataSchema } from "./shared.js"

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

export const exportListResponseSchema = z
  .object({
    exports: z.array(exportArtifactResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ExportListResponse")

export type ExportArtifactResponse = z.infer<typeof exportArtifactResponseSchema>
export type ExportListResponse = z.infer<typeof exportListResponseSchema>
