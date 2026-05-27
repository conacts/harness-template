import { z } from "@hono/zod-openapi"
import { connectorExternalResourceStatusValues, connectorProviderIdValues } from "@repo/connectors"

import { connectorJsonObjectSchema, nonBlankStringSchema } from "./shared.js"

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

export const connectorExternalResourceParamsSchema = z.object({
  externalResourceId: nonBlankStringSchema.openapi({
    example: "connres_123",
    param: {
      in: "path",
      name: "externalResourceId",
    },
  }),
})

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

export const connectorExternalResourceListResponseSchema = z
  .object({
    resources: z.array(connectorExternalResourceResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 2,
    }),
  })
  .openapi("ConnectorExternalResourceListResponse")

export type ConnectorExternalResourceListQuery = z.infer<
  typeof connectorExternalResourceListQuerySchema
>
export type ConnectorExternalResourceListResponse = z.infer<
  typeof connectorExternalResourceListResponseSchema
>
export type ConnectorExternalResourceResponse = z.infer<
  typeof connectorExternalResourceResponseSchema
>
