import crypto from "node:crypto"

import type {
  ApiKeyContextResponse,
  DeleteWorkspaceResponse,
  WorkspaceResponse,
  ReadinessResponse,
} from "./testing/api-client.js"
import { describe, expect, test } from "./testing/test.js"

describe("workspaces API e2e", () => {
  test("runs the workspace lifecycle through the public API", async ({ api, scenario }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const slug = `e2e-${Date.now().toString(36)}-${uniqueId}`
    const updatedSlug = `${slug}-updated`
    let workspaceId: string | undefined

    try {
      await expect(api.health()).resolves.toEqual({
        ok: true,
        service: "api",
      })

      const readiness = await api.ready()

      expect(readiness).toMatchObject({
        database: {
          ok: true,
        },
        ok: true,
      } satisfies Partial<ReadinessResponse>)

      const actor = await api.getApiKeyContext()

      expect(actor).toMatchObject({
        actorType: "api_key",
        organizationId: scenario.organizationId,
      } satisfies Partial<ApiKeyContextResponse>)
      expect(actor.permissions.organization ?? []).toEqual(
        expect.arrayContaining(["read", "write"])
      )
      expect(actor.permissions.workspace ?? []).toEqual(
        expect.arrayContaining(["create", "delete", "read", "update"])
      )

      const created = await api.createWorkspace({
        description: "Created by the API e2e workspace lifecycle.",
        name: "E2E Workspace",
        organizationId: scenario.organizationId,
        slug,
      })

      workspaceId = created.id
      expect(created).toMatchObject({
        description: "Created by the API e2e workspace lifecycle.",
        name: "E2E Workspace",
        organizationId: scenario.organizationId,
        slug,
      } satisfies Partial<WorkspaceResponse>)

      const listed = await api.listWorkspaces({
        organizationId: scenario.organizationId,
      })

      expect(listed.workspaces.some((workspace) => workspace.id === workspaceId)).toBe(true)

      const fetched = await api.getWorkspace({
        workspaceId,
      })

      expect(fetched).toMatchObject({
        id: workspaceId,
        slug,
      } satisfies Partial<WorkspaceResponse>)

      const updated = await api.updateWorkspace(
        {
          workspaceId,
        },
        {
          description: null,
          name: "Updated E2E Workspace",
          slug: updatedSlug,
        }
      )

      expect(updated).toMatchObject({
        description: null,
        id: workspaceId,
        name: "Updated E2E Workspace",
        slug: updatedSlug,
      } satisfies Partial<WorkspaceResponse>)

      const deleted = await api.deleteWorkspace({
        workspaceId,
      })

      expect(deleted).toEqual({
        deleted: true,
        workspaceId,
      } satisfies DeleteWorkspaceResponse)

      const deletedWorkspaceId = workspaceId
      workspaceId = undefined

      const afterDelete = await api.listWorkspaces({
        organizationId: scenario.organizationId,
      })

      expect(afterDelete.workspaces.some((workspace) => workspace.id === deletedWorkspaceId)).toBe(
        false
      )
    } finally {
      if (workspaceId) {
        await api.deleteWorkspace({ workspaceId }).catch(() => undefined)
      }
    }
  })
})
