import { Effect } from "effect"

import type {
  CreateWorkspaceRecordInput,
  WorkspaceRecord,
  WorkspaceRepository,
  UpdateWorkspaceRecordInput,
} from "../repository.js"

import { buildWorkspaceRecord } from "./records.js"

export type InMemoryWorkspaceRepositoryCalls = {
  createWorkspace: CreateWorkspaceRecordInput[]
  updateWorkspace: Array<{
    workspaceId: string
    values: UpdateWorkspaceRecordInput
  }>
}

export function createInMemoryWorkspaceRepository(records: WorkspaceRecord[] = []) {
  let workspaces = [...records]
  const calls: InMemoryWorkspaceRepositoryCalls = {
    createWorkspace: [],
    updateWorkspace: [],
  }
  const repository: WorkspaceRepository = {
    createWorkspaceEffect: (input) =>
      Effect.sync(() => {
        calls.createWorkspace.push(input)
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
      Effect.sync(() => {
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
