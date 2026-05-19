import { z } from "@hono/zod-openapi"

export const projectSlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .openapi({
    example: "control-plane",
  })

export const projectResponseSchema = z
  .object({
    createdAt: z.string().openapi({
      example: "2026-05-19T00:00:00.000Z",
    }),
    description: z.string().nullable().openapi({
      example: "Internal control plane work.",
    }),
    id: z.string().openapi({
      example: "project_123",
    }),
    name: z.string().openapi({
      example: "Control Plane",
    }),
    organizationId: z.string().openapi({
      example: "org_123",
    }),
    slug: projectSlugSchema,
    updatedAt: z.string().openapi({
      example: "2026-05-19T00:00:00.000Z",
    }),
  })
  .openapi("Project")

export const projectListResponseSchema = z
  .object({
    projects: z.array(projectResponseSchema),
    total: z.number().int().nonnegative().openapi({
      example: 1,
    }),
  })
  .openapi("ProjectListResponse")

export const createProjectRequestSchema = z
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
    slug: projectSlugSchema,
  })
  .openapi("CreateProjectRequest")

export const updateProjectRequestSchema = z
  .object({
    description: z.string().nullable().optional().openapi({
      example: "Updated project description.",
    }),
    name: z.string().min(1).max(120).optional().openapi({
      example: "Control Plane",
    }),
    slug: projectSlugSchema.optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    {
      message: "At least one project field must be provided.",
    }
  )
  .openapi("UpdateProjectRequest")

export const projectParamsSchema = z.object({
  projectId: z
    .string()
    .min(1)
    .openapi({
      example: "project_123",
      param: {
        in: "path",
        name: "projectId",
      },
    }),
})

export const projectListQuerySchema = z.object({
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

export const deleteProjectResponseSchema = z
  .object({
    deleted: z.literal(true).openapi({
      example: true,
    }),
    projectId: z.string().openapi({
      example: "project_123",
    }),
  })
  .openapi("DeleteProjectResponse")

export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>
export type ProjectResponse = z.infer<typeof projectResponseSchema>
export type UpdateProjectRequest = z.infer<typeof updateProjectRequestSchema>
