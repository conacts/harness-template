import { z } from "@hono/zod-openapi"

export const nonBlankStringSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim().length > 0, {
    message: "Expected a non-empty string.",
  })

export const connectorJsonObjectSchema = z.record(z.string(), z.unknown()).openapi({
  example: {
    fixtureVersion: "mock-fixture-v1",
  },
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
