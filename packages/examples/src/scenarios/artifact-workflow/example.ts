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

import { ExampleInputError, ExampleExecutionError } from "../../errors.js"
import { createResolvedExample } from "../../resolved-examples/index.js"
import type { ResolvedExample } from "../../resolved-examples/index.js"
import { artifactWorkflowExampleDate, artifactWorkflowExampleName } from "./definition.js"
import { createArtifactWorkflowCleanupHints, createArtifactWorkflowGraph } from "./graph.js"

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
  readonly resolvedExample: ResolvedExample<typeof artifactWorkflowExampleName>
  readonly organization: OrganizationInsert
  readonly user: UserInsert
  readonly workspace: WorkspaceRecord
}

export type ArtifactWorkflowExampleError = ExampleInputError | ExampleExecutionError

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
    const resolvedExample = createResolvedExample({
      cleanupHints: createArtifactWorkflowCleanupHints({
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
      createdAt: artifactWorkflowExampleDate,
      graph: createArtifactWorkflowGraph({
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
      id: options.resolvedExampleId ?? "resolved_example_artifact_workflow",
      metadataValues: {
        includesAgentTrail: Boolean(agentTrail),
        includesChatTrail: Boolean(chatTrail),
        parseRunId: document.parseRun.id,
        exampleVersion: 1,
      },
      name: artifactWorkflowExampleName,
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
          exampleName: artifactWorkflowExampleName,
        })
      )
}

function requireExampleRecordEffect<TRecord>(
  record: TRecord | undefined,
  field: string,
  message: string
): Effect.Effect<TRecord, ExampleInputError> {
  return record !== undefined
    ? Effect.succeed(record)
    : Effect.fail(
        new ExampleInputError({
          field,
          message,
        })
      )
}
