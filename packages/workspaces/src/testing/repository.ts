import { Effect } from "effect"

import { WorkspaceSlugConflictError } from "../errors.js"
import type {
  CreateWorkspaceRecordInput,
  WorkspaceRecord,
  WorkspaceRepository,
  UpdateWorkspaceRecordInput,
} from "../repository.js"

import { buildWorkspaceRecord } from "./factories/index.js"

export type InMemoryWorkspaceRepositoryCalls = {
  createWorkspace: CreateWorkspaceRecordInput[]
  findWorkspaceById: Array<{
    organizationId: string
    workspaceId: string
  }>
  updateWorkspace: Array<{
    workspaceId: string
    values: UpdateWorkspaceRecordInput
  }>
}

export function createInMemoryWorkspaceRepository(records: WorkspaceRecord[] = []) {
  let workspaces = [...records]
  const calls: InMemoryWorkspaceRepositoryCalls = {
    createWorkspace: [],
    findWorkspaceById: [],
    updateWorkspace: [],
  }
  const repository: WorkspaceRepository = {
    createWorkspaceEffect: (input) =>
      Effect.gen(function* () {
        calls.createWorkspace.push(input)
        const conflict = workspaces.find(
          (workspace) =>
            workspace.organizationId === input.organizationId && workspace.slug === input.slug
        )

        if (conflict) {
          return yield* Effect.fail(
            new WorkspaceSlugConflictError({
              organizationId: input.organizationId,
              slug: input.slug,
            })
          )
        }

        const record = buildWorkspaceRecord({
          ...input,
          description: input.description ?? null,
        })

        workspaces = [record, ...workspaces]

        return record
      }),

    deleteWorkspaceEffect: (input) =>
      Effect.sync(() => {
        const before = workspaces.length

        workspaces = workspaces.filter(
          (workspace) =>
            workspace.id !== input.workspaceId || workspace.organizationId !== input.organizationId
        )

        return workspaces.length !== before
      }),

    findWorkspaceByIdEffect: (input) =>
      Effect.sync(() => {
        calls.findWorkspaceById.push(input)

        return (
          workspaces.find(
            (workspace) =>
              workspace.id === input.workspaceId &&
              workspace.organizationId === input.organizationId
          ) ?? null
        )
      }),

    listWorkspacesEffect: (input) =>
      Effect.sync(() =>
        workspaces.filter((workspace) => workspace.organizationId === input.organizationId)
      ),

    updateWorkspaceEffect: (input) =>
      Effect.gen(function* () {
        calls.updateWorkspace.push({
          workspaceId: input.workspaceId,
          values: input.values,
        })
        const index = workspaces.findIndex(
          (workspace) =>
            workspace.id === input.workspaceId && workspace.organizationId === input.organizationId
        )

        if (index === -1) {
          return null
        }

        const currentWorkspace = workspaces[index]

        if (!currentWorkspace) {
          return null
        }

        if (
          input.values.slug &&
          workspaces.some(
            (workspace) =>
              workspace.id !== input.workspaceId &&
              workspace.organizationId === input.organizationId &&
              workspace.slug === input.values.slug
          )
        ) {
          return yield* Effect.fail(
            new WorkspaceSlugConflictError({
              organizationId: input.organizationId,
              slug: input.values.slug,
            })
          )
        }

        const updatedWorkspace = buildWorkspaceRecord({
          ...currentWorkspace,
          ...input.values,
          description:
            input.values.description === undefined
              ? currentWorkspace.description
              : input.values.description,
        })

        workspaces = [
          ...workspaces.slice(0, index),
          updatedWorkspace,
          ...workspaces.slice(index + 1),
        ]

        return updatedWorkspace
      }),
  }

  return {
    calls,
    records: () => [...workspaces],
    repository,
  }
}
