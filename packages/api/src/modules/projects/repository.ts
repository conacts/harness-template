import { and, desc, eq, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import type { db as databaseClient } from "@repo/db/client"
import { project } from "@repo/db/schema"

import { ProjectRepositoryError } from "./errors.js"

export type ProjectRecord = InferSelectModel<typeof project>
type ProjectDatabase = typeof databaseClient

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
  createProjectEffect: (
    input: CreateProjectRecordInput
  ) => Effect.Effect<ProjectRecord, ProjectRepositoryError>
  deleteProjectEffect: (input: {
    organizationId: string
    projectId: string
  }) => Effect.Effect<boolean, ProjectRepositoryError>
  findProjectByIdEffect: (input: {
    organizationId: string
    projectId: string
  }) => Effect.Effect<ProjectRecord | null, ProjectRepositoryError>
  listProjectsEffect: (input: {
    organizationId: string
  }) => Effect.Effect<ProjectRecord[], ProjectRepositoryError>
  updateProjectEffect: (input: {
    organizationId: string
    projectId: string
    values: UpdateProjectRecordInput
  }) => Effect.Effect<ProjectRecord | null, ProjectRepositoryError>
}

export function createDrizzleProjectRepository(database: ProjectDatabase): ProjectRepository {
  const createProjectEffect = Effect.fn("api.projects.repository.create")(function* (
    input: CreateProjectRecordInput
  ) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database.insert(project).values(input).returning()

        return expectSingleProject(rows, "Project insert did not return a row.")
      },
      catch: (cause) =>
        new ProjectRepositoryError({
          cause,
          operation: "createProject",
        }),
    })
  })
  const deleteProjectEffect = Effect.fn("api.projects.repository.delete")(function* (input: {
    organizationId: string
    projectId: string
  }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .delete(project)
          .where(
            and(eq(project.id, input.projectId), eq(project.organizationId, input.organizationId))
          )
          .returning({
            id: project.id,
          })

        return rows.length > 0
      },
      catch: (cause) =>
        new ProjectRepositoryError({
          cause,
          operation: "deleteProject",
        }),
    })
  })
  const findProjectByIdEffect = Effect.fn("api.projects.repository.findById")(function* (input: {
    organizationId: string
    projectId: string
  }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .select()
          .from(project)
          .where(
            and(eq(project.id, input.projectId), eq(project.organizationId, input.organizationId))
          )
          .limit(1)

        return rows[0] ?? null
      },
      catch: (cause) =>
        new ProjectRepositoryError({
          cause,
          operation: "findProjectById",
        }),
    })
  })
  const listProjectsEffect = Effect.fn("api.projects.repository.list")(function* (input: {
    organizationId: string
  }) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(project)
          .where(eq(project.organizationId, input.organizationId))
          .orderBy(desc(project.createdAt)),
      catch: (cause) =>
        new ProjectRepositoryError({
          cause,
          operation: "listProjects",
        }),
    })
  })
  const updateProjectEffect = Effect.fn("api.projects.repository.update")(function* (input: {
    organizationId: string
    projectId: string
    values: UpdateProjectRecordInput
  }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .update(project)
          .set(input.values)
          .where(
            and(eq(project.id, input.projectId), eq(project.organizationId, input.organizationId))
          )
          .returning()

        return rows[0] ?? null
      },
      catch: (cause) =>
        new ProjectRepositoryError({
          cause,
          operation: "updateProject",
        }),
    })
  })

  return {
    createProjectEffect,
    deleteProjectEffect,
    findProjectByIdEffect,
    listProjectsEffect,
    updateProjectEffect,
  }
}

export const createDefaultProjectRepositoryEffect = Effect.fn(
  "api.projects.repository.createDefault"
)(function* () {
  const { db } = yield* Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new ProjectRepositoryError({
        cause,
        operation: "createDefaultProjectRepository",
      }),
  })

  return createDrizzleProjectRepository(db)
})

function expectSingleProject(rows: ProjectRecord[], errorMessage: string): ProjectRecord {
  const row = rows[0]

  if (!row) {
    throw new Error(errorMessage)
  }

  return row
}
