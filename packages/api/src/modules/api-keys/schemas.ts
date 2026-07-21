import { z } from "@hono/zod-openapi"
import { apiKeyConstraints } from "@repo/auth/api-key-policy"

const organizationApiKeyPermissionSetSchema = z.record(z.string(), z.array(z.string()))

export const organizationApiKeyResponseSchema = z
  .object({
    configId: z.enum(["org_live", "org_test"]),
    createdAt: z.iso.datetime(),
    enabled: z.boolean(),
    expiresAt: z.iso.datetime().nullable(),
    id: z.string(),
    lastRequest: z.iso.datetime().nullable(),
    name: z.string().nullable(),
    permissions: organizationApiKeyPermissionSetSchema.nullable(),
    prefix: z.string().nullable(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("OrganizationApiKeyResponse")

export const createdOrganizationApiKeyResponseSchema = organizationApiKeyResponseSchema
  .extend({ key: z.string() })
  .openapi("CreatedOrganizationApiKeyResponse")

export const organizationApiKeyListResponseSchema = z
  .object({
    apiKeys: z.array(organizationApiKeyResponseSchema),
    total: z.number().int().nonnegative(),
  })
  .openapi("OrganizationApiKeyListResponse")

export const createOrganizationApiKeyRequestSchema = z
  .object({
    configId: z.enum(["org_live", "org_test"]),
    expiresIn: z
      .number()
      .int()
      .min(apiKeyConstraints.expiration.minimumSeconds)
      .max(apiKeyConstraints.expiration.maximumSeconds),
    name: z
      .string()
      .trim()
      .min(apiKeyConstraints.name.minimumLength)
      .max(apiKeyConstraints.name.maximumLength),
    permissions: organizationApiKeyPermissionSetSchema,
  })
  .openapi("CreateOrganizationApiKeyRequest")

export const organizationApiKeyParamsSchema = z.object({
  keyId: z
    .string()
    .min(1)
    .openapi({ param: { in: "path", name: "keyId" } }),
})

export type CreateOrganizationApiKeyRequest = z.infer<typeof createOrganizationApiKeyRequestSchema>
export type OrganizationApiKeyResponse = z.infer<typeof organizationApiKeyResponseSchema>
export type CreatedOrganizationApiKeyResponse = z.infer<
  typeof createdOrganizationApiKeyResponseSchema
>
export type OrganizationApiKeyListResponse = z.infer<typeof organizationApiKeyListResponseSchema>
