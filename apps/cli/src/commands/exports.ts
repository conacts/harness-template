import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import { failure, type CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

type CreateExportRequest = OperationRequestBody<"createExport">
type JsonCreateExportRequest = Extract<CreateExportRequest, { format: "json" }>
type MarkdownCreateExportRequest = Extract<CreateExportRequest, { format: "markdown" }>

export type ExportResponse = OperationResponse<"createExport", 201>

export type ExportListResponse = OperationResponse<"listExports", 200>

export type ExportCreateOptions = CommandOptions & {
  inputJson?: JsonCreateExportRequest["input"]
  markdownBody?: string
  markdownTitle?: MarkdownCreateExportRequest["input"]["title"]
  sourceResourceId?: string
  sourceResourceType?: string
} & Omit<CreateExportRequest, "input" | "sourceResource"> &
  Partial<Pick<CreateExportRequest, "sourceResource">>

export type ExportListOptions = CommandOptions & OperationQuery<"listExports">

export type ExportGetOptions = CommandOptions &
  OperationPathParams<"getExport"> &
  OperationQuery<"getExport">

export type ExportCompleteOptions = CommandOptions &
  OperationPathParams<"completeExport"> &
  OperationRequestBody<"completeExport">

export type ExportFailOptions = CommandOptions &
  OperationPathParams<"failExport"> &
  OperationRequestBody<"failExport">

export function runExportCreate(options: ExportCreateOptions): Promise<CliResult<ExportResponse>> {
  return Effect.runPromise(runExportCreateEffect(options))
}

export function runExportList(options: ExportListOptions): Promise<CliResult<ExportListResponse>> {
  return Effect.runPromise(runExportListEffect(options))
}

export function runExportGet(options: ExportGetOptions): Promise<CliResult<ExportResponse>> {
  return Effect.runPromise(runExportGetEffect(options))
}

export function runExportComplete(
  options: ExportCompleteOptions
): Promise<CliResult<ExportResponse>> {
  return Effect.runPromise(runExportCompleteEffect(options))
}

export function runExportFail(options: ExportFailOptions): Promise<CliResult<ExportResponse>> {
  return Effect.runPromise(runExportFailEffect(options))
}

const runExportCreateEffect = Effect.fn("cli.commands.exports.create")(function* (
  options: ExportCreateOptions
) {
  const request = buildCreateExportRequest(options)

  if (!request.ok) {
    return failure<ExportResponse>({
      command: "exports create",
      error: {
        message: request.error,
      },
    })
  }

  return yield* runApiOperationCommandEffect<ExportResponse>("exports create", options, (client) =>
    client.exports.createEffect(request.value)
  )
})

const runExportListEffect = Effect.fn("cli.commands.exports.list")(function* (
  options: ExportListOptions
) {
  return yield* runApiOperationCommandEffect<ExportListResponse>(
    "exports list",
    options,
    (client) =>
      client.exports.listEffect({
        organizationId: options.organizationId,
        limit: options.limit,
        workspaceId: options.workspaceId,
      })
  )
})

const runExportGetEffect = Effect.fn("cli.commands.exports.get")(function* (
  options: ExportGetOptions
) {
  return yield* runApiOperationCommandEffect<ExportResponse>("exports get", options, (client) =>
    client.exports.getEffect({
      exportId: options.exportId,
      organizationId: options.organizationId,
    })
  )
})

const runExportCompleteEffect = Effect.fn("cli.commands.exports.complete")(function* (
  options: ExportCompleteOptions
) {
  return yield* runApiOperationCommandEffect<ExportResponse>(
    "exports complete",
    options,
    (client) =>
      client.exports.completeEffect({
        byteSize: options.byteSize,
        checksumSha256: options.checksumSha256,
        completedAt: options.completedAt,
        exportId: options.exportId,
        organizationId: options.organizationId,
        storageObjectId: options.storageObjectId,
      })
  )
})

const runExportFailEffect = Effect.fn("cli.commands.exports.fail")(function* (
  options: ExportFailOptions
) {
  return yield* runApiOperationCommandEffect<ExportResponse>("exports fail", options, (client) =>
    client.exports.failEffect({
      errorCode: options.errorCode,
      errorMessage: options.errorMessage,
      exportId: options.exportId,
      failedAt: options.failedAt,
      organizationId: options.organizationId,
    })
  )
})

function buildCreateExportRequest(options: ExportCreateOptions):
  | {
      ok: true
      value: CreateExportRequest
    }
  | {
      error: string
      ok: false
    } {
  const sourceResource = buildExportSourceResource(options)

  if (!sourceResource.ok) {
    return sourceResource
  }

  if (options.format === "json") {
    if (options.inputJson === undefined) {
      return {
        error: "Pass --input-json when --format json is used.",
        ok: false,
      }
    }

    if (options.markdownBody !== undefined || options.markdownTitle !== undefined) {
      return {
        error: "Pass markdown input only when --format markdown is used.",
        ok: false,
      }
    }

    return {
      ok: true,
      value: {
        createdByUserId: options.createdByUserId,
        fileName: options.fileName,
        format: "json",
        input: options.inputJson,
        metadataJson: options.metadataJson,
        organizationId: options.organizationId,
        sourceResource: sourceResource.value,
        title: options.title,
        workspaceId: options.workspaceId,
      },
    }
  }

  if (options.markdownBody === undefined) {
    return {
      error: "Pass --body when --format markdown is used.",
      ok: false,
    }
  }

  if (options.inputJson !== undefined) {
    return {
      error: "Pass JSON input only when --format json is used.",
      ok: false,
    }
  }

  return {
    ok: true,
    value: {
      createdByUserId: options.createdByUserId,
      fileName: options.fileName,
      format: "markdown",
      input: {
        body: options.markdownBody,
        title: options.markdownTitle,
      },
      metadataJson: options.metadataJson,
      organizationId: options.organizationId,
      sourceResource: sourceResource.value,
      title: options.title,
      workspaceId: options.workspaceId,
    },
  }
}

function buildExportSourceResource(options: ExportCreateOptions):
  | {
      ok: true
      value: CreateExportRequest["sourceResource"]
    }
  | {
      error: string
      ok: false
    } {
  if (options.sourceResourceId === undefined && options.sourceResourceType === undefined) {
    if (options.sourceResource === undefined) {
      return {
        error: "Pass both --source-resource-type and --source-resource-id.",
        ok: false,
      }
    }

    return {
      ok: true,
      value: options.sourceResource,
    }
  }

  if (options.sourceResourceId === undefined || options.sourceResourceType === undefined) {
    return {
      error: "Pass both --source-resource-type and --source-resource-id, or omit both.",
      ok: false,
    }
  }

  if (options.sourceResource !== undefined) {
    return {
      error: "Pass either sourceResource or --source-resource-type/--source-resource-id, not both.",
      ok: false,
    }
  }

  return {
    ok: true,
    value: {
      id: options.sourceResourceId,
      type: options.sourceResourceType,
    },
  }
}
