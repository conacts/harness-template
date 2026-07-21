import { z } from "@hono/zod-openapi"
import {
  connectorExternalArtifactKindValues,
  connectorExternalArtifactStatusValues,
  connectorProviderIdValues,
} from "@repo/connectors"

import {
  documentStorageObjectResponseSchema,
  documentVersionResponseSchema,
} from "../../documents/schemas.js"
import { errorResponseSchema } from "../../../schemas.js"

import { connectorJsonObjectSchema, nonBlankStringSchema } from "./shared.js"

export const connectorExternalArtifactResponseSchema = z
  .object({
    byteSize: z.number().int().nonnegative().openapi({
      example: 512,
    }),
    checksumSha256: z.string().nullable().openapi({
      example: "sha256:fixture",
    }),
    connectionId: z.string().openapi({
      example: "conn_123",
    }),
    contentType: z.string().openapi({
      example: "text/markdown",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    errorCode: z.string().nullable().openapi({
      example: null,
    }),
    errorMessage: z.string().nullable().openapi({
      example: null,
    }),
    externalResourceId: z.string().openapi({
      example: "connres_123",
    }),
    fetchedAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    id: z.string().openapi({
      example: "connart_123",
    }),
    kind: z.enum(connectorExternalArtifactKindValues).openapi({
      example: "source",
    }),
    metadata: connectorJsonObjectSchema.nullable(),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    originalFilename: z.string().nullable().openapi({
      example: "Security Policy.md",
    }),
    providerId: z.enum(connectorProviderIdValues).openapi({
      example: "mock",
    }),
    providerVersion: z.string().nullable().openapi({
      example: "rev_001",
    }),
    status: z.enum(connectorExternalArtifactStatusValues).openapi({
      example: "available",
    }),
    syncJobId: z.string().nullable().openapi({
      example: "connsync_123",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
  })
  .openapi("ConnectorExternalArtifact")

export const fetchConnectorArtifactRequestSchema = z
  .object({
    kind: z.enum(connectorExternalArtifactKindValues).optional().openapi({
      example: "source",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    syncJobId: nonBlankStringSchema.nullable().optional().openapi({
      example: "connsync_123",
    }),
  })
  .openapi("FetchConnectorArtifactRequest")

export const materializeConnectorArtifactRequestSchema = z
  .object({
    documentId: nonBlankStringSchema.openapi({
      example: "doc_123",
    }),
    kind: z.enum(connectorExternalArtifactKindValues).optional().openapi({
      example: "source",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    syncJobId: nonBlankStringSchema.nullable().optional().openapi({
      example: "connsync_123",
    }),
  })
  .openapi("MaterializeConnectorArtifactRequest")

export const fetchConnectorArtifactResponseSchema = z
  .object({
    artifact: connectorExternalArtifactResponseSchema,
    contentBase64: z.string().nullable().openapi({
      example: null,
    }),
    contentText: z.string().nullable().openapi({
      example: "# Security Policy\n\nAll customer data is encrypted.",
    }),
  })
  .openapi("FetchConnectorArtifactResponse")

export const materializeConnectorArtifactResponseSchema = z
  .object({
    artifact: connectorExternalArtifactResponseSchema,
    documentVersion: documentVersionResponseSchema,
    storageObject: documentStorageObjectResponseSchema,
  })
  .openapi("MaterializeConnectorArtifactResponse")

export const connectorMaterializationErrorDetailsSchema = z
  .object({
    storageObjectId: z.string().openapi({
      description:
        "The reserved storage object that must be reconciled before retrying the materialization.",
      example: "obj_123",
    }),
  })
  .openapi("ConnectorMaterializationErrorDetails")

const connectorMaterializationRecoveryErrorSchema = z.object({
  code: z
    .enum([
      "CONNECTOR_MATERIALIZATION_FAILED",
      "CONNECTOR_MATERIALIZATION_FORBIDDEN",
      "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND",
    ])
    .openapi({
      example: "CONNECTOR_MATERIALIZATION_FAILED",
    }),
  details: connectorMaterializationErrorDetailsSchema,
  error: z.string().openapi({
    example: "Connector materialization failed: uploadStorageObject.",
  }),
})

export const connectorMaterializationErrorResponseSchema = z
  .union([errorResponseSchema, connectorMaterializationRecoveryErrorSchema])
  .openapi("ConnectorMaterializationErrorResponse")

export type ConnectorExternalArtifactResponse = z.infer<
  typeof connectorExternalArtifactResponseSchema
>
export type FetchConnectorArtifactRequest = z.infer<typeof fetchConnectorArtifactRequestSchema>
export type FetchConnectorArtifactResponse = z.infer<typeof fetchConnectorArtifactResponseSchema>
export type MaterializeConnectorArtifactRequest = z.infer<
  typeof materializeConnectorArtifactRequestSchema
>
export type MaterializeConnectorArtifactResponse = z.infer<
  typeof materializeConnectorArtifactResponseSchema
>
