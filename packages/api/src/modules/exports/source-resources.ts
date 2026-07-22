import { createAgentsService, type AgentsService } from "@repo/agents"
import { createDocumentsService, type DocumentsService } from "@repo/documents"
import { createEvidenceService, type EvidenceService } from "@repo/evidence"
import {
  createExportSourceResourceValidator,
  type ExportSourceResourceValidator,
} from "@repo/exports"
import { Effect } from "effect"

export type ApiExportSourceResourceOwnerServices = {
  readonly agents: Pick<AgentsService, "getAgentResourceLinkTargetEffect">
  readonly documents: Pick<DocumentsService, "getDocumentEffect">
  readonly evidence: Pick<EvidenceService, "getClaimLinkTargetEffect">
}

export function createApiExportSourceResourceValidator(
  services: Partial<ApiExportSourceResourceOwnerServices> = {}
): ExportSourceResourceValidator {
  const agents = services.agents ?? createAgentsService()
  const documents = services.documents ?? createDocumentsService()
  const evidence = services.evidence ?? createEvidenceService()

  return createExportSourceResourceValidator({
    agentArtifact: (input) =>
      agents.getAgentResourceLinkTargetEffect({
        organizationId: input.organizationId,
        resourceId: input.resourceId,
        resourceType: "agent_artifact",
      }),
    agentRun: (input) =>
      agents.getAgentResourceLinkTargetEffect({
        organizationId: input.organizationId,
        resourceId: input.resourceId,
        resourceType: "agent_run",
      }),
    document: (input) =>
      documents
        .getDocumentEffect({
          documentId: input.resourceId,
          organizationId: input.organizationId,
        })
        .pipe(
          Effect.map((record) => ({ organizationId: record.organizationId })),
          hideOwnerResource("DocumentsNotFoundError")
        ),
    evidenceClaim: (input) =>
      evidence.getClaimLinkTargetEffect({
        evidenceClaimId: input.resourceId,
        organizationId: input.organizationId,
      }),
  })
}

function hideOwnerResource(
  ...hiddenTags: readonly string[]
): <A, E extends { readonly _tag?: string }>(
  effect: Effect.Effect<A, E>
) => Effect.Effect<A | null, E> {
  return <A, E extends { readonly _tag?: string }>(effect: Effect.Effect<A, E>) =>
    effect.pipe(
      Effect.catch((error) =>
        hiddenTags.includes(error._tag ?? "") ? Effect.succeed(null) : Effect.fail(error)
      )
    )
}
