import { defineAction, type ActionDefinition } from "@repo/actions"

export const dashboardActionManifest = [
  defineAction({
    id: "dashboard.read",
    journeyRequirements: [{ journeyId: "dashboard.organization-overview", mode: "api-live" }],
    kind: "query",
    owner: "@repo/api",
    requiredPermissions: [
      { permissions: ["read"], resource: "organization" },
      { permissions: ["read"], resource: "workspace" },
    ],
    surfaces: [{ operationId: "getDashboard", type: "api" }],
  }),
] satisfies readonly ActionDefinition[]
