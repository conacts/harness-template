import { z } from "zod"

export const organizationRoleSchema = z.enum(["owner", "admin", "member"])

const organizationMemberSchema = z.object({
  createdAt: z.string(),
  id: z.string(),
  organizationId: z.string(),
  role: z.string(),
  user: z.object({
    email: z.email(),
    id: z.string(),
    image: z.string().nullable().optional(),
    name: z.string(),
  }),
  userId: z.string(),
})

const organizationInvitationSchema = z.object({
  createdAt: z.string(),
  email: z.email(),
  expired: z.boolean(),
  expiresAt: z.string(),
  reference: z.string().regex(/^[a-f0-9]{64}$/),
  role: z.string(),
  status: z.enum(["pending", "accepted", "rejected", "canceled"]),
})

export const organizationAccessSettingsSchema = z.object({
  invitations: z.array(organizationInvitationSchema),
  members: z.array(organizationMemberSchema),
  totalMembers: z.number().int().nonnegative(),
})

type OrganizationAccessSettings = z.infer<typeof organizationAccessSettingsSchema>

export type OrganizationMember = z.infer<typeof organizationMemberSchema>
export type OrganizationRole = z.infer<typeof organizationRoleSchema>

export type OrganizationAccessSettingsState =
  | { readonly data: OrganizationAccessSettings; readonly status: "ready" }
  | { readonly status: "failure" }
  | { readonly status: "unauthorized" }

export type OrganizationAccessMutationResult =
  | { readonly message: string; readonly status: "authorization" }
  | { readonly message: string; readonly status: "failure" }
  | { readonly message: string; readonly status: "success" }
  | { readonly message: string; readonly status: "validation" }

export function hasOrganizationRole(role: string, expectedRole: OrganizationRole): boolean {
  return role.split(",").some((roleName) => roleName.trim() === expectedRole)
}
