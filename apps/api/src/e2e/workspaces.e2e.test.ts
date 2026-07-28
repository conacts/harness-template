import crypto from "node:crypto"

import type {
  ApiKeyContextResponse,
  DeleteWorkspaceResponse,
  SessionActorContextResponse,
  WorkspaceResponse,
  ReadinessResponse,
} from "./testing/api-client.js"
import { createE2eApiClient } from "./testing/api-client.js"
import { expectE2eApiError } from "./testing/assertions.js"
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
      if (workspaceId !== undefined && workspaceId.length > 0) {
        await api.deleteWorkspace({ workspaceId }).catch(() => undefined)
      }
    }
  })

  test("uses a signed browser session and rejects another organization", async ({ scenario }) => {
    const sessionApi = createE2eApiClient({
      baseUrl: scenario.apiUrl,
      cookie: scenario.browserSessionCookie,
    })
    const otherOrganization = await scenario.createOrganization()
    let workspaceId: string | undefined

    try {
      const actor = await sessionApi.getSessionActorContext({
        organizationId: scenario.organizationId,
      })

      expect(actor).toMatchObject({
        actorType: "user",
        organizationId: scenario.organizationId,
        userId: scenario.userId,
      } satisfies Partial<SessionActorContextResponse>)

      const workspace = await sessionApi.createWorkspace({
        name: "Browser Session E2E Workspace",
        organizationId: scenario.organizationId,
        slug: `session-e2e-${crypto.randomUUID().slice(0, 8)}`,
      })

      workspaceId = workspace.id
      expect(workspace.organizationId).toBe(scenario.organizationId)

      await expectE2eApiError(
        sessionApi.getSessionActorContext({
          organizationId: otherOrganization.id,
        }),
        {
          code: "SESSION_ORGANIZATION_MISMATCH",
          error: "Requested organization does not match the browser session.",
          status: 403,
        }
      )

      await expectE2eApiError(
        sessionApi.createWorkspace({
          name: "Rejected Browser Session Workspace",
          organizationId: otherOrganization.id,
          slug: `session-rejected-${crypto.randomUUID().slice(0, 8)}`,
        }),
        {
          code: "WORKSPACE_ORGANIZATION_FORBIDDEN",
          error:
            "Workspace operations require an organization-scoped actor for the requested organization.",
          status: 403,
        }
      )
    } finally {
      if (workspaceId !== undefined && workspaceId.length > 0) {
        await sessionApi.deleteWorkspace({ workspaceId }).catch(() => undefined)
      }
    }
  })
})
