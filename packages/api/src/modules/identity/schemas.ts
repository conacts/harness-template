import { z } from "@hono/zod-openapi"

export const apiPermissionSetSchema = z
  .record(z.string(), z.array(z.string()))
  .openapi("ApiPermissionSet", {
    example: {
      member: ["read"],
      organization: ["read"],
    },
  })

export const apiActorContextResponseSchema = z
  .object({
    actorType: z.literal("api_key").openapi({
      example: "api_key",
    }),
    apiKeyId: z.string().openapi({
      example: "api-key-id",
    }),
    configId: z.string().openapi({
      example: "org_test",
    }),
    environment: z.enum(["live", "test", "dev", "internal"]).openapi({
      example: "test",
    }),
    organizationId: z.string().nullable().openapi({
      example: "organization-id",
    }),
    permissions: apiPermissionSetSchema,
  })
  .openapi("ApiActorContextResponse")

export const identityResourceSchema = z
  .enum([
    "user",
    "account",
    "session",
    "verification",
    "organization",
    "member",
    "invitation",
    "apikey",
  ])
  .openapi("IdentityResource")

export const identityOverviewResponseSchema = z
  .object({
    authBasePath: z.string().openapi({
      example: "/api/auth",
    }),
    module: z.literal("identity").openapi({
      example: "identity",
    }),
    provider: z.literal("better-auth").openapi({
      example: "better-auth",
    }),
    resources: z.array(identityResourceSchema).openapi({
      example: ["user", "organization", "member", "apikey"],
    }),
  })
  .openapi("IdentityOverviewResponse")
