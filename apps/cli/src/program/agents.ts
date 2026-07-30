import { InvalidArgumentError } from "commander"

import {
  runAgentApprovalRequest,
  runAgentApprovalResolve,
  runAgentArtifactRecord,
  runAgentProfileCreate,
  runAgentRunCancel,
  runAgentRunComplete,
  runAgentRunFail,
  runAgentRunGet,
  runAgentRunList,
  runAgentRunStart,
  runAgentStepRecord,
  runAgentToolApprovalRequest,
  runAgentToolInvocationRecord,
  type AgentApprovalResolveOptions,
  type AgentArtifactRecordOptions,
  type AgentProfileCreateOptions,
  type AgentRunCancelOptions,
  type AgentRunFailOptions,
  type AgentRunListOptions,
  type AgentRunStartOptions,
  type AgentStepRecordOptions,
  type AgentToolApprovalRequestOptions,
  type AgentToolInvocationRecordOptions,
} from "../commands.js"
import {
  addApiOptions,
  collectValue,
  parseInteger,
  parseJson,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

type JsonObject = Record<string, unknown>
type JsonValue = unknown

export function registerAgentCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const agents = program
    .command("agents")
    .description("Exercise agent profile, run, approval, and artifact routes through the API.")

  addApiOptions(agents.command("create-profile"))
    .description("Create an agent profile through the API.")
    .requiredOption("--name <name>", "Agent profile name.")
    .requiredOption("--slug <slug>", "Stable agent profile slug.")
    .requiredOption("--default-model-profile <profile>", "Default model profile id.")
    .option("--description <description>", "Agent profile description.")
    .option("--instructions-version <version>", "Instructions version id.")
    .option("--metadata-json <json>", "Agent profile metadata JSON object.", parseJsonObject)
    .action(async (options: AgentProfileCreateCommandOptions) => {
      await writeResult(
        runAgentProfileCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          defaultModelProfile: options.defaultModelProfile,
          description: options.description,
          instructionsVersion: options.instructionsVersion,
          metadataJson: options.metadataJson,
          name: options.name,
          slug: options.slug,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("start-run"))
    .description("Start an agent run through the API.")
    .requiredOption("--objective <objective>", "Agent run objective.")
    .requiredOption("--origin <origin>", "Agent run origin.", parseRunOrigin)
    .option("--agent-profile-id <id>", "Agent profile id.")
    .option("--model-profile <profile>", "Model profile id.")
    .option("--workspace-id <id>", "Workspace id.")
    .option("--chat-id <id>", "Linked chat id.")
    .option("--chat-stream-id <id>", "Linked chat stream id.")
    .option("--trigger-message-id <id>", "Triggering chat message id.")
    .option("--workflow-run-id <id>", "Linked workflow run id.")
    .option("--request-id <id>", "External request id.")
    .option("--correlation-id <id>", "External correlation id.")
    .option("--idempotency-key <key>", "Idempotency key.")
    .option("--allowed-tool-id <id>", "Allowed tool id.", collectValue, [])
    .option("--permission <permission>", "Permission snapshot value.", collectValue, [])
    .option("--policy-json <json>", "Run policy JSON object.", parseJsonObject)
    .option("--approval-policy-json <json>", "Approval policy JSON object.", parseJsonObject)
    .option("--budget-json <json>", "Budget JSON object.", parseJsonObject)
    .action(async (options: AgentRunStartCommandOptions) => {
      await writeResult(
        runAgentRunStart({
          ...resolveCommandOptions(commandOptions, program, options),
          agentProfileId: options.agentProfileId,
          allowedToolIds: optionalArray(options.allowedToolId),
          approvalPolicyJson: options.approvalPolicyJson,
          budgetJson: options.budgetJson,
          chatId: options.chatId,
          chatStreamId: options.chatStreamId,
          correlationId: options.correlationId,
          idempotencyKey: options.idempotencyKey,
          modelProfile: options.modelProfile,
          objective: options.objective,
          origin: options.origin,
          permissions: optionalArray(options.permission),
          policyJson: options.policyJson,
          requestId: options.requestId,
          triggerMessageId: options.triggerMessageId,
          workflowRunId: options.workflowRunId,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("list-runs"))
    .description("List agent runs through the API.")
    .option("--cursor <cursor>", "Opaque continuation cursor.")
    .option("--workspace-id <id>", "Workspace id filter.")
    .option("--status <status>", "Agent run status filter.", parseRunStatus)
    .option("--limit <count>", "Maximum runs to return.", parsePositiveInteger)
    .action(async (options: AgentRunListCommandOptions) => {
      await writeResult(
        runAgentRunList({
          ...resolveCommandOptions(commandOptions, program, options),
          cursor: options.cursor,
          limit: options.limit,
          status: options.status,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("get-run"))
    .description("Get an agent run through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .action(async (options: AgentRunIdCommandOptions) => {
      await writeResult(
        runAgentRunGet({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("record-step"))
    .description("Record an agent run step through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .requiredOption("--sequence <number>", "Step sequence.", parseInteger)
    .requiredOption("--kind <kind>", "Step kind.", parseStepKind)
    .requiredOption("--status <status>", "Step status.", parseStepStatus)
    .requiredOption("--title <title>", "Step title.")
    .option("--summary <summary>", "Step summary.")
    .option("--started-at <timestamp>", "Step start timestamp.")
    .option("--completed-at <timestamp>", "Step completion timestamp.")
    .option("--failed-at <timestamp>", "Step failure timestamp.")
    .option("--error-code <code>", "Step error code.")
    .option("--error-message <message>", "Step error message.")
    .option("--tool-invocation-id <id>", "Linked tool invocation id.")
    .option("--approval-request-id <id>", "Linked approval request id.")
    .option("--ai-generation-id <id>", "Linked AI generation id.")
    .option("--metadata-json <json>", "Step metadata JSON object.", parseJsonObject)
    .action(async (options: AgentStepRecordCommandOptions) => {
      await writeResult(
        runAgentStepRecord({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          approvalRequestId: options.approvalRequestId,
          completedAt: options.completedAt,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
          failedAt: options.failedAt,
          kind: options.kind,
          metadataJson: options.metadataJson,
          sequence: options.sequence,
          startedAt: options.startedAt,
          status: options.status,
          summary: options.summary,
          title: options.title,
          toolInvocationId: options.toolInvocationId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("record-tool-invocation"))
    .description("Record an agent tool invocation through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .requiredOption("--tool-id <id>", "Stable tool id.")
    .option("--tool-name <name>", "AI SDK tool name.")
    .option("--tool-call-id <id>", "Provider tool call id.")
    .option("--status <status>", "Tool invocation status.", parseToolInvocationStatus)
    .option(
      "--approval-required [value]",
      "Set whether the invocation requires approval. Pass true or false.",
      parseOptionalBoolean
    )
    .option("--started-at <timestamp>", "Invocation start timestamp.")
    .option("--completed-at <timestamp>", "Invocation completion timestamp.")
    .option("--failed-at <timestamp>", "Invocation failure timestamp.")
    .option("--canceled-at <timestamp>", "Invocation cancellation timestamp.")
    .option("--denied-at <timestamp>", "Invocation denial timestamp.")
    .option("--error-code <code>", "Invocation error code.")
    .option("--error-message <message>", "Invocation error message.")
    .option("--ai-generation-id <id>", "Linked AI generation id.")
    .option("--input-json <json>", "Tool input JSON value.", parseJsonValue)
    .option("--output-json <json>", "Tool output JSON value.", parseJsonValue)
    .option("--input-hash <hash>", "Tool input hash.")
    .option("--output-hash <hash>", "Tool output hash.")
    .option("--redacted-input-json <json>", "Redacted input JSON object.", parseJsonObject)
    .option("--redacted-output-json <json>", "Redacted output JSON object.", parseJsonObject)
    .action(async (options: AgentToolInvocationRecordCommandOptions) => {
      await writeResult(
        runAgentToolInvocationRecord({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          approvalRequired: options.approvalRequired,
          canceledAt: options.canceledAt,
          completedAt: options.completedAt,
          deniedAt: options.deniedAt,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
          failedAt: options.failedAt,
          input: options.inputJson,
          inputHash: options.inputHash,
          output: options.outputJson,
          outputHash: options.outputHash,
          redactedInputJson: options.redactedInputJson,
          redactedOutputJson: options.redactedOutputJson,
          startedAt: options.startedAt,
          status: options.status,
          toolCallId: options.toolCallId,
          toolId: options.toolId,
          toolName: options.toolName,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("request-approval"))
    .description("Request approval for an agent run through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .requiredOption("--reason <reason>", "Approval reason.")
    .option("--tool-invocation-id <id>", "Linked tool invocation id.")
    .option("--expires-at <timestamp>", "Approval expiry timestamp.")
    .option("--metadata-json <json>", "Approval metadata JSON object.", parseJsonObject)
    .action(async (options: AgentApprovalRequestCommandOptions) => {
      await writeResult(
        runAgentApprovalRequest({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          expiresAt: options.expiresAt,
          metadataJson: options.metadataJson,
          reason: options.reason,
          toolInvocationId: options.toolInvocationId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("request-tool-approval"))
    .description("Record a tool call and request approval through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .requiredOption("--tool-call-id <id>", "Provider tool call id.")
    .requiredOption("--tool-id <id>", "Stable tool id.")
    .requiredOption("--reason <reason>", "Approval reason.")
    .option("--tool-name <name>", "AI SDK tool name.")
    .option("--ai-generation-id <id>", "Linked AI generation id.")
    .option("--expires-at <timestamp>", "Approval expiry timestamp.")
    .option("--input-json <json>", "Tool input JSON value.", parseJsonValue)
    .option("--input-hash <hash>", "Tool input hash.")
    .option("--metadata-json <json>", "Approval metadata JSON object.", parseJsonObject)
    .option("--redacted-input-json <json>", "Redacted input JSON object.", parseJsonObject)
    .action(async (options: AgentToolApprovalRequestCommandOptions) => {
      await writeResult(
        runAgentToolApprovalRequest({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          aiGenerationId: options.aiGenerationId,
          expiresAt: options.expiresAt,
          input: options.inputJson,
          inputHash: options.inputHash,
          metadataJson: options.metadataJson,
          reason: options.reason,
          redactedInputJson: options.redactedInputJson,
          toolCallId: options.toolCallId,
          toolId: options.toolId,
          toolName: options.toolName,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("resolve-approval"))
    .description("Resolve an agent approval through the API.")
    .requiredOption("--approval-request-id <id>", "Approval request id.")
    .requiredOption("--status <status>", "Resolved approval status.", parseResolvedApprovalStatus)
    .option("--resolved-by-user-id <id>", "Resolving user id.")
    .action(async (options: AgentApprovalResolveCommandOptions) => {
      await writeResult(
        runAgentApprovalResolve({
          ...resolveCommandOptions(commandOptions, program, options),
          approvalRequestId: options.approvalRequestId,
          resolvedByUserId: options.resolvedByUserId,
          status: options.status,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("record-artifact"))
    .description("Record an agent artifact through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .requiredOption("--artifact-type <type>", "Artifact type.")
    .requiredOption("--resource-type <type>", "Linked resource type.")
    .requiredOption("--resource-id <id>", "Linked resource id.")
    .option("--label <label>", "Artifact label.")
    .option("--document-id <id>", "Linked document id.")
    .option("--chat-message-id <id>", "Linked chat message id.")
    .option("--storage-object-id <id>", "Linked storage object id.")
    .option("--metadata-json <json>", "Artifact metadata JSON object.", parseJsonObject)
    .action(async (options: AgentArtifactRecordCommandOptions) => {
      await writeResult(
        runAgentArtifactRecord({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          artifactType: options.artifactType,
          chatMessageId: options.chatMessageId,
          documentId: options.documentId,
          label: options.label,
          metadataJson: options.metadataJson,
          resourceId: options.resourceId,
          resourceType: options.resourceType,
          storageObjectId: options.storageObjectId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("complete-run"))
    .description("Complete an agent run through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .action(async (options: AgentRunIdCommandOptions) => {
      await writeResult(
        runAgentRunComplete({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("fail-run"))
    .description("Fail an agent run through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .requiredOption("--error-message <message>", "Failure message.")
    .option("--error-code <code>", "Failure code.")
    .action(async (options: AgentRunFailCommandOptions) => {
      await writeResult(
        runAgentRunFail({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
        }),
        stdout
      )
    })

  addApiOptions(agents.command("cancel-run"))
    .description("Cancel an agent run through the API.")
    .requiredOption("--agent-run-id <id>", "Agent run id.")
    .option("--error-message <message>", "Cancellation message.")
    .option("--error-code <code>", "Cancellation code.")
    .action(async (options: AgentRunCancelCommandOptions) => {
      await writeResult(
        runAgentRunCancel({
          ...resolveCommandOptions(commandOptions, program, options),
          agentRunId: options.agentRunId,
          errorCode: options.errorCode,
          errorMessage: options.errorMessage,
        }),
        stdout
      )
    })
}

type AgentProfileCreateCommandOptions = ApiOptionValues &
  Pick<
    AgentProfileCreateOptions,
    "defaultModelProfile" | "description" | "instructionsVersion" | "metadataJson" | "name" | "slug"
  >

type AgentRunStartCommandOptions = ApiOptionValues &
  Omit<AgentRunStartOptions, "allowedToolIds" | "apiKey" | "apiUrl" | "direct" | "permissions"> & {
    allowedToolId: string[]
    permission: string[]
  }

type AgentRunListCommandOptions = ApiOptionValues &
  Pick<AgentRunListOptions, "cursor" | "limit" | "status" | "workspaceId">

type AgentRunIdCommandOptions = ApiOptionValues & {
  agentRunId: string
}

type AgentStepRecordCommandOptions = ApiOptionValues &
  Pick<
    AgentStepRecordOptions,
    | "agentRunId"
    | "aiGenerationId"
    | "approvalRequestId"
    | "completedAt"
    | "errorCode"
    | "errorMessage"
    | "failedAt"
    | "kind"
    | "metadataJson"
    | "sequence"
    | "startedAt"
    | "status"
    | "summary"
    | "title"
    | "toolInvocationId"
  >

type AgentToolInvocationRecordCommandOptions = ApiOptionValues &
  Pick<
    AgentToolInvocationRecordOptions,
    | "agentRunId"
    | "aiGenerationId"
    | "approvalRequired"
    | "canceledAt"
    | "completedAt"
    | "deniedAt"
    | "errorCode"
    | "errorMessage"
    | "failedAt"
    | "inputHash"
    | "outputHash"
    | "redactedInputJson"
    | "redactedOutputJson"
    | "startedAt"
    | "status"
    | "toolCallId"
    | "toolId"
    | "toolName"
  > & {
    inputJson?: JsonValue
    outputJson?: JsonValue
  }

type AgentApprovalRequestCommandOptions = ApiOptionValues & {
  agentRunId: string
  expiresAt?: string
  metadataJson?: JsonObject
  reason: string
  toolInvocationId?: string
}

type AgentToolApprovalRequestCommandOptions = ApiOptionValues &
  Pick<
    AgentToolApprovalRequestOptions,
    | "agentRunId"
    | "aiGenerationId"
    | "expiresAt"
    | "inputHash"
    | "metadataJson"
    | "reason"
    | "redactedInputJson"
    | "toolCallId"
    | "toolId"
    | "toolName"
  > & {
    inputJson?: JsonValue
  }

type AgentApprovalResolveCommandOptions = ApiOptionValues &
  Pick<AgentApprovalResolveOptions, "approvalRequestId" | "resolvedByUserId" | "status">

type AgentArtifactRecordCommandOptions = ApiOptionValues &
  Pick<
    AgentArtifactRecordOptions,
    | "agentRunId"
    | "artifactType"
    | "chatMessageId"
    | "documentId"
    | "label"
    | "metadataJson"
    | "resourceId"
    | "resourceType"
    | "storageObjectId"
  >

type AgentRunFailCommandOptions = ApiOptionValues &
  Pick<AgentRunFailOptions, "agentRunId" | "errorCode" | "errorMessage">

type AgentRunCancelCommandOptions = ApiOptionValues &
  Pick<AgentRunCancelOptions, "agentRunId" | "errorCode" | "errorMessage">

function parseRunOrigin(value: string): AgentRunStartOptions["origin"] {
  return parseEnum(
    value,
    ["chat", "workflow", "cron", "api", "system"],
    "Expected origin to be chat, workflow, cron, api, or system."
  )
}

function parseRunStatus(value: string): NonNullable<AgentRunListOptions["status"]> {
  return parseEnum(
    value,
    ["pending", "running", "waiting_for_approval", "completed", "failed", "canceled"],
    "Expected status to be pending, running, waiting_for_approval, completed, failed, or canceled."
  )
}

function parseStepKind(value: string): AgentStepRecordOptions["kind"] {
  return parseEnum(
    value,
    ["model_call", "tool_call", "tool_result", "approval", "artifact", "message", "system"],
    "Expected step kind to be model_call, tool_call, tool_result, approval, artifact, message, or system."
  )
}

function parseStepStatus(value: string): AgentStepRecordOptions["status"] {
  return parseEnum(
    value,
    ["pending", "running", "completed", "failed", "skipped"],
    "Expected step status to be pending, running, completed, failed, or skipped."
  )
}

function parseToolInvocationStatus(value: string): AgentToolInvocationRecordOptions["status"] {
  return parseEnum(
    value,
    ["pending", "waiting_for_approval", "running", "completed", "failed", "denied", "canceled"],
    "Expected tool invocation status to be pending, waiting_for_approval, running, completed, failed, denied, or canceled."
  )
}

function parseResolvedApprovalStatus(value: string): AgentApprovalResolveOptions["status"] {
  return parseEnum(
    value,
    ["approved", "denied", "expired", "canceled"],
    "Expected resolved approval status to be approved, denied, expired, or canceled."
  )
}

function parseJsonValue(value: string): JsonValue {
  return parseJson(value)
}

function parseOptionalBoolean(value?: string): boolean {
  if (value === undefined) {
    return true
  }

  return (
    parseEnum(value, ["true", "false"], "Expected approval-required to be true or false.") ===
    "true"
  )
}

function parseJsonObject(value: string): JsonObject {
  const parsed = parseJson(value)

  if (!isJsonObject(parsed)) {
    throw new InvalidArgumentError("Expected a JSON object.")
  }

  return parsed
}

function parseEnum<const T extends readonly string[]>(
  value: string,
  values: T,
  message: string
): T[number] {
  if (values.includes(value)) {
    return value
  }

  throw new InvalidArgumentError(message)
}

function optionalArray(values: string[]): string[] | undefined {
  return values.length > 0 ? values : undefined
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
