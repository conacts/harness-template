import { z } from "@hono/zod-openapi"
import { apiKeyConstraints, organizationApiKeyGrantVocabulary } from "@repo/auth/api-key-policy"

const organizationApiKeyPermissionSetSchema = z.record(z.string(), z.array(z.string()))
const organizationApiKeyGrantSchema = z
  .strictObject({
    member: z.array(z.enum(organizationApiKeyGrantVocabulary.member)).min(1).optional(),
    organization: z.array(z.enum(organizationApiKeyGrantVocabulary.organization)).min(1).optional(),
    workspace: z.array(z.enum(organizationApiKeyGrantVocabulary.workspace)).min(1).optional(),
  })
  .refine((permissions) => Object.keys(permissions).length > 0, {
    message: "Select at least one permission.",
  })
const organizationApiKeyExpirySchema = z
  .number()
  .int()
  .min(apiKeyConstraints.expiration.minimumSeconds)
  .max(apiKeyConstraints.expiration.maximumSeconds)
const organizationApiKeyNameSchema = z
  .string()
  .trim()
  .min(apiKeyConstraints.name.minimumLength)
  .max(apiKeyConstraints.name.maximumLength)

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
  .strictObject({
    configId: z.enum(["org_live", "org_test"]),
    expiresIn: organizationApiKeyExpirySchema,
    name: organizationApiKeyNameSchema,
    permissions: organizationApiKeyGrantSchema,
  })
  .openapi("CreateOrganizationApiKeyRequest")

export const updateOrganizationApiKeyRequestSchema = z
  .strictObject({
    expiresIn: organizationApiKeyExpirySchema.optional(),
    name: organizationApiKeyNameSchema.optional(),
    permissions: organizationApiKeyGrantSchema.optional(),
  })
  .refine(
    (update) =>
      update.expiresIn !== undefined ||
      update.name !== undefined ||
      update.permissions !== undefined,
    {
      message: "Provide at least one API key field to update.",
    }
  )
  .openapi("UpdateOrganizationApiKeyRequest")

export const organizationApiKeyParamsSchema = z.object({
  keyId: z
    .string()
    .min(1)
    .openapi({ param: { in: "path", name: "keyId" } }),
})

export type CreateOrganizationApiKeyRequest = z.infer<typeof createOrganizationApiKeyRequestSchema>
export type UpdateOrganizationApiKeyRequest = z.infer<typeof updateOrganizationApiKeyRequestSchema>
export type OrganizationApiKeyResponse = z.infer<typeof organizationApiKeyResponseSchema>
export type CreatedOrganizationApiKeyResponse = z.infer<
  typeof createdOrganizationApiKeyResponseSchema
>
export type OrganizationApiKeyListResponse = z.infer<typeof organizationApiKeyListResponseSchema>
