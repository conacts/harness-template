import { z } from "zod"

import { mergeServerApiRequestHeaders } from "./api-request-headers"

const dashboardSchema = z.object({
  membershipRole: z.string().nullable(),
  organizationId: z.string(),
  recentActivity: z.array(
    z.object({
      action: z.string(),
      id: z.string(),
      occurredAt: z.iso.datetime(),
      outcome: z.enum(["success", "failure", "denied", "skipped"]),
      resourceId: z.string(),
      resourceType: z.string(),
    })
  ),
  setupState: z.enum(["needs_workspace", "workspace_ready"]),
  workspaces: z.object({
    recent: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        slug: z.string(),
        updatedAt: z.iso.datetime(),
      })
    ),
    total: z.number().int().nonnegative(),
  }),
})

export type Dashboard = z.infer<typeof dashboardSchema>

export type DashboardState =
  | { readonly status: "failure" }
  | { readonly status: "ready"; readonly dashboard: Dashboard }
  | { readonly status: "unauthenticated" }
  | { readonly status: "unauthorized" }

type LoadDashboardOptions = {
  readonly apiUrl: string
  readonly fetch?: typeof fetch
  readonly organizationId: string
  readonly trustedHeaders?: HeadersInit
}

export async function loadDashboard(
  cookie: string,
  options: LoadDashboardOptions
): Promise<DashboardState> {
  const request = options.fetch ?? fetch
  let response: Response

  try {
    response = await request(new URL("/dashboard", options.apiUrl), {
      cache: "no-store",
      headers: mergeServerApiRequestHeaders(cookie, options.trustedHeaders),
    })
  } catch {
    return { status: "failure" }
  }

  if (response.status === 401) {
    return { status: "unauthenticated" }
  }

  if (response.status === 403) {
    return { status: "unauthorized" }
  }

  if (!response.ok) {
    return { status: "failure" }
  }

  let body: unknown

  try {
    body = await response.json()
  } catch {
    return { status: "failure" }
  }

  const parsed = dashboardSchema.safeParse(body)

  if (!parsed.success || parsed.data.organizationId !== options.organizationId) {
    return { status: "failure" }
  }

  return { dashboard: parsed.data, status: "ready" }
}
