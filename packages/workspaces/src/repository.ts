import { and, count, desc, eq, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import { isPostgresError, POSTGRES_SQLSTATE } from "@repo/db/postgres-errors"
import { workspace } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor, DefaultDatabaseExecutor } from "@repo/db/transaction"

import { WorkspaceRepositoryError, WorkspaceSlugConflictError } from "./errors.js"
import { postgresCText } from "./repository-ordering.js"

export type WorkspaceRecord = InferSelectModel<typeof workspace>
export const workspaceSummaryRecentLimit = 3
type WorkspaceDatabase = DatabaseRepositoryExecutor | DefaultDatabaseExecutor
type WorkspaceWriteError = WorkspaceRepositoryError | WorkspaceSlugConflictError

export type WorkspaceSummary = {
  workspaces: WorkspaceRecord[]
  total: number
}

export type CreateWorkspaceRecordInput = {
  description?: string | null
  id: string
  name: string
  organizationId: string
  slug: string
}

export type UpdateWorkspaceRecordInput = {
  description?: string | null
  name?: string
  slug?: string
}

export type WorkspaceRepository = {
  createWorkspaceEffect: (
    input: CreateWorkspaceRecordInput
  ) => Effect.Effect<WorkspaceRecord, WorkspaceWriteError>
  deleteWorkspaceEffect: (input: {
    organizationId: string
    workspaceId: string
  }) => Effect.Effect<boolean, WorkspaceRepositoryError>
  findWorkspaceByIdEffect: (input: {
    organizationId: string
    workspaceId: string
  }) => Effect.Effect<WorkspaceRecord | null, WorkspaceRepositoryError>
  getWorkspaceSummaryEffect: (input: {
    organizationId: string
  }) => Effect.Effect<WorkspaceSummary, WorkspaceRepositoryError>
  listWorkspacesEffect: (input: {
    organizationId: string
  }) => Effect.Effect<WorkspaceRecord[], WorkspaceRepositoryError>
  updateWorkspaceEffect: (input: {
    organizationId: string
    workspaceId: string
    values: UpdateWorkspaceRecordInput
  }) => Effect.Effect<WorkspaceRecord | null, WorkspaceWriteError>
}

export function createDrizzleWorkspaceRepository(database: WorkspaceDatabase): WorkspaceRepository {
  const createWorkspaceEffect = Effect.fn("workspaces.repository.create")(function* (
    input: CreateWorkspaceRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(workspace).values(input).returning(),
      catch: (cause) =>
        createWorkspaceWriteError(cause, {
          operation: "createWorkspace",
          organizationId: input.organizationId,
          slug: input.slug,
        }),
    })

    return yield* requireSingleWorkspace(rows, {
      message: "Workspace insert did not return a row.",
      operation: "createWorkspace",
    })
  })
  const deleteWorkspaceEffect = Effect.fn("workspaces.repository.delete")(function* (input: {
    organizationId: string
    workspaceId: string
  }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .delete(workspace)
          .where(
            and(
              eq(workspace.id, input.workspaceId),
              eq(workspace.organizationId, input.organizationId)
            )
          )
          .returning({
            id: workspace.id,
          })

        return rows.length > 0
      },
      catch: (cause) =>
        new WorkspaceRepositoryError({
          cause,
          operation: "deleteWorkspace",
        }),
    })
  })
  const findWorkspaceByIdEffect = Effect.fn("workspaces.repository.findById")(function* (input: {
    organizationId: string
    workspaceId: string
  }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .select()
          .from(workspace)
          .where(
            and(
              eq(workspace.id, input.workspaceId),
              eq(workspace.organizationId, input.organizationId)
            )
          )
          .limit(1)

        return rows[0] ?? null
      },
      catch: (cause) =>
        new WorkspaceRepositoryError({
          cause,
          operation: "findWorkspaceById",
        }),
    })
  })
  const getWorkspaceSummaryEffect = Effect.fn("workspaces.repository.getSummary")(
    function* (input: { organizationId: string }) {
      return yield* Effect.tryPromise({
        try: async () => {
          const [workspaces, totalRows] = await Promise.all([
            database
              .select()
              .from(workspace)
              .where(eq(workspace.organizationId, input.organizationId))
              .orderBy(desc(workspace.createdAt), desc(postgresCText(workspace.id)))
              .limit(workspaceSummaryRecentLimit),
            database
              .select({ total: count() })
              .from(workspace)
              .where(eq(workspace.organizationId, input.organizationId)),
          ])

          return {
            workspaces,
            total: totalRows[0]?.total ?? 0,
          }
        },
        catch: (cause) =>
          new WorkspaceRepositoryError({
            cause,
            operation: "getWorkspaceSummary",
          }),
      })
    }
  )
  const listWorkspacesEffect = Effect.fn("workspaces.repository.list")(function* (input: {
    organizationId: string
  }) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(workspace)
          .where(eq(workspace.organizationId, input.organizationId))
          .orderBy(desc(workspace.createdAt), desc(postgresCText(workspace.id))),
      catch: (cause) =>
        new WorkspaceRepositoryError({
          cause,
          operation: "listWorkspaces",
        }),
    })
  })
  const updateWorkspaceEffect = Effect.fn("workspaces.repository.update")(function* (input: {
    organizationId: string
    workspaceId: string
    values: UpdateWorkspaceRecordInput
  }) {
    return yield* Effect.tryPromise({
      try: async () => {
        const rows = await database
          .update(workspace)
          .set(input.values)
          .where(
            and(
              eq(workspace.id, input.workspaceId),
              eq(workspace.organizationId, input.organizationId)
            )
          )
          .returning()

        return rows[0] ?? null
      },
      catch: (cause) =>
        createWorkspaceWriteError(cause, {
          operation: "updateWorkspace",
          organizationId: input.organizationId,
          slug: input.values.slug,
        }),
    })
  })

  return {
    createWorkspaceEffect,
    deleteWorkspaceEffect,
    findWorkspaceByIdEffect,
    getWorkspaceSummaryEffect,
    listWorkspacesEffect,
    updateWorkspaceEffect,
  }
}

export const createDefaultWorkspaceRepositoryEffect = Effect.fn(
  "workspaces.repository.createDefault"
)(function* () {
  const { db } = yield* Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new WorkspaceRepositoryError({
        cause,
        operation: "createDefaultWorkspaceRepository",
      }),
  })

  return createDrizzleWorkspaceRepository(db)
})

function requireSingleWorkspace(
  rows: WorkspaceRecord[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<WorkspaceRecord, WorkspaceRepositoryError> {
  const row = rows[0]

  if (!row) {
    return Effect.fail(
      new WorkspaceRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}

function createWorkspaceWriteError(
  cause: unknown,
  args: {
    readonly operation: string
    readonly organizationId: string
    readonly slug?: string
  }
): WorkspaceWriteError {
  if (
    args.slug !== undefined &&
    args.slug.length > 0 &&
    isPostgresError(
      cause,
      POSTGRES_SQLSTATE.uniqueViolation,
      "workspace_organization_id_slug_unique"
    )
  ) {
    return new WorkspaceSlugConflictError({
      organizationId: args.organizationId,
      slug: args.slug,
    })
  }

  return new WorkspaceRepositoryError({
    cause,
    operation: args.operation,
  })
}
