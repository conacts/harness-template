import { Schema } from "effect"
import type { WorkspaceServiceError } from "@repo/workspaces"

export class DashboardOrganizationRequiredError extends Schema.TaggedErrorClass<DashboardOrganizationRequiredError>()(
  "DashboardOrganizationRequiredError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "Dashboard reads require an active organization.",
    })
  }
}

export class DashboardReadError extends Schema.TaggedErrorClass<DashboardReadError>()(
  "DashboardReadError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: "Dashboard data could not be read.",
    })
  }
}

export type DashboardServiceError =
  | DashboardOrganizationRequiredError
  | DashboardReadError
  | WorkspaceServiceError
