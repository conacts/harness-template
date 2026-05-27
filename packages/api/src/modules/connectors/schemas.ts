import { z } from "@hono/zod-openapi"
import {
  connectorConnectionHealthStatusValues,
  connectorConnectionStatusValues,
  connectorCredentialRefTypeValues,
  connectorExternalArtifactKindValues,
  connectorExternalArtifactStatusValues,
  connectorExternalResourceStatusValues,
  connectorProviderIdValues,
  connectorSyncJobStatusValues,
  connectorSyncModeValues,
} from "@repo/connectors"

import {
  documentStorageObjectResponseSchema,
  documentVersionResponseSchema,
} from "../documents/schemas.js"

const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

const connectorJsonObjectSchema = z.record(z.string(), z.unknown()).openapi({
  example: {
    fixtureVersion: "mock-fixture-v1",
  },
})

export const connectorCredentialRefSchema = z
  .object({
    id: nonBlankStringSchema.openapi({
      example: "mock_fixture",
    }),
    type: z.enum(connectorCredentialRefTypeValues).openapi({
      example: "test_fixture",
    }),
  })
  .openapi("ConnectorCredentialRef")

export const connectorConnectionResponseSchema = z
  .object({
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    createdByUserId: z.string().nullable().openapi({
      example: "user_123",
    }),
    credentialRef: connectorCredentialRefSchema,
    displayName: z.string().openapi({
      example: "Security Drive",
    }),
    externalAccountId: z.string().nullable().openapi({
      example: "mock_account",
    }),
    healthMessage: z.string().nullable().openapi({
      example: "Mock connector fixture provider is reachable.",
    }),
    healthStatus: z.enum(connectorConnectionHealthStatusValues).openapi({
      example: "healthy",
    }),
    id: z.string().openapi({
      example: "conn_123",
    }),
    lastHealthCheckedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    metadata: connectorJsonObjectSchema.nullable(),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    providerId: z.enum(connectorProviderIdValues).openapi({
      example: "mock",
    }),
    status: z.enum(connectorConnectionStatusValues).openapi({
      example: "active",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
  })
  .openapi("ConnectorConnection")

export const connectorSyncJobResponseSchema = z
  .object({
    artifactCount: z.number().int().nonnegative().openapi({
      example: 0,
    }),
    canceledAt: z.iso.datetime().nullable().openapi({
      example: null,
    }),
    completedAt: z.iso.datetime().nullable().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    connectionId: z.string().openapi({
      example: "conn_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    cursorKey: z.string().nullable().openapi({
      example: "mock_fixture_cursor",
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
    id: z.string().openapi({
      example: "connsync_123",
    }),
    metadata: connectorJsonObjectSchema.nullable(),
    mode: z.enum(connectorSyncModeValues).openapi({
      example: "incremental",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    providerId: z.enum(connectorProviderIdValues).openapi({
      example: "mock",
    }),
    resourceCount: z.number().int().nonnegative().openapi({
      example: 2,
    }),
    startedAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    status: z.enum(connectorSyncJobStatusValues).openapi({
      example: "completed",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
  })
  .openapi("ConnectorSyncJob")

export const connectorExternalResourceResponseSchema = z
  .object({
    byteSize: z.number().int().nonnegative().nullable().openapi({
      example: 512,
    }),
    checksumSha256: z.string().nullable().openapi({
      example: "sha256:fixture",
    }),
    connectionId: z.string().openapi({
      example: "conn_123",
    }),
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    displayName: z.string().openapi({
      example: "Security Policy.md",
    }),
    id: z.string().openapi({
      example: "connres_123",
    }),
    lastSeenAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    metadata: connectorJsonObjectSchema.nullable(),
    mimeType: z.string().nullable().openapi({
      example: "text/markdown",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    parentProviderResourceId: z.string().nullable().openapi({
      example: null,
    }),
    providerId: z.enum(connectorProviderIdValues).openapi({
      example: "mock",
    }),
    providerModifiedAt: z.iso.datetime().nullable().openapi({
      example: "2026-01-15T12:00:00.000Z",
    }),
    providerResourceId: z.string().openapi({
      example: "mock_file_security_policy",
    }),
    providerVersion: z.string().nullable().openapi({
      example: "rev_001",
    }),
    resourceType: z.string().openapi({
      example: "file",
    }),
    status: z.enum(connectorExternalResourceStatusValues).openapi({
      example: "active",
    }),
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-26T00:00:00.000Z",
    }),
    webUrl: z.string().nullable().openapi({
      example: "https://mock.connectors.local/resources/mock_file_security_policy",
    }),
  })
  .openapi("ConnectorExternalResource")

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

export const createConnectorConnectionRequestSchema = z
  .object({
    credentialRef: connectorCredentialRefSchema,
    displayName: nonBlankStringSchema.openapi({
      example: "Security Drive",
    }),
    externalAccountId: nonBlankStringSchema.nullable().optional().openapi({
      example: "mock_account",
    }),
    metadata: connectorJsonObjectSchema.nullable().optional(),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
    providerId: z.enum(connectorProviderIdValues).openapi({
      example: "mock",
    }),
  })
  .openapi("CreateConnectorConnectionRequest")

export const connectorConnectionListQuerySchema = z.object({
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
  providerId: z
    .enum(connectorProviderIdValues)
    .optional()
    .openapi({
      example: "mock",
      param: {
        in: "query",
        name: "providerId",
      },
    }),
  status: z
    .enum(connectorConnectionStatusValues)
    .optional()
    .openapi({
      example: "active",
      param: {
        in: "query",
        name: "status",
      },
    }),
})

export const connectorConnectionParamsSchema = z.object({
  connectionId: nonBlankStringSchema.openapi({
    example: "conn_123",
    param: {
      in: "path",
      name: "connectionId",
    },
  }),
})

export const connectorExternalResourceParamsSchema = z.object({
  externalResourceId: nonBlankStringSchema.openapi({
    example: "connres_123",
    param: {
      in: "path",
      name: "externalResourceId",
    },
  }),
})

export const connectorOrganizationQuerySchema = z.object({
  organizationId: nonBlankStringSchema.openapi({
    example: "org_123",
    param: {
      in: "query",
      name: "organizationId",
    },
  }),
})

export const checkConnectorConnectionHealthRequestSchema = z
  .object({
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("CheckConnectorConnectionHealthRequest")

export const startConnectorSyncRequestSchema = z
  .object({
    cursorKey: nonBlankStringSchema.nullable().optional().openapi({
      example: "mock_fixture_cursor",
    }),
    metadata: connectorJsonObjectSchema.nullable().optional(),
    mode: z.enum(connectorSyncModeValues).openapi({
      example: "incremental",
    }),
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("StartConnectorSyncRequest")

export const connectorExternalResourceListQuerySchema = z.object({
  connectionId: nonBlankStringSchema.optional().openapi({
    example: "conn_123",
    param: {
      in: "query",
      name: "connectionId",
    },
  }),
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
  providerId: z
    .enum(connectorProviderIdValues)
    .optional()
    .openapi({
      example: "mock",
      param: {
        in: "query",
        name: "providerId",
      },
    }),
  status: z
    .enum(connectorExternalResourceStatusValues)
    .optional()
    .openapi({
      example: "active",
      param: {
        in: "query",
        name: "status",
      },
    }),
})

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

export const connectorConnectionListResponseSchema = z
  .object({
    connections: z.array(connectorConnectionResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ConnectorConnectionListResponse")

export const connectorExternalResourceListResponseSchema = z
  .object({
    resources: z.array(connectorExternalResourceResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 2,
    }),
  })
  .openapi("ConnectorExternalResourceListResponse")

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

export type CheckConnectorConnectionHealthRequest = z.infer<
  typeof checkConnectorConnectionHealthRequestSchema
>
export type ConnectorConnectionListQuery = z.infer<typeof connectorConnectionListQuerySchema>
export type ConnectorConnectionListResponse = z.infer<typeof connectorConnectionListResponseSchema>
export type ConnectorConnectionResponse = z.infer<typeof connectorConnectionResponseSchema>
export type ConnectorExternalResourceListQuery = z.infer<
  typeof connectorExternalResourceListQuerySchema
>
export type ConnectorExternalResourceListResponse = z.infer<
  typeof connectorExternalResourceListResponseSchema
>
export type ConnectorExternalResourceResponse = z.infer<
  typeof connectorExternalResourceResponseSchema
>
export type ConnectorExternalArtifactResponse = z.infer<
  typeof connectorExternalArtifactResponseSchema
>
export type ConnectorOrganizationQuery = z.infer<typeof connectorOrganizationQuerySchema>
export type ConnectorSyncJobResponse = z.infer<typeof connectorSyncJobResponseSchema>
export type CreateConnectorConnectionRequest = z.infer<
  typeof createConnectorConnectionRequestSchema
>
export type FetchConnectorArtifactRequest = z.infer<typeof fetchConnectorArtifactRequestSchema>
export type FetchConnectorArtifactResponse = z.infer<typeof fetchConnectorArtifactResponseSchema>
export type MaterializeConnectorArtifactRequest = z.infer<
  typeof materializeConnectorArtifactRequestSchema
>
export type MaterializeConnectorArtifactResponse = z.infer<
  typeof materializeConnectorArtifactResponseSchema
>
export type StartConnectorSyncRequest = z.infer<typeof startConnectorSyncRequestSchema>
