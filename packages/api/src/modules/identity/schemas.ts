import { z } from "@hono/zod-openapi"

import { identityResources } from "./service.js"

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

export const sessionActorContextQuerySchema = z.object({
  organizationId: z
    .string()
    .min(1)
    .optional()
    .openapi({
      description: "Require the session's active organization to match this organization id.",
      example: "organization-id",
      param: {
        in: "query",
        name: "organizationId",
      },
    }),
})

export const sessionActorContextResponseSchema = z
  .object({
    actorType: z.literal("user").openapi({
      example: "user",
    }),
    membership: z.object({
      id: z.string().openapi({
        example: "member-id",
      }),
      role: z.string().openapi({
        example: "member",
      }),
    }),
    organizationId: z.string().openapi({
      example: "organization-id",
    }),
    permissions: apiPermissionSetSchema,
    userId: z.string().openapi({
      example: "user-id",
    }),
  })
  .openapi("SessionActorContextResponse")

export const applicationOrganizationContextSchema = z.object({
  id: z.string(),
  logo: z.string().nullable(),
  name: z.string(),
  slug: z.string(),
})

export const applicationUserContextSchema = z.object({
  email: z.email(),
  id: z.string(),
  image: z.string().nullable(),
  name: z.string(),
})

export const applicationSessionContextResponseSchema = z
  .object({
    actor: z.object(sessionActorContextResponseSchema.shape).nullable(),
    activeOrganization: applicationOrganizationContextSchema.nullable(),
    organizations: z.array(applicationOrganizationContextSchema),
    user: applicationUserContextSchema,
  })
  .openapi("ApplicationSessionContextResponse")

export const identityResourceSchema = z.enum(identityResources).openapi("IdentityResource")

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
