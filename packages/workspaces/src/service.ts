import { Effect } from "effect"

import type { WorkspaceActorContext } from "./actors.js"
import { requireWorkspaceActionAccessEffect } from "./access.js"
import {
  recordWorkspaceCreatedAuditEffect,
  recordWorkspaceDeletedAuditEffect,
  recordWorkspaceUpdatedAuditEffect,
} from "./audit/index.js"
import {
  WorkspaceNotFoundError,
  WorkspaceOrganizationForbiddenError,
  WorkspaceOrganizationRequiredError,
  type WorkspaceServiceError,
  WorkspaceUpdateEmptyError,
} from "./errors.js"
import {
  createWorkspacesDependenciesLayer,
  WorkspacesLifecycleTransactionRunnerService,
  WorkspacesOutboxRepositoryProvider,
  WorkspaceQueuePublisherService,
  WorkspacesRepositoryProvider,
  type CreateWorkspacesDependenciesLayerOptions,
} from "./dependencies.js"
import {
  createWorkspaceCreatedOutboxIdempotencyKey,
  createWorkspaceOutboxEventId,
  dispatchWorkspaceOutboxEventEffect,
} from "./queues/index.js"
import type {
  CreateWorkspaceRecordInput,
  WorkspaceRecord,
  UpdateWorkspaceRecordInput,
} from "./repository.js"
import { createWorkspaceId } from "./workspaces.js"

export type CreateWorkspaceInput = {
  readonly description?: string | null
  readonly name: string
  readonly organizationId: string
  readonly slug: string
}

export type ListWorkspacesInput = {
  readonly organizationId?: string
}

export type UpdateWorkspaceInput = {
  readonly description?: string | null
  readonly name?: string
  readonly slug?: string
}

export type DeleteWorkspaceResult = {
  readonly deleted: true
  readonly workspaceId: string
}

export type ListWorkspacesResult = {
  readonly workspaces: readonly WorkspaceRecord[]
  readonly total: number
}

export type WorkspaceServiceEffect<T> = Effect.Effect<T, WorkspaceServiceError>

export type WorkspacesService = {
  readonly createWorkspaceEffect: (
    actor: WorkspaceActorContext,
    input: CreateWorkspaceInput
  ) => WorkspaceServiceEffect<WorkspaceRecord>
  readonly deleteWorkspaceEffect: (
    actor: WorkspaceActorContext,
    input: { readonly workspaceId: string }
  ) => WorkspaceServiceEffect<DeleteWorkspaceResult>
  readonly getWorkspaceEffect: (
    actor: WorkspaceActorContext,
    input: { readonly workspaceId: string }
  ) => WorkspaceServiceEffect<WorkspaceRecord>
  readonly getWorkspaceSummaryEffect: (
    actor: WorkspaceActorContext,
    input: ListWorkspacesInput
  ) => WorkspaceServiceEffect<ListWorkspacesResult>
  readonly listWorkspacesEffect: (
    actor: WorkspaceActorContext,
    input: ListWorkspacesInput
  ) => WorkspaceServiceEffect<ListWorkspacesResult>
  readonly updateWorkspaceEffect: (
    actor: WorkspaceActorContext,
    input: { readonly workspaceId: string; readonly values: UpdateWorkspaceInput }
  ) => WorkspaceServiceEffect<WorkspaceRecord>
}

export type CreateWorkspacesServiceOptions = CreateWorkspacesDependenciesLayerOptions

export function createWorkspacesService(
  options: CreateWorkspacesServiceOptions = {}
): WorkspacesService {
  const dependenciesLayer = createWorkspacesDependenciesLayer(options)

  return {
    createWorkspaceEffect: (actor, input) =>
      Effect.provide(createWorkspaceEffect(actor, input), dependenciesLayer),
    deleteWorkspaceEffect: (actor, input) =>
      Effect.provide(deleteWorkspaceEffect(actor, input), dependenciesLayer),
    getWorkspaceEffect: (actor, input) =>
      Effect.provide(getWorkspaceEffect(actor, input), dependenciesLayer),
    getWorkspaceSummaryEffect: (actor, input) =>
      Effect.provide(getWorkspaceSummaryEffect(actor, input), dependenciesLayer),
    listWorkspacesEffect: (actor, input) =>
      Effect.provide(listWorkspacesEffect(actor, input), dependenciesLayer),
    updateWorkspaceEffect: (actor, input) =>
      Effect.provide(updateWorkspaceEffect(actor, input), dependenciesLayer),
  }
}

const createWorkspaceEffect = Effect.fn("workspaces.service.create")(function* (
  actor: WorkspaceActorContext,
  input: CreateWorkspaceInput
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)
  const repositoryProvider = yield* WorkspacesRepositoryProvider

  yield* requireWorkspaceActionAccessEffect({
    actionId: "workspaces.create",
    authorization: actor.authorization,
    getRepositoryEffect: repositoryProvider.getRepositoryEffect,
    organizationId: input.organizationId,
  })

  const queuePublisher = yield* WorkspaceQueuePublisherService
  const outboxRepositoryProvider = yield* WorkspacesOutboxRepositoryProvider
  const runLifecycleTransactionEffect = yield* WorkspacesLifecycleTransactionRunnerService
  const workspaceId = createWorkspaceId()
  const { outboxEventId, record } = yield* runLifecycleTransactionEffect(
    ({ auditService, outboxRepository, repository }) =>
      Effect.gen(function* () {
        const workspace = yield* repository.createWorkspaceEffect({
          description: input.description ?? null,
          id: workspaceId,
          name: input.name,
          organizationId: input.organizationId,
          slug: input.slug,
        } satisfies CreateWorkspaceRecordInput)

        yield* recordWorkspaceCreatedAuditEffect(auditService, {
          actor,
          workspace,
        })

        const outboxEvent = yield* outboxRepository.createWorkspaceOutboxEventEffect({
          eventName: "workspace.created",
          id: createWorkspaceOutboxEventId(),
          idempotencyKey: createWorkspaceCreatedOutboxIdempotencyKey(workspace.id),
          organizationId: workspace.organizationId,
          payloadJson: {
            workspaceId: workspace.id,
          },
          workspaceId: workspace.id,
        })

        return {
          outboxEventId: outboxEvent.id,
          record: workspace,
        }
      })
  )

  const outboxRepository = yield* outboxRepositoryProvider.getOutboxRepositoryEffect()

  yield* dispatchWorkspaceOutboxEventEffect({
    outboxEventId,
    queuePublisher,
    repository: outboxRepository,
  })

  return record
})

const deleteWorkspaceEffect = Effect.fn("workspaces.service.delete")(function* (
  actor: WorkspaceActorContext,
  input: { readonly workspaceId: string }
) {
  const organizationId = yield* requireOrganizationActorEffect(actor)
  const repositoryProvider = yield* WorkspacesRepositoryProvider
  const resolvedRepository = yield* repositoryProvider.getRepositoryEffect()

  const targetWorkspace = yield* resolvedRepository.findWorkspaceByIdEffect({
    organizationId,
    workspaceId: input.workspaceId,
  })

  if (!targetWorkspace) {
    return yield* Effect.fail(new WorkspaceNotFoundError({ workspaceId: input.workspaceId }))
  }

  yield* requireWorkspaceActionAccessEffect({
    actionId: "workspaces.delete",
    authorization: actor.authorization,
    getRepositoryEffect: repositoryProvider.getRepositoryEffect,
    organizationId,
    workspaceId: targetWorkspace.id,
  })

  const runLifecycleTransactionEffect = yield* WorkspacesLifecycleTransactionRunnerService
  const result = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
    Effect.gen(function* () {
      const workspace = yield* repository.findWorkspaceByIdEffect({
        organizationId,
        workspaceId: input.workspaceId,
      })

      if (!workspace) {
        return yield* Effect.fail(new WorkspaceNotFoundError({ workspaceId: input.workspaceId }))
      }

      const deleted = yield* repository.deleteWorkspaceEffect({
        organizationId,
        workspaceId: input.workspaceId,
      })

      if (!deleted) {
        return yield* Effect.fail(new WorkspaceNotFoundError({ workspaceId: input.workspaceId }))
      }

      yield* recordWorkspaceDeletedAuditEffect(auditService, {
        actor,
        workspace,
      })

      return {
        deleted: true,
        workspaceId: input.workspaceId,
      } satisfies DeleteWorkspaceResult
    })
  )

  return result
})

const getWorkspaceEffect = Effect.fn("workspaces.service.get")(function* (
  actor: WorkspaceActorContext,
  input: { readonly workspaceId: string }
) {
  const organizationId = yield* requireOrganizationActorEffect(actor)
  const repositoryProvider = yield* WorkspacesRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()

  const record = yield* repository.findWorkspaceByIdEffect({
    organizationId,
    workspaceId: input.workspaceId,
  })

  if (!record) {
    return yield* Effect.fail(new WorkspaceNotFoundError({ workspaceId: input.workspaceId }))
  }

  yield* requireWorkspaceActionAccessEffect({
    actionId: "workspaces.get",
    authorization: actor.authorization,
    getRepositoryEffect: repositoryProvider.getRepositoryEffect,
    organizationId,
    workspaceId: record.id,
  })

  return record
})

const listWorkspacesEffect = Effect.fn("workspaces.service.list")(function* (
  actor: WorkspaceActorContext,
  input: ListWorkspacesInput
) {
  const organizationId = input.organizationId ?? (yield* requireOrganizationActorEffect(actor))
  const scopedWorkspaceId = getActorWorkspaceScope(actor)

  yield* assertOrganizationAccessEffect(actor, organizationId)
  const repositoryProvider = yield* WorkspacesRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()

  yield* requireWorkspaceActionAccessEffect({
    actionId: "workspaces.list",
    authorization: actor.authorization,
    getRepositoryEffect: repositoryProvider.getRepositoryEffect,
    organizationId,
    workspaceId: scopedWorkspaceId,
  })

  if (scopedWorkspaceId !== null && scopedWorkspaceId.length > 0) {
    const workspace = yield* repository.findWorkspaceByIdEffect({
      organizationId,
      workspaceId: scopedWorkspaceId,
    })
    const workspaces = workspace ? [workspace] : []

    return {
      workspaces,
      total: workspaces.length,
    } satisfies ListWorkspacesResult
  }

  const workspaces = yield* repository.listWorkspacesEffect({
    organizationId,
  })

  return {
    workspaces,
    total: workspaces.length,
  } satisfies ListWorkspacesResult
})

const getWorkspaceSummaryEffect = Effect.fn("workspaces.service.getSummary")(function* (
  actor: WorkspaceActorContext,
  input: ListWorkspacesInput
) {
  const organizationId = input.organizationId ?? (yield* requireOrganizationActorEffect(actor))
  const scopedWorkspaceId = getActorWorkspaceScope(actor)

  yield* assertOrganizationAccessEffect(actor, organizationId)
  const repositoryProvider = yield* WorkspacesRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()

  yield* requireWorkspaceActionAccessEffect({
    actionId: "workspaces.list",
    authorization: actor.authorization,
    getRepositoryEffect: repositoryProvider.getRepositoryEffect,
    organizationId,
    workspaceId: scopedWorkspaceId,
  })

  if (scopedWorkspaceId !== null && scopedWorkspaceId.length > 0) {
    const workspace = yield* repository.findWorkspaceByIdEffect({
      organizationId,
      workspaceId: scopedWorkspaceId,
    })
    const workspaces = workspace ? [workspace] : []

    return {
      workspaces,
      total: workspaces.length,
    } satisfies ListWorkspacesResult
  }

  return yield* repository.getWorkspaceSummaryEffect({ organizationId })
})

const updateWorkspaceEffect = Effect.fn("workspaces.service.update")(function* (
  actor: WorkspaceActorContext,
  input: { readonly workspaceId: string; readonly values: UpdateWorkspaceInput }
) {
  yield* assertWorkspaceUpdateValuesEffect(input.values)

  const organizationId = yield* requireOrganizationActorEffect(actor)
  const repositoryProvider = yield* WorkspacesRepositoryProvider
  const resolvedRepository = yield* repositoryProvider.getRepositoryEffect()

  const targetWorkspace = yield* resolvedRepository.findWorkspaceByIdEffect({
    organizationId,
    workspaceId: input.workspaceId,
  })

  if (!targetWorkspace) {
    return yield* Effect.fail(new WorkspaceNotFoundError({ workspaceId: input.workspaceId }))
  }

  yield* requireWorkspaceActionAccessEffect({
    actionId: "workspaces.update",
    authorization: actor.authorization,
    getRepositoryEffect: repositoryProvider.getRepositoryEffect,
    organizationId,
    workspaceId: targetWorkspace.id,
  })

  const runLifecycleTransactionEffect = yield* WorkspacesLifecycleTransactionRunnerService
  const values = {
    ...input.values,
  } satisfies UpdateWorkspaceRecordInput
  const record = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
    Effect.gen(function* () {
      const workspace = yield* repository.updateWorkspaceEffect({
        organizationId,
        workspaceId: input.workspaceId,
        values,
      })

      if (!workspace) {
        return yield* Effect.fail(new WorkspaceNotFoundError({ workspaceId: input.workspaceId }))
      }

      yield* recordWorkspaceUpdatedAuditEffect(auditService, {
        actor,
        updatedFields: getUpdatedWorkspaceFields(input.values),
        workspace,
      })

      return workspace
    })
  )

  return record
})

const assertWorkspaceUpdateValuesEffect = Effect.fn("workspaces.service.assertUpdateValues")(
  function* (values: UpdateWorkspaceInput) {
    if (
      values.description === undefined &&
      values.name === undefined &&
      values.slug === undefined
    ) {
      return yield* Effect.fail(new WorkspaceUpdateEmptyError())
    }
  }
)

function getUpdatedWorkspaceFields(values: UpdateWorkspaceInput): string[] {
  const fields: string[] = []

  if (values.description !== undefined) {
    fields.push("description")
  }

  if (values.name !== undefined) {
    fields.push("name")
  }

  if (values.slug !== undefined) {
    fields.push("slug")
  }

  return fields.sort()
}

const assertOrganizationAccessEffect = Effect.fn("workspaces.service.assertOrganizationAccess")(
  function* (actor: WorkspaceActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new WorkspaceOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

const requireOrganizationActorEffect = Effect.fn("workspaces.service.requireOrganizationActor")(
  function* (actor: WorkspaceActorContext) {
    if (actor.organizationId === null || actor.organizationId.length === 0) {
      return yield* Effect.fail(new WorkspaceOrganizationRequiredError())
    }

    return actor.organizationId
  }
)

function getActorWorkspaceScope(actor: WorkspaceActorContext): string | null {
  const workspaceId = actor.authorization.actor.workspaceId?.trim() ?? ""

  return workspaceId.length > 0 ? workspaceId : null
}
