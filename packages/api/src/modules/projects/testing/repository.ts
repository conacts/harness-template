import { Effect } from "effect"

import type {
  CreateProjectRecordInput,
  ProjectRecord,
  ProjectRepository,
  UpdateProjectRecordInput,
} from "../repository.js"

import { buildProjectRecord } from "./records.js"

export type InMemoryProjectRepositoryCalls = {
  createProject: CreateProjectRecordInput[]
  updateProject: Array<{
    projectId: string
    values: UpdateProjectRecordInput
  }>
}

export function createInMemoryProjectRepository(records: ProjectRecord[] = []) {
  let projects = [...records]
  const calls: InMemoryProjectRepositoryCalls = {
    createProject: [],
    updateProject: [],
  }
  const repository: ProjectRepository = {
    createProject: (input) => Effect.runPromise(repository.createProjectEffect(input)),
    createProjectEffect: (input) =>
      Effect.sync(() => {
        calls.createProject.push(input)
        const record = buildProjectRecord({
          ...input,
          description: input.description ?? null,
        })

        projects = [record, ...projects]

        return record
      }),

    deleteProject: (input) => Effect.runPromise(repository.deleteProjectEffect(input)),
    deleteProjectEffect: (input) =>
      Effect.sync(() => {
        const before = projects.length

        projects = projects.filter(
          (project) =>
            project.id !== input.projectId || project.organizationId !== input.organizationId
        )

        return projects.length !== before
      }),

    findProjectById: (input) => Effect.runPromise(repository.findProjectByIdEffect(input)),
    findProjectByIdEffect: (input) =>
      Effect.sync(() => {
        return (
          projects.find(
            (project) =>
              project.id === input.projectId && project.organizationId === input.organizationId
          ) ?? null
        )
      }),

    listProjects: (input) => Effect.runPromise(repository.listProjectsEffect(input)),
    listProjectsEffect: (input) =>
      Effect.sync(() =>
        projects.filter((project) => project.organizationId === input.organizationId)
      ),

    updateProject: (input) => Effect.runPromise(repository.updateProjectEffect(input)),
    updateProjectEffect: (input) =>
      Effect.sync(() => {
        calls.updateProject.push({
          projectId: input.projectId,
          values: input.values,
        })
        const index = projects.findIndex(
          (project) =>
            project.id === input.projectId && project.organizationId === input.organizationId
        )

        if (index === -1) {
          return null
        }

        const currentProject = projects[index]

        if (!currentProject) {
          return null
        }

        const updatedProject = buildProjectRecord({
          ...currentProject,
          ...input.values,
          description:
            input.values.description === undefined
              ? currentProject.description
              : input.values.description,
        })

        projects = [...projects.slice(0, index), updatedProject, ...projects.slice(index + 1)]

        return updatedProject
      }),
  }

  return {
    calls,
    records: () => [...projects],
    repository,
  }
}
