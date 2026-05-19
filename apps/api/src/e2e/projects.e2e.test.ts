import crypto from "node:crypto"

import type {
  ApiKeyContextResponse,
  DeleteProjectResponse,
  ProjectResponse,
  ReadinessResponse,
} from "./testing/api-client.js"
import { describe, expect, test } from "./testing/test.js"

describe("projects API e2e", () => {
  test("runs the project lifecycle through the public API", async ({
    api,
    scenario,
  }) => {
    const uniqueId = crypto.randomUUID().slice(0, 8)
    const slug = `e2e-${Date.now().toString(36)}-${uniqueId}`
    const updatedSlug = `${slug}-updated`
    let projectId: string | undefined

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

      const created = await api.createProject({
        description: "Created by the API e2e project lifecycle.",
        name: "E2E Project",
        organizationId: scenario.organizationId,
        slug,
      })

      projectId = created.id
      expect(created).toMatchObject({
        description: "Created by the API e2e project lifecycle.",
        name: "E2E Project",
        organizationId: scenario.organizationId,
        slug,
      } satisfies Partial<ProjectResponse>)

      const listed = await api.listProjects({
        organizationId: scenario.organizationId,
      })

      expect(listed.projects.some((project) => project.id === projectId)).toBe(
        true
      )

      const fetched = await api.getProject({
        projectId,
      })

      expect(fetched).toMatchObject({
        id: projectId,
        slug,
      } satisfies Partial<ProjectResponse>)

      const updated = await api.updateProject(
        {
          projectId,
        },
        {
          description: null,
          name: "Updated E2E Project",
          slug: updatedSlug,
        }
      )

      expect(updated).toMatchObject({
        description: null,
        id: projectId,
        name: "Updated E2E Project",
        slug: updatedSlug,
      } satisfies Partial<ProjectResponse>)

      const deleted = await api.deleteProject({
        projectId,
      })

      expect(deleted).toEqual({
        deleted: true,
        projectId,
      } satisfies DeleteProjectResponse)

      const deletedProjectId = projectId
      projectId = undefined

      const afterDelete = await api.listProjects({
        organizationId: scenario.organizationId,
      })

      expect(
        afterDelete.projects.some((project) => project.id === deletedProjectId)
      ).toBe(false)
    } finally {
      if (projectId) {
        await api.deleteProject({ projectId }).catch(() => undefined)
      }
    }
  })
})
