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
import { createExampleResourceKey, createResolvedExample } from "../resolved-examples/index.js"
import type {
  ExampleCleanupHintInput,
  ExampleGraphInput,
  ExampleResourceLifecycle,
  ExampleResourceReferenceInput,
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
    const graph: ExampleGraphInput = {
      agentRunIds: agentTrail ? [agentTrail.completedRun.id] : [],
      chatIds: chatTrail ? [chatTrail.chat.id] : [],
      documentIds: [document.document.id],
      evidenceClaimIds: [evidence.claim.id],
      exportArtifactIds: [exportArtifact.exportArtifact.id],
      organizationId,
      primaryResourceKey: createExampleResourceKey("workspace", workspace.id),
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
}): readonly ExampleResourceReferenceInput[] {
  return [
    resource("@repo/auth", "organization", input.organization.id, input.organization.name),
    resource("@repo/auth", "user", input.user.id, input.user.email),
    resource("@repo/auth", "member", input.adminMembership.id),
    resource("@repo/workspaces", "workspace", input.workspace.id, input.workspace.name),
    ...packageResources("@repo/documents", input.document.resources),
    ...packageResources("@repo/evidence", input.evidence.resources, (resource) =>
      resource.resourceType === "evidence_citation_source" ? "referenced" : "created"
    ),
    ...packageResources("@repo/exports", input.exportArtifact.resources),
    ...(input.chatTrail ? packageResources("@repo/chat", input.chatTrail.resources) : []),
    ...(input.agentTrail ? packageResources("@repo/agents", input.agentTrail.resources) : []),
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
}): readonly ExampleCleanupHintInput[] {
  return [
    ...(input.agentTrail ? offsetCleanupHints(input.agentTrail.cleanupHints, 0) : []),
    ...(input.chatTrail ? offsetCleanupHints(input.chatTrail.cleanupHints, 100) : []),
    ...offsetCleanupHints(input.exportArtifact.cleanupHints, 200),
    ...offsetCleanupHints(input.evidence.cleanupHints, 300),
    ...offsetCleanupHints(input.document.cleanupHints, 400),
    cleanupHint(1_000, "delete", "workspace", input.workspaceId),
    cleanupHint(1_010, "delete", "member", input.adminMembership.id),
    cleanupHint(1_020, "delete", "user", input.userId),
    cleanupHint(1_030, "delete", "organization", input.organizationId),
  ]
}

function resource(
  ownerPackage: string,
  resourceType: string,
  resourceId: string,
  label?: string | null
): ExampleResourceReferenceInput {
  return {
    label: label ?? null,
    lifecycle: "created",
    ownerPackage,
    resourceId,
    resourceType,
  }
}

function cleanupHint(
  order: number,
  operation: ExampleCleanupHintInput["operation"],
  resourceType: string,
  resourceId: string
): ExampleCleanupHintInput {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}

function offsetCleanupHints(
  cleanupHints: readonly ExampleCleanupHintInput[],
  offset: number
): readonly ExampleCleanupHintInput[] {
  return cleanupHints.map((hint) => ({
    ...hint,
    order: hint.order + offset,
  }))
}

function packageResources(
  ownerPackage: string,
  resources: readonly {
    readonly label?: string | null
    readonly resourceId: string
    readonly resourceType: string
  }[],
  resolveLifecycle: (resource: {
    readonly label?: string | null
    readonly resourceId: string
    readonly resourceType: string
  }) => ExampleResourceLifecycle = () => "created"
): readonly ExampleResourceReferenceInput[] {
  return resources.map((packageResource) => ({
    label: packageResource.label ?? null,
    lifecycle: resolveLifecycle(packageResource),
    ownerPackage,
    resourceId: packageResource.resourceId,
    resourceType: packageResource.resourceType,
  }))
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
