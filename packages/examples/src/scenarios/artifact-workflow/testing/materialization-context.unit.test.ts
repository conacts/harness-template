import { describe, expect, it } from "vitest"

import { buildOrganization, buildUser } from "@repo/db/testing"
import { buildWorkspaceRecord } from "@repo/workspaces/testing"

import { createArtifactWorkflowMaterializationContext } from "./materialization-context.js"
import { createArtifactWorkflowStorageService } from "./storage.js"

describe("artifact workflow materialization context", () => {
  it("binds shared identity, audit, scope, and storage values once", () => {
    const organizationRecord = buildOrganization({ id: "org_context" })
    const userRecord = buildUser({ id: "user_context" })
    const workspace = buildWorkspaceRecord({
      id: "workspace_context",
      organizationId: organizationRecord.id,
    })
    const actor = { id: userRecord.id, type: "user" } as const
    const auditContext = {
      correlationId: "corr_context",
      requestId: "req_context",
    }
    const storageService = createArtifactWorkflowStorageService("context")

    const context = createArtifactWorkflowMaterializationContext({
      identity: {
        actor,
        auditContext,
        organizationRecord,
        userRecord,
        workspace,
      },
      runId: "context",
      storageService,
    })

    expect(context).toEqual({
      actor,
      auditContext,
      organizationId: organizationRecord.id,
      runId: "context",
      storageService,
      userId: userRecord.id,
      workspaceId: workspace.id,
    })
    expect(context.storageService).toBe(storageService)
  })
})
