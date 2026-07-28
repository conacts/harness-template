import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import { EvidenceAuditRecordError } from "../errors.js"
import type { EvidenceCitationRecord, EvidenceClaimRecord } from "../repository.js"
import { evidenceAuditActions } from "./actions.js"

export type EvidenceAuditContext = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

export type ResolveEvidenceAuditActorInput = EvidenceAuditContext & {
  readonly createdByUserId?: string | null
}

export function resolveEvidenceAuditActor(input: ResolveEvidenceAuditActorInput): AuditActor {
  if (input.actor) {
    return input.actor
  }

  if (typeof input.createdByUserId === "string" && input.createdByUserId.length > 0) {
    return {
      id: input.createdByUserId,
      type: "user",
    }
  }

  return {
    type: "system",
  }
}

export function recordEvidenceClaimCreatedAuditEffect(
  auditService: AuditService,
  input: EvidenceAuditContext & {
    readonly claim: EvidenceClaimRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: evidenceAuditActions.claimCreated,
      actor: resolveEvidenceAuditActor({
        actor: input.actor,
        createdByUserId: input.claim.createdByUserId,
      }),
      context: input.context,
      metadata: {
        aiGenerationId: input.claim.aiGenerationId,
        claimKey: input.claim.claimKey,
        confidenceScore: input.claim.confidenceScore,
        sourceResourceId: input.claim.sourceResourceId,
        sourceResourceType: input.claim.sourceResourceType,
        supportStatus: input.claim.supportStatus,
        workspaceId: input.claim.workspaceId,
      },
      occurredAt: input.claim.createdAt,
      organizationId: input.claim.organizationId,
      outcome: "success",
      resource: {
        id: input.claim.id,
        type: "evidence_claim",
      },
    })
    .pipe(Effect.mapError((cause) => new EvidenceAuditRecordError({ cause })))
}

export function recordEvidenceCitationAttachedAuditEffect(
  auditService: AuditService,
  input: EvidenceAuditContext & {
    readonly citation: EvidenceCitationRecord
    readonly claim: EvidenceClaimRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: evidenceAuditActions.citationAttached,
      actor: resolveEvidenceAuditActor({
        actor: input.actor,
        createdByUserId: input.claim.createdByUserId,
      }),
      context: input.context,
      metadata: {
        aiGenerationId: input.citation.aiGenerationId,
        documentChunkId: input.citation.documentChunkId,
        documentId: input.citation.documentId,
        documentSourceSpanId: input.citation.documentSourceSpanId,
        documentVersionId: input.citation.documentVersionId,
        hasQuote: input.citation.quoteText !== null,
        quoteHash: input.citation.quoteHash,
        relation: input.citation.relation,
        workspaceId: input.citation.workspaceId,
      },
      occurredAt: input.citation.createdAt,
      organizationId: input.citation.organizationId,
      outcome: "success",
      resource: {
        id: input.citation.id,
        type: "evidence_citation",
      },
      target: {
        id: input.claim.id,
        type: "evidence_claim",
      },
    })
    .pipe(Effect.mapError((cause) => new EvidenceAuditRecordError({ cause })))
}

export function recordEvidenceSupportStatusUpdatedAuditEffect(
  auditService: AuditService,
  input: EvidenceAuditContext & {
    readonly claim: EvidenceClaimRecord
    readonly previousConfidenceScore: number | null
    readonly previousSupportStatus: string
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: evidenceAuditActions.supportStatusUpdated,
      actor: resolveEvidenceAuditActor({
        actor: input.actor,
        createdByUserId: input.claim.createdByUserId,
      }),
      context: input.context,
      metadata: {
        nextConfidenceScore: input.claim.confidenceScore,
        nextSupportStatus: input.claim.supportStatus,
        previousConfidenceScore: input.previousConfidenceScore,
        previousSupportStatus: input.previousSupportStatus,
        workspaceId: input.claim.workspaceId,
      },
      occurredAt: input.claim.updatedAt,
      organizationId: input.claim.organizationId,
      outcome: "success",
      resource: {
        id: input.claim.id,
        type: "evidence_claim",
      },
    })
    .pipe(Effect.mapError((cause) => new EvidenceAuditRecordError({ cause })))
}
