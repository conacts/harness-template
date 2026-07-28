import { z } from "@hono/zod-openapi"

import { exportSourceResourceSchema, metadataSchema, nonBlankStringSchema } from "./shared.js"

type JsonExportInput =
  | null
  | boolean
  | number
  | string
  | readonly JsonExportInput[]
  | { readonly [key: string]: JsonExportInput }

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

const jsonExportInputSchema: z.ZodType<JsonExportInput> = z
  .any()
  .superRefine((value, context) => {
    if (!isJsonExportInput(value)) {
      context.addIssue({
        code: "custom",
        message: "JSON export input must be a finite JSON value.",
      })
    }
  })
  .openapi("JsonExportInput", {
    example: {
      claims: [
        {
          id: "eclaim_123",
          supportStatus: "supported",
        },
      ],
    },
    oneOf: [
      { type: "boolean" },
      { type: "number" },
      { type: "string" },
      {
        items: { $ref: "#/components/schemas/JsonExportInput" },
        type: "array",
      },
      {
        additionalProperties: { $ref: "#/components/schemas/JsonExportInput" },
        type: "object",
      },
    ],
  })

const createJsonExportRequestSchema = exportBaseRequestSchema.extend({
  format: z.literal("json").openapi({
    example: "json",
  }),
  input: jsonExportInputSchema,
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
export type ExportListQuery = z.infer<typeof exportListQuerySchema>
export type ExportOrganizationQuery = z.infer<typeof exportOrganizationQuerySchema>
export type FailExportRequest = z.infer<typeof failExportRequestSchema>

function isJsonExportInput(value: unknown): value is JsonExportInput {
  if (value === null) {
    return true
  }

  if (typeof value === "boolean" || typeof value === "string") {
    return true
  }

  if (typeof value === "number") {
    return Number.isFinite(value)
  }

  if (Array.isArray(value)) {
    return value.every(isJsonExportInput)
  }

  if (typeof value !== "object") {
    return false
  }

  const prototype = Reflect.getPrototypeOf(value)

  if (prototype !== Object.prototype && prototype !== null) {
    return false
  }

  return Object.values(value).every(isJsonExportInput)
}
