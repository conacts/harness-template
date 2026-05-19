import { and, desc, eq, type InferSelectModel } from "drizzle-orm"

import type { db as databaseClient } from "@repo/db/client"
import { project } from "@repo/db/schema"

export type ProjectRecord = InferSelectModel<typeof project>
export type ProjectDatabase = typeof databaseClient

export type CreateProjectRecordInput = {
  description?: string | null
  id: string
  name: string
  organizationId: string
  slug: string
}

export type UpdateProjectRecordInput = {
  description?: string | null
  name?: string
  slug?: string
}

export type ProjectRepository = {
  createProject: (input: CreateProjectRecordInput) => Promise<ProjectRecord>
  deleteProject: (input: {
    organizationId: string
    projectId: string
  }) => Promise<boolean>
  findProjectById: (input: {
    organizationId: string
    projectId: string
  }) => Promise<ProjectRecord | null>
  listProjects: (input: { organizationId: string }) => Promise<ProjectRecord[]>
  updateProject: (input: {
    organizationId: string
    projectId: string
    values: UpdateProjectRecordInput
  }) => Promise<ProjectRecord | null>
}

export function createDrizzleProjectRepository(
  database: ProjectDatabase
): ProjectRepository {
  return {
    async createProject(input) {
      const rows = await database.insert(project).values(input).returning()

      return expectSingleProject(rows, "Project insert did not return a row.")
    },

    async deleteProject(input) {
      const rows = await database
        .delete(project)
        .where(
          and(
            eq(project.id, input.projectId),
            eq(project.organizationId, input.organizationId)
          )
        )
        .returning({
          id: project.id,
        })

      return rows.length > 0
    },

    async findProjectById(input) {
      const rows = await database
        .select()
        .from(project)
        .where(
          and(
            eq(project.id, input.projectId),
            eq(project.organizationId, input.organizationId)
          )
        )
        .limit(1)

      return rows[0] ?? null
    },

    async listProjects(input) {
      return database
        .select()
        .from(project)
        .where(eq(project.organizationId, input.organizationId))
        .orderBy(desc(project.createdAt))
    },

    async updateProject(input) {
      const rows = await database
        .update(project)
        .set({
          ...input.values,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(project.id, input.projectId),
            eq(project.organizationId, input.organizationId)
          )
        )
        .returning()

      return rows[0] ?? null
    },
  }
}

export async function createDefaultProjectRepository(): Promise<ProjectRepository> {
  const { db } = await import("@repo/db/client")

  return createDrizzleProjectRepository(db)
}

function expectSingleProject(
  rows: ProjectRecord[],
  errorMessage: string
): ProjectRecord {
  const row = rows[0]

  if (!row) {
    throw new Error(errorMessage)
  }

  return row
}
