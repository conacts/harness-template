import { Effect } from "effect"

import { recordEvidenceCitationAttachedAuditEffect } from "../audit/index.js"
import { EvidenceCitationConflictError, EvidenceNotFoundError } from "../errors.js"
import type { EvidenceServiceDependencies } from "./dependencies.js"
import {
  evidenceCitationScopeAccessResource,
  requireAttachCitationAccessEffect,
  requireListCitationsAccessEffect,
} from "./access.js"
import type {
  AttachEvidenceCitationInput,
  EvidenceService,
  GetEvidenceCitationInput,
  ListEvidenceCitationsInput,
} from "./types.js"
import {
  defaultCitationListLimit,
  getEvidenceClaimRecordEffect,
  maxCitationListLimit,
  normalizeAttachCitationInputEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  requireAiGenerationOwnedByScopeEffect,
  requireExpectedWorkspaceEffect,
} from "./validation.js"

export function createEvidenceCitationOperations(
  dependencies: EvidenceServiceDependencies
): Pick<EvidenceService, "attachCitationEffect" | "getCitationEffect" | "listCitationsEffect"> {
  const attachCitationEffect = Effect.fn("evidence.service.attachCitation")(function* (
    input: AttachEvidenceCitationInput
  ) {
    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const organizationId = yield* normalizeRequiredTextEffect(
          "organizationId",
          input.organizationId
        )

        const accessDecision = yield* requireAttachCitationAccessEffect({
          authorization: input.authorization,
          organizationId,
          repository,
          resource: evidenceCitationScopeAccessResource({ organizationId }),
          workspaceId: null,
        })
        const effectiveWorkspaceId = accessDecision.workspaceId ?? undefined

        const claim = yield* getEvidenceClaimRecordEffect(repository, {
          evidenceClaimId: input.evidenceClaimId,
          organizationId: input.organizationId,
          workspaceId: effectiveWorkspaceId,
        })

        yield* requireAttachCitationAccessEffect({
          authorization: input.authorization,
          organizationId: claim.organizationId,
          repository,
          resource: evidenceCitationScopeAccessResource({
            organizationId: claim.organizationId,
            workspaceId: claim.workspaceId,
          }),
          workspaceId: claim.workspaceId ?? null,
        })

        const recordInput = yield* normalizeAttachCitationInputEffect({
          claim,
          createCitationId: dependencies.createCitationId,
          input,
          now: dependencies.now,
        })
        yield* requireAiGenerationOwnedByScopeEffect(dependencies.generationReader, {
          aiGenerationId: recordInput.aiGenerationId ?? null,
          organizationId: recordInput.organizationId,
          workspaceId: recordInput.workspaceId ?? null,
        })

        const source = yield* repository.getEvidenceCitationSourceEffect({
          documentChunkId: recordInput.documentChunkId,
          documentId: recordInput.documentId,
          documentSourceSpanId: recordInput.documentSourceSpanId,
          documentVersionId: recordInput.documentVersionId,
          organizationId: recordInput.organizationId,
        })

        if (!source) {
          return yield* Effect.fail(
            new EvidenceNotFoundError({
              resourceId: recordInput.documentSourceSpanId ?? recordInput.documentChunkId,
              resourceType: "evidence_citation_source",
            })
          )
        }

        const existingCitation = yield* repository.getEvidenceCitationBySourceEffect({
          documentChunkId: recordInput.documentChunkId,
          documentSourceSpanId: recordInput.documentSourceSpanId,
          evidenceClaimId: recordInput.evidenceClaimId,
          organizationId: recordInput.organizationId,
          relation: recordInput.relation,
        })

        if (existingCitation) {
          return yield* Effect.fail(
            new EvidenceCitationConflictError({
              documentChunkId: recordInput.documentChunkId,
              documentSourceSpanId: recordInput.documentSourceSpanId ?? null,
              evidenceClaimId: recordInput.evidenceClaimId,
              relation: recordInput.relation,
            })
          )
        }

        const citation = yield* repository.createEvidenceCitationEffect(recordInput)

        yield* recordEvidenceCitationAttachedAuditEffect(auditService, {
          actor: input.actor,
          citation,
          claim,
          context: input.context,
        })

        return citation
      })
    )
  })

  const listCitationsEffect = Effect.fn("evidence.service.listCitations")(function* (
    input: ListEvidenceCitationsInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )

    const accessDecision = yield* requireListCitationsAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      resource: evidenceCitationScopeAccessResource({ organizationId }),
      workspaceId: null,
    })
    const effectiveWorkspaceId = accessDecision.workspaceId ?? undefined

    const claim = yield* getEvidenceClaimRecordEffect(repository, {
      evidenceClaimId: input.evidenceClaimId,
      organizationId: input.organizationId,
      workspaceId: effectiveWorkspaceId,
    })

    yield* requireListCitationsAccessEffect({
      authorization: input.authorization,
      organizationId: claim.organizationId,
      repository,
      resource: evidenceCitationScopeAccessResource({
        organizationId: claim.organizationId,
        workspaceId: claim.workspaceId,
      }),
      workspaceId: claim.workspaceId ?? null,
    })

    const limit = yield* normalizeLimitEffect({
      defaultLimit: defaultCitationListLimit,
      field: "limit",
      maxLimit: maxCitationListLimit,
      value: input.limit,
    })

    return yield* repository.listEvidenceCitationsEffect({
      evidenceClaimId: claim.id,
      limit,
      organizationId: claim.organizationId,
    })
  })

  const getCitationEffect = Effect.fn("evidence.service.getCitation")(function* (
    input: GetEvidenceCitationInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const evidenceCitationId = yield* normalizeRequiredTextEffect(
      "evidenceCitationId",
      input.evidenceCitationId
    )
    const expectedWorkspaceId =
      input.expectedWorkspaceId === undefined
        ? undefined
        : yield* normalizeOptionalTextEffect("expectedWorkspaceId", input.expectedWorkspaceId)

    const accessDecision = yield* requireListCitationsAccessEffect({
      authorization: input.authorization,
      organizationId,
      repository,
      resource: evidenceCitationScopeAccessResource({ organizationId }),
      workspaceId: null,
    })
    const citation = yield* repository.getEvidenceCitationEffect({
      evidenceCitationId,
      organizationId,
      workspaceId: accessDecision.workspaceId ?? expectedWorkspaceId ?? undefined,
    })

    if (!citation) {
      return yield* Effect.fail(
        new EvidenceNotFoundError({
          resourceId: evidenceCitationId,
          resourceType: "evidence_citation",
        })
      )
    }

    yield* requireExpectedWorkspaceEffect({
      actualWorkspaceId: citation.workspaceId,
      expectedWorkspaceId,
      resourceId: citation.id,
      resourceType: "evidence_citation",
    })

    yield* requireListCitationsAccessEffect({
      authorization: input.authorization,
      organizationId: citation.organizationId,
      repository,
      resource: evidenceCitationScopeAccessResource({
        organizationId: citation.organizationId,
        workspaceId: citation.workspaceId,
      }),
      workspaceId: citation.workspaceId ?? null,
    })

    return citation
  })

  return {
    attachCitationEffect,
    getCitationEffect,
    listCitationsEffect,
  }
}
