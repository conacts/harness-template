import { Effect } from "effect"

import { ExampleMaterializerTargetError } from "../../../errors.js"
import { artifactWorkflowExampleName } from "../definition.js"
import { materializeArtifactWorkflowAgentChatEffect } from "./agent-chat.js"
import { materializeArtifactWorkflowDocumentEvidenceEffect } from "./document-evidence.js"
import { materializeArtifactWorkflowExportEffect } from "./export-artifact.js"
import { materializeArtifactWorkflowIdentityEffect } from "./identity.js"
import { createMaterializedArtifactWorkflowResolvedExample } from "./resolved.js"
import { createArtifactWorkflowStorageService } from "./storage.js"
import { artifactWorkflowMaterializerTargetBrand } from "./types.js"
import type {
  ArtifactWorkflowMaterializerTarget,
  ArtifactWorkflowMaterializerTargetInput,
  MaterializedArtifactWorkflow,
  MaterializeArtifactWorkflowExampleInput,
} from "./types.js"

export type {
  ArtifactWorkflowMaterializerTarget,
  ArtifactWorkflowMaterializerTargetInput,
  DbClientModule,
  MaterializedArtifactWorkflow,
  MaterializeArtifactWorkflowExampleInput,
} from "./types.js"

export function createArtifactWorkflowMaterializerTarget(
  input: ArtifactWorkflowMaterializerTargetInput
): ArtifactWorkflowMaterializerTarget {
  const target = {
    [artifactWorkflowMaterializerTargetBrand]: true,
    databaseUrl: input.databaseUrl,
    harnessDatabaseName: input.harnessDatabaseName,
    harnessWorkspace: input.harnessWorkspace,
    nodeEnv: input.nodeEnv ?? null,
    safety: "local-development-only",
    vercelEnv: input.vercelEnv ?? null,
  } satisfies ArtifactWorkflowMaterializerTarget

  const error = validateArtifactWorkflowMaterializerTarget(target)

  if (error) {
    throw error
  }

  return target
}

export function createArtifactWorkflowMaterializerTargetEffect(
  input: ArtifactWorkflowMaterializerTargetInput
): Effect.Effect<ArtifactWorkflowMaterializerTarget, ExampleMaterializerTargetError> {
  return Effect.try({
    try: () => createArtifactWorkflowMaterializerTarget(input),
    catch: (cause) =>
      cause instanceof ExampleMaterializerTargetError
        ? cause
        : new ExampleMaterializerTargetError({
            code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
            message: cause instanceof Error ? cause.message : String(cause),
          }),
  })
}

export const materializeArtifactWorkflowExampleEffect = Effect.fn(
  "examples.local.materializeArtifactWorkflow"
)(function* (input: MaterializeArtifactWorkflowExampleInput) {
  yield* validateArtifactWorkflowMaterializerTargetEffect(input.target)
  yield* validateSourceResolvedExampleEffect(input.sourceResolvedExample)

  const identity = yield* materializeArtifactWorkflowIdentityEffect(input)
  const storageService = createArtifactWorkflowStorageService(input.runId)
  const documentEvidence = yield* materializeArtifactWorkflowDocumentEvidenceEffect({
    actor: identity.actor,
    auditContext: identity.auditContext,
    organizationId: identity.organizationRecord.id,
    runId: input.runId,
    storageService,
    userId: identity.userRecord.id,
    workspaceId: identity.workspace.id,
  })
  const exportResult = yield* materializeArtifactWorkflowExportEffect({
    actor: identity.actor,
    auditContext: identity.auditContext,
    documentEvidence,
    organizationId: identity.organizationRecord.id,
    runId: input.runId,
    storageService,
    userId: identity.userRecord.id,
    workspaceId: identity.workspace.id,
  })
  const agentChat = yield* materializeArtifactWorkflowAgentChatEffect({
    actor: identity.actor,
    auditContext: identity.auditContext,
    exportResult,
    organizationId: identity.organizationRecord.id,
    runId: input.runId,
    storageService,
    userId: identity.userRecord.id,
    workspaceId: identity.workspace.id,
  })
  const resolvedExample = createMaterializedArtifactWorkflowResolvedExample({
    agentChat,
    documentEvidence,
    exportResult,
    identity,
    runId: input.runId,
  })

  return {
    agentArtifact: agentChat.agentArtifact,
    agentPermissionSnapshot: agentChat.agentPermissionSnapshot,
    agentProfile: agentChat.agentProfile,
    agentRun: agentChat.agentRun,
    agentRunStep: agentChat.agentRunStep,
    agentToolInvocation: agentChat.agentToolInvocation,
    chat: agentChat.chat,
    chatAgentParticipant: agentChat.chatAgentParticipant,
    chatAssistantMessage: agentChat.chatAssistantMessage,
    chatStream: agentChat.chatStream,
    chatUserMessage: agentChat.chatUserMessage,
    chatUserParticipant: agentChat.chatUserParticipant,
    context: agentChat.context,
    document: documentEvidence.documentRecord,
    documentChunks: documentEvidence.documentChunks,
    evidenceClaim: documentEvidence.supportedClaim,
    exportArtifact: exportResult.exportArtifact,
    exportStorageObject: exportResult.exportStorageObject,
    member: identity.memberRecord,
    organization: identity.organizationRecord,
    resolvedExample,
    sourceStorageObject: documentEvidence.sourceStorageObject,
    user: identity.userRecord,
    workspace: identity.workspace,
  } satisfies MaterializedArtifactWorkflow
})

export function validateArtifactWorkflowMaterializerTargetEffect(
  target: unknown
): Effect.Effect<void, ExampleMaterializerTargetError> {
  const error = validateArtifactWorkflowMaterializerTarget(target)

  return error ? Effect.fail(error) : Effect.void
}

function validateArtifactWorkflowMaterializerTarget(
  target: unknown
): ExampleMaterializerTargetError | null {
  if (
    !isPropertyRecord(target) ||
    target[artifactWorkflowMaterializerTargetBrand] !== true ||
    target["safety"] !== "local-development-only"
  ) {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_UNVALIDATED",
      message: "Examples materialization requires a validated local/development target.",
    })
  }

  const databaseUrl = target["databaseUrl"]
  const harnessDatabaseName = target["harnessDatabaseName"]
  const harnessWorkspace = target["harnessWorkspace"]
  const nodeEnv = target["nodeEnv"]
  const vercelEnv = target["vercelEnv"]

  if (typeof databaseUrl !== "string" || databaseUrl.trim() === "") {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
      message: "Examples materialization target requires a database URL.",
    })
  }

  if (typeof harnessDatabaseName !== "string" || harnessDatabaseName.trim() === "") {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
      message: "Examples materialization target requires HARNESS_DATABASE_NAME.",
    })
  }

  let parsedDatabaseUrl: URL

  try {
    parsedDatabaseUrl = new URL(databaseUrl)
  } catch {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
      message: "Examples materialization target requires a valid PostgreSQL URL.",
    })
  }

  if (parsedDatabaseUrl.protocol !== "postgres:" && parsedDatabaseUrl.protocol !== "postgresql:") {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
      message: "Examples materialization requires a PostgreSQL database URL.",
    })
  }

  for (const queryParameter of parsedDatabaseUrl.searchParams.keys()) {
    if (queryParameter === "host" || queryParameter === "port") {
      return new ExampleMaterializerTargetError({
        code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
        message: "Examples materialization database URLs cannot override the host or port.",
      })
    }
  }

  if (!isLocalDatabaseHost(parsedDatabaseUrl.hostname)) {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
      message: "Examples materialization requires a local PostgreSQL host.",
    })
  }

  let databaseName: string

  try {
    databaseName = decodeURIComponent(parsedDatabaseUrl.pathname.replace(/^\//, ""))
  } catch {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
      message: "Examples materialization target requires a valid PostgreSQL URL.",
    })
  }

  if (databaseName !== harnessDatabaseName) {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
      message: "DATABASE_URL must select the exact HARNESS_DATABASE_NAME database.",
    })
  }

  if (typeof harnessWorkspace !== "string" || harnessWorkspace.trim() === "") {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
      message: "Examples materialization target requires a harness workspace.",
    })
  }

  if (nodeEnv === "production" || vercelEnv === "preview" || vercelEnv === "production") {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_UNSAFE",
      message:
        "Refusing to materialize examples in a shared deployment environment. Use local, test, or development configuration.",
    })
  }

  if (
    (nodeEnv !== null && nodeEnv !== "development" && nodeEnv !== "test") ||
    (vercelEnv !== null && vercelEnv !== "development")
  ) {
    return new ExampleMaterializerTargetError({
      code: "EXAMPLES_MATERIALIZER_TARGET_INVALID",
      message: "Examples materialization target contains invalid environment metadata.",
    })
  }

  return null
}

function isLocalDatabaseHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1" ||
    hostname === "host.docker.internal"
  )
}

function isPropertyRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

const requiredSourceResourceTypes = [
  "agent_run",
  "chat",
  "document",
  "document_chunk",
  "evidence_claim",
  "export_artifact",
  "organization",
  "storage_object",
  "user",
  "workspace",
] as const

function validateSourceResolvedExampleEffect(
  sourceResolvedExample: MaterializeArtifactWorkflowExampleInput["sourceResolvedExample"]
): Effect.Effect<void, Error> {
  if (sourceResolvedExample.name !== artifactWorkflowExampleName) {
    return Effect.fail(
      new Error(
        `Expected source resolved example "${artifactWorkflowExampleName}", got "${sourceResolvedExample.name}".`
      )
    )
  }

  const resourceTypes = new Set(
    sourceResolvedExample.graph.resources.map((resource) => resource.resourceType)
  )
  const missingResourceTypes = requiredSourceResourceTypes.filter(
    (resourceType) => !resourceTypes.has(resourceType)
  )

  if (missingResourceTypes.length > 0) {
    return Effect.fail(
      new Error(
        `Source resolved example is missing required resource types: ${missingResourceTypes.join(", ")}.`
      )
    )
  }

  return Effect.void
}
