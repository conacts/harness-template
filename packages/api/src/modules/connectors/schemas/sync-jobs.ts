import { z } from "@hono/zod-openapi"
import {
  connectorProviderIdValues,
  connectorSyncJobStatusValues,
  connectorSyncModeValues,
} from "@repo/connectors"

import { connectorJsonObjectSchema, nonBlankStringSchema } from "./shared.js"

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

export type ConnectorSyncJobResponse = z.infer<typeof connectorSyncJobResponseSchema>
export type StartConnectorSyncRequest = z.infer<typeof startConnectorSyncRequestSchema>
