import { z } from "@hono/zod-openapi"
import {
  connectorConnectionHealthStatusValues,
  connectorConnectionStatusValues,
  connectorCredentialRefTypeValues,
  connectorProviderIdValues,
} from "@repo/connectors"

import {
  connectorJsonObjectSchema,
  type connectorOrganizationQuerySchema,
  nonBlankStringSchema,
} from "./shared.js"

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

export const checkConnectorConnectionHealthRequestSchema = z
  .object({
    organizationId: nonBlankStringSchema.openapi({
      example: "org_123",
    }),
  })
  .openapi("CheckConnectorConnectionHealthRequest")

export const connectorConnectionListResponseSchema = z
  .object({
    connections: z.array(connectorConnectionResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ConnectorConnectionListResponse")

export type CheckConnectorConnectionHealthRequest = z.infer<
  typeof checkConnectorConnectionHealthRequestSchema
>
export type ConnectorConnectionListQuery = z.infer<typeof connectorConnectionListQuerySchema>
export type ConnectorConnectionListResponse = z.infer<typeof connectorConnectionListResponseSchema>
export type ConnectorConnectionResponse = z.infer<typeof connectorConnectionResponseSchema>
export type ConnectorOrganizationQuery = z.infer<typeof connectorOrganizationQuerySchema>
export type CreateConnectorConnectionRequest = z.infer<
  typeof createConnectorConnectionRequestSchema
>
