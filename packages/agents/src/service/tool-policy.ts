import { createHash } from "node:crypto"

import { Effect } from "effect"

import type { ToolDescriptor, ToolsService } from "@repo/tools"

import {
  type AgentJsonObject,
  type AgentOrganizationContext,
  agentPermissionSnapshotResourceType,
  type AgentToolInvocationStatus,
} from "../agents.js"
import {
  AgentsInputError,
  AgentsNotFoundError,
  AgentsToolApprovalRequiredError,
  AgentsToolPermissionError,
  AgentsToolRegistryError,
} from "../errors.js"
import type {
  AgentPermissionSnapshotRecord,
  AgentsRepository,
  AgentRunRecord,
} from "../repository/index.js"
import type { RecordAgentToolInvocationInput } from "./types.js"
import { assertRecordWorkspaceScopeEffect } from "./scope.js"

type AgentsToolPolicyRepository = Pick<AgentsRepository, "findAgentPermissionSnapshotByRunIdEffect">

export const registeredToolApprovalPolicyDecision = Symbol(
  "agents.registeredToolApprovalPolicyDecision"
)

const preparedToolInputHashPrefix = "sha256:prepared-input-v1:"

export const getToolDescriptorEffect = Effect.fn("agents.service.getToolDescriptor")(function* (
  toolsService: ToolsService,
  toolId: string
) {
  const tool = yield* getRegisteredToolEffect(toolsService, toolId)

  return {
    description: tool.descriptor.description,
    id: tool.descriptor.id,
    needsApproval: tool.descriptor.needsApproval,
    requiredActionIds: [...tool.descriptor.requiredActionIds],
    requiredPermissions: tool.descriptor.requiredPermissions.map((requirement) => ({
      permissions: [...requirement.permissions],
      resource: requirement.resource,
    })),
    strict: tool.descriptor.strict,
    toolName: tool.descriptor.toolName,
  } satisfies ToolDescriptor
})

export const getRegisteredToolEffect = Effect.fn("agents.service.getRegisteredTool")(function* (
  toolsService: ToolsService,
  toolId: string
) {
  return yield* toolsService.getToolEffect(toolId).pipe(
    Effect.mapError(
      (cause) =>
        new AgentsToolRegistryError({
          cause,
          operation: "getTool",
          toolId,
        })
    )
  )
})

export const assertToolNameMatchesDescriptorEffect = Effect.fn("agents.service.assertToolName")(
  function* (descriptor: ToolDescriptor, toolName: string | null) {
    if (toolName === null) {
      return
    }

    if (toolName.trim().length === 0) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "toolName",
          message: "toolName must be non-empty when provided.",
        })
      )
    }

    if (descriptor.toolName !== toolName) {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "toolName",
          message: `Tool ${descriptor.id} must use AI SDK tool name ${descriptor.toolName}.`,
        })
      )
    }
  }
)

export const getRunPermissionSnapshotEffect = Effect.fn("agents.service.getPermissionSnapshot")(
  function* (
    repository: AgentsToolPolicyRepository,
    context: AgentOrganizationContext,
    agentRunId: string
  ) {
    const snapshot = yield* repository.findAgentPermissionSnapshotByRunIdEffect({
      agentRunId,
      organizationId: context.organizationId,
    })

    if (!snapshot) {
      return yield* Effect.fail(
        new AgentsNotFoundError({
          resourceId: agentRunId,
          resourceType: agentPermissionSnapshotResourceType,
        })
      )
    }

    yield* assertRecordWorkspaceScopeEffect(context, {
      resourceId: snapshot.id,
      resourceType: agentPermissionSnapshotResourceType,
      workspaceId: snapshot.workspaceId,
    })

    return snapshot
  }
)

export const assertToolAllowedEffect = Effect.fn("agents.service.assertToolAllowed")(function* (
  run: AgentRunRecord,
  toolId: string
) {
  if (!run.allowedToolIdsJson.includes(toolId)) {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "toolId",
        message: `Tool ${toolId} is not included in this run's allowed tool snapshot.`,
      })
    )
  }
})

export const assertToolPermissionsEffect = Effect.fn("agents.service.assertToolPermissions")(
  function* (permissionSnapshot: AgentPermissionSnapshotRecord, descriptor: ToolDescriptor) {
    const grantedPermissions = new Set(permissionSnapshot.permissionsJson)
    const missingPermissions = createRequiredToolPermissionKeys(descriptor).filter(
      (permission) => !grantedPermissions.has(permission)
    )

    if (missingPermissions.length > 0) {
      return yield* Effect.fail(
        new AgentsToolPermissionError({
          missingPermissions,
          toolId: descriptor.id,
        })
      )
    }
  }
)

export const resolveToolApprovalRequiredEffect = Effect.fn(
  "agents.service.resolveToolApprovalRequired"
)(function* (
  descriptor: ToolDescriptor,
  inputApprovalRequired: boolean | undefined,
  inputStatus: AgentToolInvocationStatus | undefined,
  registeredPolicyDecision = false
) {
  if (descriptor.needsApproval === true) {
    return true
  }

  if (inputStatus === "waiting_for_approval" && inputApprovalRequired === false) {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "approvalRequired",
        message:
          "Tool invocation approvalRequired cannot be false when status is waiting_for_approval.",
      })
    )
  }

  if (inputStatus === "waiting_for_approval") {
    return true
  }

  if (
    descriptor.needsApproval === "dynamic" &&
    inputApprovalRequired !== undefined &&
    registeredPolicyDecision !== true
  ) {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "approvalRequired",
        message: `Tool ${descriptor.id} requires a registered policy evaluation before recording an approval decision.`,
      })
    )
  }

  if (inputApprovalRequired !== undefined) {
    return inputApprovalRequired
  }

  if (descriptor.needsApproval === "dynamic") {
    return yield* Effect.fail(
      new AgentsInputError({
        field: "approvalRequired",
        message: `Tool ${descriptor.id} has dynamic approval requirements and must provide approvalRequired explicitly.`,
      })
    )
  }

  return false
})

export const resolveToolInvocationStatusEffect = Effect.fn(
  "agents.service.resolveToolInvocationStatus"
)(function* (
  descriptor: ToolDescriptor,
  inputStatus: AgentToolInvocationStatus | undefined,
  approvalRequired: boolean
) {
  const status = inputStatus ?? (approvalRequired ? "waiting_for_approval" : "pending")

  if (!approvalRequired) {
    if (status === "waiting_for_approval") {
      return yield* Effect.fail(
        new AgentsInputError({
          field: "status",
          message: "Tool invocation cannot wait for approval when approvalRequired is false.",
        })
      )
    }

    return status
  }

  if (status === "pending" || status === "waiting_for_approval") {
    return "waiting_for_approval"
  }

  return yield* Effect.fail(
    new AgentsToolApprovalRequiredError({
      status,
      toolId: descriptor.id,
    })
  )
})

export function createInvocationHash(
  input: RecordAgentToolInvocationInput,
  field: "input" | "output",
  redactedValue: AgentJsonObject | null | undefined
): string | null {
  if (Object.prototype.hasOwnProperty.call(input, field)) {
    return hashUnknown(Reflect.get(input, field))
  }

  if (redactedValue) {
    return hashUnknown(redactedValue)
  }

  return null
}

export function createPreparedToolInputHash(input: {
  readonly agentRunId: string
  readonly preparedInput: unknown
  readonly rawInput: unknown
  readonly toolId: string
}): string {
  const hash = hashUnknown({
    agentRunId: input.agentRunId,
    preparedInput: input.preparedInput,
    rawInput: input.rawInput,
    toolId: input.toolId,
  })

  return `${preparedToolInputHashPrefix}${hash.slice("sha256:".length)}`
}

export function isPreparedToolInputHash(value: string | null | undefined): boolean {
  return value?.startsWith(preparedToolInputHashPrefix) === true
}

export function createSanitizedToolErrorSummary(
  errorMessage: string | null,
  error: unknown
): string | null {
  const summary = errorMessage ?? summarizeUnknownError(error)

  if (summary === null || summary.length === 0) {
    return null
  }

  return truncateToolErrorSummary(redactSensitiveText(summary))
}

function createRequiredToolPermissionKeys(descriptor: ToolDescriptor): string[] {
  return descriptor.requiredPermissions.flatMap((requirement) =>
    requirement.permissions.map((permission) =>
      createToolPermissionKey(requirement.resource, permission)
    )
  )
}

function createToolPermissionKey(resource: string, permission: string): string {
  return `${resource}:${permission}`
}

function hashUnknown(value: unknown): string {
  const normalized = normalizeForHash(value)
  const serialized = JSON.stringify(normalized)
  const hash = createHash("sha256").update(serialized).digest("hex")

  return `sha256:${hash}`
}

function normalizeForHash(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (value === null) {
    return ["null"]
  }

  if (typeof value === "boolean") {
    return ["boolean", value]
  }

  if (typeof value === "number") {
    return ["number", normalizeNumberForHash(value)]
  }

  if (typeof value === "string") {
    return ["string", value]
  }

  if (typeof value === "bigint") {
    return ["bigint", value.toString()]
  }

  if (value === undefined) {
    return ["undefined"]
  }

  if (typeof value === "function") {
    return ["function", value.toString()]
  }

  if (typeof value === "symbol") {
    return ["symbol", value.description ?? null]
  }

  if (value instanceof Date) {
    return ["date", Number.isNaN(value.getTime()) ? "invalid" : value.toISOString()]
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return ["circular"]
    }

    seen.add(value)

    return ["array", value.map((item) => normalizeForHash(item, seen))]
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return ["circular"]
    }

    seen.add(value)

    const normalized: [string, unknown][] = []

    for (const key of Object.keys(value).sort()) {
      normalized.push([key, normalizeForHash(Reflect.get(value, key), seen)])
    }

    return ["object", normalized]
  }

  return ["unknown"]
}

function normalizeNumberForHash(value: number): string {
  if (Number.isNaN(value)) {
    return "nan"
  }

  if (value === Number.POSITIVE_INFINITY) {
    return "infinity"
  }

  if (value === Number.NEGATIVE_INFINITY) {
    return "-infinity"
  }

  if (Object.is(value, -0)) {
    return "-0"
  }

  return value.toString()
}

function isSensitiveHashKey(key: string): boolean {
  const normalized = key.toLowerCase()

  return (
    normalized.includes("authorization") ||
    normalized.includes("apikey") ||
    normalized.includes("api_key") ||
    normalized.includes("cookie") ||
    normalized.includes("credential") ||
    normalized.includes("password") ||
    normalized.includes("secret") ||
    normalized.includes("token")
  )
}

function summarizeUnknownError(error: unknown): string | null {
  if (error === undefined || error === null) {
    return null
  }

  if (error instanceof Error) {
    return `${error.name}: ${error.message}`
  }

  if (typeof error === "string") {
    return error
  }

  const serialized = JSON.stringify(normalizeForSummary(error))

  return serialized
}

function normalizeForSummary(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value
  }

  if (typeof value === "bigint") {
    return value.toString()
  }

  if (value === undefined || typeof value === "function" || typeof value === "symbol") {
    return null
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "Invalid Date" : value.toISOString()
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[circular]"
    }

    seen.add(value)
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeForSummary(item, seen))
  }

  if (typeof value === "object") {
    const normalized: Record<string, unknown> = {}

    for (const key of Object.keys(value).sort()) {
      normalized[key] = isSensitiveHashKey(key)
        ? "[redacted]"
        : normalizeForSummary(Reflect.get(value, key), seen)
    }

    return normalized
  }

  return null
}

function redactSensitiveText(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/[ep]k_(test|live)_[A-Za-z0-9_]+/g, "[redacted]")
    .replace(/sk_(test|live)_[A-Za-z0-9_]+/g, "[redacted]")
}

function truncateToolErrorSummary(value: string): string {
  const maxLength = 500

  if (value.length <= maxLength) {
    return value
  }

  return `${value.slice(0, maxLength)}...`
}
