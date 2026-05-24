import type { CompletedAgentRunScenario } from "@repo/agents/testing"
import { createCompletedAgentRunScenarioEffect } from "@repo/agents/testing"
import type { PrivateChatTranscriptScenario } from "@repo/chat/testing"
import { createPrivateChatTranscriptScenarioEffect } from "@repo/chat/testing"
import type { MemberInsert, OrganizationInsert, UserInsert } from "@repo/db/testing"
import { buildMember, buildOrganization, buildUser } from "@repo/db/testing"
import type {
  ParsedTextDocumentScenario,
  ParsedTextDocumentScenarioChunkInput,
} from "@repo/documents/testing"
import { createParsedTextDocumentScenarioEffect } from "@repo/documents/testing"
import type { SupportedEvidenceClaimScenario } from "@repo/evidence/testing"
import {
  buildEvidenceCitationSourceRecord,
  createSupportedEvidenceClaimScenarioEffect,
} from "@repo/evidence/testing"
import type { CompletedMarkdownExportScenario } from "@repo/exports/testing"
import { createCompletedMarkdownExportScenarioEffect } from "@repo/exports/testing"
import type { WorkspaceRecord } from "@repo/workspaces"
import { buildWorkspaceRecord } from "@repo/workspaces/testing"
import { Effect } from "effect"

import { ExampleInputError, ExampleExecutionError } from "../errors.js"
import { createResolvedExample } from "../resolved-examples/index.js"
import type {
  ExampleCleanupHint,
  ExampleGraph,
  ExampleResourceReference,
  ResolvedExample,
} from "../resolved-examples/index.js"

export type CreateArtifactWorkflowExampleOptions = {
  readonly documentChunks?: readonly ParsedTextDocumentScenarioChunkInput[]
  readonly includeAgentTrail?: boolean
  readonly includeChatTrail?: boolean
  readonly resolvedExampleId?: string
  readonly organizationId?: string
  readonly ownerUserId?: string
  readonly workspaceId?: string
}

export type ArtifactWorkflowExample = {
  readonly adminMembership: MemberInsert
  readonly agentTrail: CompletedAgentRunScenario | null
  readonly chatTrail: PrivateChatTranscriptScenario | null
  readonly document: ParsedTextDocumentScenario
  readonly evidence: SupportedEvidenceClaimScenario
  readonly exportArtifact: CompletedMarkdownExportScenario
  readonly resolvedExample: ResolvedExample
  readonly organization: OrganizationInsert
  readonly user: UserInsert
  readonly workspace: WorkspaceRecord
}

export type ArtifactWorkflowExampleError = ExampleInputError | ExampleExecutionError

const artifactWorkflowDate = new Date("2026-01-01T00:00:00.000Z")

export function createArtifactWorkflowExampleEffect(
  options: CreateArtifactWorkflowExampleOptions = {}
): Effect.Effect<ArtifactWorkflowExample, ArtifactWorkflowExampleError> {
  return createArtifactWorkflowExampleUnsafeEffect(options).pipe(
    Effect.catch((error: unknown) => normalizeArtifactWorkflowErrorEffect(error))
  )
}

const createArtifactWorkflowExampleUnsafeEffect = Effect.fn("examples.createArtifactWorkflow")(
  function* (options: CreateArtifactWorkflowExampleOptions = {}) {
    const organizationId = options.organizationId ?? "org_example_artifact_workflow"
    const workspaceId = options.workspaceId ?? "workspace_example_artifact_workflow"
    const ownerUserId = options.ownerUserId ?? "user_example_artifact_workflow"
    const includeAgentTrail = options.includeAgentTrail ?? true
    const includeChatTrail = options.includeChatTrail ?? includeAgentTrail

    if (includeChatTrail && !includeAgentTrail) {
      return yield* Effect.fail(
        new ExampleInputError({
          field: "includeChatTrail",
          message: "Artifact workflow chat trail requires the agent trail.",
        })
      )
    }

    const organization = buildOrganization({
      id: organizationId,
      name: "Acme Security Review",
      slug: "acme-security-review",
    })
    const user = buildUser({
      email: "admin@acme-security-review.example.test",
      id: ownerUserId,
      name: "Acme Admin",
    })
    const adminMembership = buildMember({
      id: "member_example_artifact_workflow_admin",
      organizationId,
      role: "admin",
      userId: user.id,
    })
    const workspace = buildWorkspaceRecord({
      id: workspaceId,
      name: "Security Questionnaire",
      organizationId,
      slug: "security-questionnaire",
    })
    const document = yield* createParsedTextDocumentScenarioEffect({
      chunks: options.documentChunks,
      documentId: "doc_example_artifact_workflow",
      organizationId,
      parseRunId: "docparse_example_artifact_workflow",
      storageObjectId: "obj_example_artifact_workflow_source",
      title: "Security Policy",
      versionId: "docver_example_artifact_workflow",
    })
    const documentChunk = yield* requireExampleRecordEffect(
      document.chunks[0],
      "documentChunks",
      "Artifact workflow example requires at least one parsed document chunk."
    )
    const documentSourceSpan = yield* requireExampleRecordEffect(
      document.sourceSpans[0],
      "documentSourceSpans",
      "Artifact workflow example requires at least one document source span."
    )
    const evidence = yield* createSupportedEvidenceClaimScenarioEffect({
      claimId: "eclaim_example_artifact_workflow",
      claimText: "Customer data is encrypted at rest.",
      organizationId,
      source: buildEvidenceCitationSourceRecord({
        documentChunkId: documentChunk.id,
        documentId: document.document.id,
        documentSourceSpanId: documentSourceSpan.id,
        documentVersionId: document.version.id,
        organizationId,
      }),
      workspaceId,
    })
    const exportArtifact = yield* createCompletedMarkdownExportScenarioEffect({
      createdByUserId: user.id,
      markdown: {
        body: [
          "## Evidence",
          "",
          evidence.claim.claimText,
          "",
          `Citation: ${evidence.citation.quoteText ?? "See source document."}`,
        ].join("\n"),
        title: "Evidence Packet",
      },
      organizationId,
      sourceResourceId: evidence.claim.id,
      sourceResourceType: "evidence.claim",
      title: "Evidence Packet",
      workspaceId,
    })
    const agentTrail = includeAgentTrail
      ? yield* createCompletedAgentRunScenarioEffect({
          actorUserId: user.id,
          artifactLabel: exportArtifact.exportArtifact.title,
          artifactResourceId: exportArtifact.exportArtifact.id,
          artifactStorageObjectId: exportArtifact.storageObject.id,
          organizationId,
          toolId: "exports.create_markdown",
          toolName: "exports_create_markdown",
          workspaceId,
        })
      : null
    const chatTrail = includeChatTrail
      ? yield* createPrivateChatTranscriptScenarioEffect({
          agentProfileId: agentTrail?.profile.id,
          agentRunId: agentTrail?.completedRun.id,
          organizationId,
          ownerUserId: user.id,
          workspaceId,
        })
      : null
    const graph: ExampleGraph = {
      agentRunIds: agentTrail ? [agentTrail.completedRun.id] : [],
      chatIds: chatTrail ? [chatTrail.chat.id] : [],
      documentIds: [document.document.id],
      evidenceClaimIds: [evidence.claim.id],
      exportArtifactIds: [exportArtifact.exportArtifact.id],
      organizationId,
      resources: createArtifactWorkflowResources({
        adminMembership,
        agentTrail,
        chatTrail,
        document,
        evidence,
        exportArtifact,
        organization,
        user,
        workspace,
      }),
      storageObjectIds: [document.version.storageObjectId, exportArtifact.storageObject.id].filter(
        (storageObjectId): storageObjectId is string => Boolean(storageObjectId)
      ),
      userIds: [user.id],
      workspaceId,
    }
    const resolvedExample = createResolvedExample({
      cleanupHints: createArtifactWorkflowCleanupHints({
        adminMembership,
        agentTrail,
        chatTrail,
        document,
        evidence,
        exportArtifact,
        organizationId,
        userId: user.id,
        workspaceId,
      }),
      createdAt: artifactWorkflowDate,
      graph,
      id: options.resolvedExampleId ?? "resolved_example_artifact_workflow",
      metadataValues: {
        includesAgentTrail: Boolean(agentTrail),
        includesChatTrail: Boolean(chatTrail),
        parseRunId: document.parseRun.id,
        exampleVersion: 1,
      },
      name: "artifact-workflow",
    })

    return {
      adminMembership,
      agentTrail,
      chatTrail,
      document,
      evidence,
      exportArtifact,
      resolvedExample,
      organization,
      user,
      workspace,
    } satisfies ArtifactWorkflowExample
  }
)

function normalizeArtifactWorkflowErrorEffect(
  error: unknown
): Effect.Effect<never, ArtifactWorkflowExampleError> {
  return error instanceof ExampleInputError
    ? Effect.fail(error)
    : Effect.fail(
        new ExampleExecutionError({
          cause: error,
          exampleName: "artifact-workflow",
        })
      )
}

function createArtifactWorkflowResources(input: {
  readonly adminMembership: MemberInsert
  readonly agentTrail: CompletedAgentRunScenario | null
  readonly chatTrail: PrivateChatTranscriptScenario | null
  readonly document: ParsedTextDocumentScenario
  readonly evidence: SupportedEvidenceClaimScenario
  readonly exportArtifact: CompletedMarkdownExportScenario
  readonly organization: OrganizationInsert
  readonly user: UserInsert
  readonly workspace: WorkspaceRecord
}): readonly ExampleResourceReference[] {
  return [
    resource("organization", input.organization.id, input.organization.name),
    resource("user", input.user.id, input.user.email),
    resource("member", input.adminMembership.id),
    resource("workspace", input.workspace.id, input.workspace.name),
    resource("document", input.document.document.id, input.document.document.title),
    resource("document_version", input.document.version.id),
    resource("document_parse_run", input.document.parseRun.id),
    ...input.document.chunks.map((chunk) => resource("document_chunk", chunk.id)),
    ...input.document.sourceSpans.map((sourceSpan) =>
      resource("document_source_span", sourceSpan.id)
    ),
    resource("evidence_claim", input.evidence.claim.id),
    resource("evidence_citation", input.evidence.citation.id),
    resource(
      "export_artifact",
      input.exportArtifact.exportArtifact.id,
      input.exportArtifact.exportArtifact.title
    ),
    resource("storage_object", input.exportArtifact.storageObject.id),
    ...(input.chatTrail
      ? [
          resource("chat", input.chatTrail.chat.id, input.chatTrail.chat.title),
          resource("chat_message", input.chatTrail.userMessage.id),
          resource("chat_message", input.chatTrail.assistantMessage.id),
          resource("chat_stream", input.chatTrail.completedStream.id),
        ]
      : []),
    ...(input.agentTrail
      ? [
          resource("agent_profile", input.agentTrail.profile.id, input.agentTrail.profile.name),
          resource("agent_run", input.agentTrail.completedRun.id),
          resource("agent_tool_invocation", input.agentTrail.toolInvocation.id),
          resource("agent_approval_request", input.agentTrail.approval.id),
          resource("agent_artifact", input.agentTrail.artifact.id),
        ]
      : []),
  ]
}

function createArtifactWorkflowCleanupHints(input: {
  readonly adminMembership: MemberInsert
  readonly agentTrail: CompletedAgentRunScenario | null
  readonly chatTrail: PrivateChatTranscriptScenario | null
  readonly document: ParsedTextDocumentScenario
  readonly evidence: SupportedEvidenceClaimScenario
  readonly exportArtifact: CompletedMarkdownExportScenario
  readonly organizationId: string
  readonly userId: string
  readonly workspaceId: string
}): readonly ExampleCleanupHint[] {
  const cleanupHints: ExampleCleanupHint[] = [
    cleanupHint(10, "delete", "storage_object", input.exportArtifact.storageObject.id),
    cleanupHint(20, "delete", "export_artifact", input.exportArtifact.exportArtifact.id),
    cleanupHint(30, "delete", "evidence_citation", input.evidence.citation.id),
    cleanupHint(40, "delete", "evidence_claim", input.evidence.claim.id),
    cleanupHint(50, "delete", "document", input.document.document.id),
    cleanupHint(60, "delete", "workspace", input.workspaceId),
    cleanupHint(70, "delete", "member", input.adminMembership.id),
    cleanupHint(80, "delete", "user", input.userId),
    cleanupHint(90, "delete", "organization", input.organizationId),
  ]

  if (input.chatTrail) {
    cleanupHints.unshift(cleanupHint(5, "delete", "chat", input.chatTrail.chat.id))
  }

  if (input.agentTrail) {
    cleanupHints.unshift(cleanupHint(4, "delete", "agent_run", input.agentTrail.completedRun.id))
  }

  return cleanupHints
}

function resource(
  resourceType: string,
  resourceId: string,
  label?: string | null
): ExampleResourceReference {
  return {
    label: label ?? null,
    resourceId,
    resourceType,
  }
}

function cleanupHint(
  order: number,
  operation: ExampleCleanupHint["operation"],
  resourceType: string,
  resourceId: string
): ExampleCleanupHint {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}

function requireExampleRecordEffect<TRecord>(
  record: TRecord | undefined,
  field: string,
  message: string
): Effect.Effect<TRecord, ExampleInputError> {
  return record
    ? Effect.succeed(record)
    : Effect.fail(
        new ExampleInputError({
          field,
          message,
        })
      )
}
