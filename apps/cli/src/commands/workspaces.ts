import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import { failure, type CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

export type WorkspaceResponse = OperationResponse<"getWorkspace", 200>

export type WorkspaceListResponse = OperationResponse<"listWorkspaces", 200>

export type DeleteWorkspaceResponse = OperationResponse<"deleteWorkspace", 200>

export type WorkspaceListOptions = CommandOptions & OperationQuery<"listWorkspaces">

export type WorkspaceCreateOptions = CommandOptions & OperationRequestBody<"createWorkspace">

export type WorkspaceGetOptions = CommandOptions & OperationPathParams<"getWorkspace">

export type WorkspaceUpdateOptions = CommandOptions & {
  clearDescription?: boolean
} & OperationPathParams<"updateWorkspace"> &
  OperationRequestBody<"updateWorkspace">

export type WorkspaceDeleteOptions = CommandOptions & OperationPathParams<"deleteWorkspace">

export function runWorkspaceList(
  options: WorkspaceListOptions = {}
): Promise<CliResult<WorkspaceListResponse>> {
  return Effect.runPromise(runWorkspaceListEffect(options))
}

export function runWorkspaceCreate(
  options: WorkspaceCreateOptions
): Promise<CliResult<WorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceCreateEffect(options))
}

export function runWorkspaceGet(
  options: WorkspaceGetOptions
): Promise<CliResult<WorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceGetEffect(options))
}

export function runWorkspaceUpdate(
  options: WorkspaceUpdateOptions
): Promise<CliResult<WorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceUpdateEffect(options))
}

export function runWorkspaceDelete(
  options: WorkspaceDeleteOptions
): Promise<CliResult<DeleteWorkspaceResponse>> {
  return Effect.runPromise(runWorkspaceDeleteEffect(options))
}

const runWorkspaceListEffect = Effect.fn("cli.commands.workspaces.list")(function* (
  options: WorkspaceListOptions = {}
) {
  return yield* runApiOperationCommandEffect<WorkspaceListResponse>(
    "workspaces list",
    options,
    (client) =>
      client.workspaces.listEffect({
        organizationId: options.organizationId,
      })
  )
})

const runWorkspaceCreateEffect = Effect.fn("cli.commands.workspaces.create")(function* (
  options: WorkspaceCreateOptions
) {
  return yield* runApiOperationCommandEffect<WorkspaceResponse>(
    "workspaces create",
    options,
    (client) =>
      client.workspaces.createEffect({
        description: options.description,
        name: options.name,
        organizationId: options.organizationId,
        slug: options.slug,
      })
  )
})

const runWorkspaceGetEffect = Effect.fn("cli.commands.workspaces.get")(function* (
  options: WorkspaceGetOptions
) {
  return yield* runApiOperationCommandEffect<WorkspaceResponse>(
    "workspaces get",
    options,
    (client) =>
      client.workspaces.getEffect({
        workspaceId: options.workspaceId,
      })
  )
})

const runWorkspaceUpdateEffect = Effect.fn("cli.commands.workspaces.update")(function* (
  options: WorkspaceUpdateOptions
) {
  const values = buildWorkspaceUpdateBody(options)

  if (!values.ok) {
    return failure<WorkspaceResponse>({
      command: "workspaces update",
      error: {
        message: values.error,
      },
    })
  }

  return yield* runApiOperationCommandEffect<WorkspaceResponse>(
    "workspaces update",
    options,
    (client) =>
      client.workspaces.updateEffect({
        workspaceId: options.workspaceId,
        ...values.body,
      })
  )
})

const runWorkspaceDeleteEffect = Effect.fn("cli.commands.workspaces.delete")(function* (
  options: WorkspaceDeleteOptions
) {
  return yield* runApiOperationCommandEffect<DeleteWorkspaceResponse>(
    "workspaces delete",
    options,
    (client) =>
      client.workspaces.deleteEffect({
        workspaceId: options.workspaceId,
      })
  )
})

function buildWorkspaceUpdateBody(options: WorkspaceUpdateOptions):
  | {
      body: {
        description?: string | null
        name?: string
        slug?: string
      }
      ok: true
    }
  | {
      error: string
      ok: false
    } {
  if (options.description !== undefined && options.clearDescription === true) {
    return {
      error: "Pass either --description or --clear-description, not both.",
      ok: false,
    }
  }

  const body: {
    description?: string | null
    name?: string
    slug?: string
  } = {}

  if (options.name !== undefined) {
    body.name = options.name
  }

  if (options.slug !== undefined) {
    body.slug = options.slug
  }

  if (options.clearDescription === true) {
    body.description = null
  } else if (options.description !== undefined) {
    body.description = options.description
  }

  if (Object.keys(body).length === 0) {
    return {
      error: "Pass at least one workspace field to update.",
      ok: false,
    }
  }

  return {
    body,
    ok: true,
  }
}
