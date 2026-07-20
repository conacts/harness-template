import { z } from "@hono/zod-openapi"

export const dashboardWorkspaceSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    updatedAt: z.iso.datetime(),
  })
  .openapi("DashboardWorkspace")

export const dashboardActivitySchema = z
  .object({
    action: z.string(),
    id: z.string(),
    occurredAt: z.iso.datetime(),
    outcome: z.enum(["success", "failure", "denied", "skipped"]),
    resourceId: z.string(),
    resourceType: z.string(),
  })
  .openapi("DashboardActivity")

export const dashboardResponseSchema = z
  .object({
    membershipRole: z.string().nullable(),
    organizationId: z.string(),
    recentActivity: z.array(dashboardActivitySchema),
    setupState: z.enum(["needs_workspace", "workspace_ready"]),
    workspaces: z.object({
      recent: z.array(dashboardWorkspaceSchema),
      total: z.number().int().nonnegative(),
    }),
  })
  .openapi("Dashboard")

export type DashboardResponse = z.infer<typeof dashboardResponseSchema>
