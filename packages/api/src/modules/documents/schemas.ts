import { z } from "@hono/zod-openapi"
import {
  documentParseRunStatuses,
  documentSourceSpanKinds,
  documentSourceTypes,
  documentStatuses,
  documentVersionStatuses,
  uploadedTextContentTypes,
} from "@repo/documents"
import { STORAGE_OBJECT_STATUSES } from "@repo/storage"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const uploadedTextContentTypeSchema = z.enum(uploadedTextContentTypes).openapi({
  description: "Text-family content type supported by uploaded document parsing.",
  example: "text/plain",
})

export const documentResponseSchema = z
  .object({
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdByUserId: z.string().nullable().openapi({
      example: "user_123",
    }),
    description: z.string().nullable().openapi({
      example: "Security policy source text.",
    }),
    id: z.string().openapi({
      example: "doc_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    sourceType: z.enum(documentSourceTypes).openapi({
      example: "pasted_text",
    }),
    status: z.enum(documentStatuses).openapi({
      example: "active",
    }),
    title: z.string().openapi({
      example: "Security Policy",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
  })
  .openapi("Document")

export const documentVersionResponseSchema = z
  .object({
    byteSize: z.number().int().nonnegative().openapi({
      example: 1024,
    }),
    checksumSha256: z.string().nullable().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    contentType: z.string().openapi({
      example: "text/plain",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    documentId: z.string().openapi({
      example: "doc_123",
    }),
    id: z.string().openapi({
      example: "docver_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    originalFilename: z.string().nullable().openapi({
      example: "security-policy.txt",
    }),
    sourceType: z.enum(documentSourceTypes).openapi({
      example: "pasted_text",
    }),
    status: z.enum(documentVersionStatuses).openapi({
      example: "available",
    }),
    storageObjectId: z.string().nullable().openapi({
      example: null,
    }),
    versionNumber: z.number().int().positive().openapi({
      example: 1,
    }),
  })
  .openapi("DocumentVersion")

export const documentParseRunResponseSchema = z
  .object({
    chunkCount: z.number().int().nonnegative().openapi({
      example: 2,
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    documentId: z.string().openapi({
      example: "doc_123",
    }),
    documentVersionId: z.string().openapi({
      example: "docver_123",
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    failedAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    id: z.string().openapi({
      example: "docparse_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    parserType: z.string().openapi({
      example: "plain_text",
    }),
    startedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    status: z.enum(documentParseRunStatuses).openapi({
      example: "completed",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
  })
  .openapi("DocumentParseRun")

export const documentChunkResponseSchema = z
  .object({
    chunkIndex: z.number().int().nonnegative().openapi({
      example: 0,
    }),
    contentHash: z.string().nullable().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    contentText: z.string().openapi({
      example: "This is the first parsed chunk.",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    documentId: z.string().openapi({
      example: "doc_123",
    }),
    documentParseRunId: z.string().openapi({
      example: "docparse_123",
    }),
    documentVersionId: z.string().openapi({
      example: "docver_123",
    }),
    id: z.string().openapi({
      example: "docchunk_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    tokenCount: z.number().int().nonnegative().nullable().openapi({
      example: 8,
    }),
  })
  .openapi("DocumentChunk")

export const documentSourceSpanResponseSchema = z
  .object({
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    documentChunkId: z.string().openapi({
      example: "docchunk_123",
    }),
    documentId: z.string().openapi({
      example: "doc_123",
    }),
    documentVersionId: z.string().openapi({
      example: "docver_123",
    }),
    endOffset: z.number().int().nonnegative().nullable().openapi({
      example: 42,
    }),
    id: z.string().openapi({
      example: "docspan_123",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    pageNumber: z.number().int().positive().nullable().openapi({
      example: null,
    }),
    spanKind: z.enum(documentSourceSpanKinds).openapi({
      example: "text_offset",
    }),
    startOffset: z.number().int().nonnegative().nullable().openapi({
      example: 0,
    }),
  })
  .openapi("DocumentSourceSpan")

export const documentStorageObjectResponseSchema = z
  .object({
    byteSize: z.number().int().nonnegative().openapi({
      example: 1024,
    }),
    checksumSha256: z.string().nullable().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    contentType: z.string().openapi({
      example: "text/plain",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "obj_123",
    }),
    objectKey: z.string().openapi({
      example: "orgs/org_123/documents/obj_123/security-policy.txt",
    }),
    organizationId: z.string().nullable().openapi({
      example: "org_123",
    }),
    originalFilename: z.string().nullable().openapi({
      example: "security-policy.txt",
    }),
    status: z.enum(STORAGE_OBJECT_STATUSES).openapi({
      example: "available",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-21T00:00:00.000Z",
    }),
  })
  .openapi("DocumentStorageObject")

export const createDocumentRequestSchema = z
  .object({
    description: nonBlankStringSchema.nullable().optional().openapi({
      example: "Pasted policy text.",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    title: nonBlankStringSchema.openapi({
      example: "Security Policy",
    }),
  })
  .openapi("CreateDocumentRequest")

export const createTextDocumentVersionRequestSchema = z
  .object({
    contentText: nonBlankStringSchema.openapi({
      example: "This is a pasted text document.",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    originalFilename: nonBlankStringSchema.nullable().optional().openapi({
      example: "policy.txt",
    }),
  })
  .openapi("CreateTextDocumentVersionRequest")

export const reserveTextDocumentUploadRequestSchema = z
  .object({
    byteSize: z.number().int().nonnegative().openapi({
      example: 1024,
    }),
    checksumSha256: nonBlankStringSchema.nullable().optional().openapi({
      example: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    }),
    contentType: uploadedTextContentTypeSchema.optional(),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    originalFilename: nonBlankStringSchema.nullable().optional().openapi({
      example: "policy.txt",
    }),
  })
  .openapi("ReserveTextDocumentUploadRequest")

export const createUploadedTextDocumentVersionRequestSchema = z
  .object({
    contentText: nonBlankStringSchema.openapi({
      example: "This is uploaded text content.",
    }),
    contentType: uploadedTextContentTypeSchema.optional(),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    originalFilename: nonBlankStringSchema.nullable().optional().openapi({
      example: "policy.txt",
    }),
  })
  .openapi("CreateUploadedTextDocumentVersionRequest")

export const finalizeUploadedTextDocumentVersionRequestSchema = z
  .object({
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    storageObjectId: nonBlankStringSchema.openapi({
      example: "obj_123",
    }),
  })
  .openapi("FinalizeUploadedTextDocumentVersionRequest")

export const parseTextDocumentVersionRequestSchema = z
  .object({
    contentText: nonBlankStringSchema.openapi({
      example: "This is a pasted text document.",
    }),
    maxChunkCharacters: z.number().int().positive().optional().openapi({
      example: 2000,
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("ParseTextDocumentVersionRequest")

export const parseUploadedTextDocumentVersionRequestSchema = z
  .object({
    maxChunkCharacters: z.number().int().positive().optional().openapi({
      example: 2000,
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("ParseUploadedTextDocumentVersionRequest")

export const parseStorageBackedTextDocumentVersionRequestSchema = z
  .object({
    maxChunkCharacters: z.number().int().positive().optional().openapi({
      example: 2000,
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("ParseStorageBackedTextDocumentVersionRequest")

export const documentParamsSchema = z.object({
  documentId: nonBlankStringSchema.openapi({
    example: "doc_123",
    param: {
      in: "path",
      name: "documentId",
    },
  }),
})

export const documentVersionParamsSchema = z.object({
  documentVersionId: nonBlankStringSchema.openapi({
    example: "docver_123",
    param: {
      in: "path",
      name: "documentVersionId",
    },
  }),
})

export const documentChunkListQuerySchema = z.object({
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
  organizationId: nonBlankStringSchema.openapi({
    example: "org_123",
    param: {
      in: "query",
      name: "organizationId",
    },
  }),
})

export const parseTextDocumentVersionResponseSchema = z
  .object({
    chunks: z.array(documentChunkResponseSchema),
    parseRun: documentParseRunResponseSchema,
    sourceSpans: z.array(documentSourceSpanResponseSchema),
  })
  .openapi("ParseTextDocumentVersionResponse")

export const reserveTextDocumentUploadResponseSchema = z
  .object({
    storageObject: documentStorageObjectResponseSchema,
  })
  .openapi("ReserveTextDocumentUploadResponse")

export const uploadedTextDocumentVersionResponseSchema = z
  .object({
    storageObject: documentStorageObjectResponseSchema,
    version: documentVersionResponseSchema,
  })
  .openapi("UploadedTextDocumentVersionResponse")

export const documentChunkListResponseSchema = z
  .object({
    chunks: z.array(documentChunkResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("DocumentChunkListResponse")

export type CreateDocumentRequest = z.infer<typeof createDocumentRequestSchema>
export type CreateTextDocumentVersionRequest = z.infer<
  typeof createTextDocumentVersionRequestSchema
>
export type CreateUploadedTextDocumentVersionRequest = z.infer<
  typeof createUploadedTextDocumentVersionRequestSchema
>
export type DocumentChunkListQuery = z.infer<typeof documentChunkListQuerySchema>
export type DocumentChunkListResponse = z.infer<typeof documentChunkListResponseSchema>
export type DocumentChunkResponse = z.infer<typeof documentChunkResponseSchema>
export type DocumentParseRunResponse = z.infer<typeof documentParseRunResponseSchema>
export type DocumentResponse = z.infer<typeof documentResponseSchema>
export type DocumentSourceSpanResponse = z.infer<typeof documentSourceSpanResponseSchema>
export type DocumentStorageObjectResponse = z.infer<typeof documentStorageObjectResponseSchema>
export type DocumentVersionResponse = z.infer<typeof documentVersionResponseSchema>
export type FinalizeUploadedTextDocumentVersionRequest = z.infer<
  typeof finalizeUploadedTextDocumentVersionRequestSchema
>
export type ParseTextDocumentVersionRequest = z.infer<typeof parseTextDocumentVersionRequestSchema>
export type ParseUploadedTextDocumentVersionRequest = z.infer<
  typeof parseUploadedTextDocumentVersionRequestSchema
>
export type ParseStorageBackedTextDocumentVersionRequest = z.infer<
  typeof parseStorageBackedTextDocumentVersionRequestSchema
>
export type ParseTextDocumentVersionResponse = z.infer<
  typeof parseTextDocumentVersionResponseSchema
>
export type ReserveTextDocumentUploadRequest = z.infer<
  typeof reserveTextDocumentUploadRequestSchema
>
export type ReserveTextDocumentUploadResponse = z.infer<
  typeof reserveTextDocumentUploadResponseSchema
>
export type UploadedTextDocumentVersionResponse = z.infer<
  typeof uploadedTextDocumentVersionResponseSchema
>
