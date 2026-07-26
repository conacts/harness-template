import { z } from "@hono/zod-openapi"

export const workspaceSlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .openapi({
    example: "control-plane",
  })

export const workspaceResponseSchema = z
  .object({
    createdAt: z.iso.datetime().openapi({
      example: "2026-05-19T00:00:00.000Z",
    }),
    description: z.string().nullable().openapi({
      example: "Internal control plane work.",
    }),
    id: z.string().openapi({
      example: "workspace_123",
    }),
    name: z.string().openapi({
      example: "Control Plane",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    slug: workspaceSlugSchema,
    updatedAt: z.iso.datetime().openapi({
      example: "2026-05-19T00:00:00.000Z",
    }),
  })
  .openapi("Workspace")

export const workspaceListResponseSchema = z
  .object({
    workspaces: z.array(workspaceResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("WorkspaceListResponse")

export const createWorkspaceRequestSchema = z
  .object({
    description: z.string().nullable().optional().openapi({
      example: "Internal control plane work.",
    }),
    name: z.string().min(1).max(120).openapi({
      example: "Control Plane",
    }),
    organizationId: z.string().min(1).openapi({
      example: "org_123",
    }),
    slug: workspaceSlugSchema,
  })
  .openapi("CreateWorkspaceRequest")

export const updateWorkspaceRequestSchema = z
  .object({
    description: z.string().nullable().optional().openapi({
      example: "Updated workspace description.",
    }),
    name: z.string().min(1).max(120).optional().openapi({
      example: "Control Plane",
    }),
    slug: workspaceSlugSchema.optional(),
  })
  .refine(
    (value) =>
      value.description !== undefined || value.name !== undefined || value.slug !== undefined,
    {
      message: "At least one workspace field must be provided.",
    }
  )
  .openapi("UpdateWorkspaceRequest")

export const workspaceParamsSchema = z.object({
  workspaceId: z
    .string()
    .min(1)
    .openapi({
      example: "workspace_123",
      param: {
        in: "path",
        name: "workspaceId",
      },
    }),
})

export const workspaceListQuerySchema = z.object({
  organizationId: z
    .string()
    .min(1)
    .optional()
    .openapi({
      example: "org_123",
      param: {
        in: "query",
        name: "organizationId",
      },
    }),
})

export const deleteWorkspaceResponseSchema = z
  .object({
    deleted: z.literal(true).openapi({
      example: true,
    }),
    workspaceId: z.string().openapi({
      example: "workspace_123",
    }),
  })
  .openapi("DeleteWorkspaceResponse")

export type CreateWorkspaceRequest = z.infer<typeof createWorkspaceRequestSchema>
export type WorkspaceListResponse = z.infer<typeof workspaceListResponseSchema>
export type WorkspaceListQuery = z.infer<typeof workspaceListQuerySchema>
export type WorkspaceResponse = z.infer<typeof workspaceResponseSchema>
export type UpdateWorkspaceRequest = z.infer<typeof updateWorkspaceRequestSchema>
