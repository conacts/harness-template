import { z } from "@hono/zod-openapi"

export const idParamSchema = z.object({
  id: z
    .string()
    .uuid()
    .openapi({
      example: "00000000-0000-4000-8000-000000000000",
      param: {
        in: "path",
        name: "id",
      },
    }),
})

const timestampSchema = z.string().datetime().openapi({
  example: "2026-05-18T18:00:00.000Z",
})

export const identityResourceSchema = z
  .enum(["users", "organizations", "memberships"])
  .openapi("IdentityResource")

export const identityOverviewResponseSchema = z
  .object({
    module: z.literal("identity").openapi({
      example: "identity",
    }),
    resources: z.array(identityResourceSchema).openapi({
      example: ["users", "organizations", "memberships"],
    }),
  })
  .openapi("IdentityOverviewResponse")

export const userSchema = z
  .object({
    createdAt: timestampSchema,
    email: z.string().email().openapi({
      example: "ada@example.com",
    }),
    id: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000001",
    }),
    name: z.string().nullable().openapi({
      example: "Ada Lovelace",
    }),
    updatedAt: timestampSchema,
  })
  .openapi("IdentityUser")

export const createUserBodySchema = z
  .object({
    email: z.string().email().openapi({
      example: "ada@example.com",
    }),
    name: z.string().min(1).nullable().optional().openapi({
      example: "Ada Lovelace",
    }),
  })
  .openapi("CreateIdentityUserBody")

export const updateUserBodySchema = createUserBodySchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided.",
  })
  .openapi("UpdateIdentityUserBody")

export const usersResponseSchema = z
  .object({
    users: z.array(userSchema),
  })
  .openapi("IdentityUsersResponse")

export const userResponseSchema = z
  .object({
    user: userSchema,
  })
  .openapi("IdentityUserResponse")

export const organizationSchema = z
  .object({
    createdAt: timestampSchema,
    id: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000010",
    }),
    name: z.string().openapi({
      example: "Analytical Engines",
    }),
    slug: z.string().openapi({
      example: "analytical-engines",
    }),
    updatedAt: timestampSchema,
  })
  .openapi("IdentityOrganization")

export const createOrganizationBodySchema = z
  .object({
    name: z.string().min(1).openapi({
      example: "Analytical Engines",
    }),
    slug: z
      .string()
      .min(1)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
        message:
          "Expected lowercase letters, numbers, and single hyphens between words.",
      })
      .openapi({
        example: "analytical-engines",
      }),
  })
  .openapi("CreateIdentityOrganizationBody")

export const updateOrganizationBodySchema = createOrganizationBodySchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided.",
  })
  .openapi("UpdateIdentityOrganizationBody")

export const organizationsResponseSchema = z
  .object({
    organizations: z.array(organizationSchema),
  })
  .openapi("IdentityOrganizationsResponse")

export const organizationResponseSchema = z
  .object({
    organization: organizationSchema,
  })
  .openapi("IdentityOrganizationResponse")

export const membershipRoleSchema = z
  .enum(["owner", "member"])
  .openapi("IdentityMembershipRole")

export const membershipSchema = z
  .object({
    createdAt: timestampSchema,
    id: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000100",
    }),
    organizationId: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000010",
    }),
    role: membershipRoleSchema,
    updatedAt: timestampSchema,
    userId: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000001",
    }),
  })
  .openapi("IdentityMembership")

export const createMembershipBodySchema = z
  .object({
    organizationId: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000010",
    }),
    role: membershipRoleSchema.default("member").openapi({
      example: "member",
    }),
    userId: z.string().uuid().openapi({
      example: "00000000-0000-4000-8000-000000000001",
    }),
  })
  .openapi("CreateIdentityMembershipBody")

export const updateMembershipBodySchema = z
  .object({
    role: membershipRoleSchema,
  })
  .openapi("UpdateIdentityMembershipBody")

export const membershipsResponseSchema = z
  .object({
    memberships: z.array(membershipSchema),
  })
  .openapi("IdentityMembershipsResponse")

export const membershipResponseSchema = z
  .object({
    membership: membershipSchema,
  })
  .openapi("IdentityMembershipResponse")

export type CreateMembershipBody = z.infer<typeof createMembershipBodySchema>
export type CreateOrganizationBody = z.infer<
  typeof createOrganizationBodySchema
>
export type CreateUserBody = z.infer<typeof createUserBodySchema>
export type IdentityMembership = z.infer<typeof membershipSchema>
export type IdentityOrganization = z.infer<typeof organizationSchema>
export type IdentityUser = z.infer<typeof userSchema>
export type UpdateMembershipBody = z.infer<typeof updateMembershipBodySchema>
export type UpdateOrganizationBody = z.infer<
  typeof updateOrganizationBodySchema
>
export type UpdateUserBody = z.infer<typeof updateUserBodySchema>
