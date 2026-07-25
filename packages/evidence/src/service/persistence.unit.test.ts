import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import {
  createEvidenceService,
  type EvidencePersistenceMode,
  type EvidenceRepositoryResolver,
  type RunEvidenceLifecycleTransactionEffect,
} from "../index.js"
import { evidenceAuditActions } from "../audit/index.js"
import { EvidenceAuditRecordError } from "../errors.js"
import {
  buildEvidenceCitationSourceRecord,
  buildEvidenceClaimRecord,
  createEvidenceAuthorization,
  createMemoryEvidenceRepository,
  evidenceTestDate,
} from "../testing/index.js"

describe("evidence service persistence", () => {
  it("uses a custom transaction runner aligned with the root repository view", async () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
      now: () => evidenceTestDate,
    })
    const repository = createMemoryEvidenceRepository()
    const getRepository: EvidenceRepositoryResolver = () => repository
    let runnerCallCount = 0
    const runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect = (run) =>
      Effect.sync(() => {
        runnerCallCount += 1
      }).pipe(
        Effect.flatMap(() =>
          run({
            auditService,
            repository,
          })
        )
      )
    const persistenceMode: EvidencePersistenceMode = "custom-transaction"
    const service = createEvidenceService({
      createClaimId: () => "eclaim_custom_transaction_1",
      getRepository,
      now: () => evidenceTestDate,
      persistenceMode,
      runLifecycleTransactionEffect,
    })
    const organizationId = "org_custom_transaction"
    const authorization = createEvidenceAuthorization(organizationId)
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        authorization,
        claimText: "The custom transaction keeps Evidence and Audit aligned.",
        organizationId,
      })
    )
    const fetched = await Effect.runPromise(
      service.getClaimEffect({
        authorization,
        evidenceClaimId: claim.id,
        organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: evidenceAuditActions.claimCreated,
        organizationId,
        resource: {
          id: claim.id,
          type: "evidence_claim",
        },
      })
    )

    expect(runnerCallCount).toBe(1)
    expect(fetched.id).toBe("eclaim_custom_transaction_1")
    expect(auditEvents).toHaveLength(1)
  })

  it("keeps AI owner validation outside and citation-source validation inside a custom runner", async () => {
    const organizationId = "org_custom_owner_boundaries"
    const claim = buildEvidenceClaimRecord({
      id: "eclaim_custom_owner_boundaries",
      organizationId,
      workspaceId: null,
    })
    const source = buildEvidenceCitationSourceRecord({
      documentChunkId: "docchunk_custom_owner_boundaries",
      documentId: "doc_custom_owner_boundaries",
      documentSourceSpanId: "docspan_custom_owner_boundaries",
      documentVersionId: "docver_custom_owner_boundaries",
      organizationId,
    })
    const baseRepository = createMemoryEvidenceRepository({
      claims: [claim],
      sources: [source],
    })
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
      now: () => evidenceTestDate,
    })
    let insideRunner = false
    let runnerCallCount = 0
    const generationReaderStates: boolean[] = []
    const citationSourceReaderStates: boolean[] = []
    const repository = {
      ...baseRepository,
      getEvidenceCitationSourceEffect: (
        input: Parameters<typeof baseRepository.getEvidenceCitationSourceEffect>[0]
      ) =>
        Effect.sync(() => {
          citationSourceReaderStates.push(insideRunner)
        }).pipe(Effect.flatMap(() => baseRepository.getEvidenceCitationSourceEffect(input))),
    }
    const runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect = (run) =>
      Effect.sync(() => {
        insideRunner = true
        runnerCallCount += 1
      }).pipe(
        Effect.flatMap(() =>
          run({
            auditService,
            repository,
          })
        ),
        Effect.ensuring(
          Effect.sync(() => {
            insideRunner = false
          })
        )
      )
    const service = createEvidenceService({
      createCitationId: () => "ecite_custom_owner_boundaries",
      generationReader: {
        validateGenerationScopeEffect: () =>
          Effect.sync(() => {
            generationReaderStates.push(insideRunner)
          }),
      },
      getRepository: () => repository,
      now: () => evidenceTestDate,
      persistenceMode: "custom-transaction",
      runLifecycleTransactionEffect,
    })
    const citation = await Effect.runPromise(
      service.attachCitationEffect({
        aiGenerationId: "aigen_custom_owner_boundaries",
        authorization: createEvidenceAuthorization(organizationId),
        documentChunkId: source.documentChunkId,
        documentId: source.documentId,
        documentSourceSpanId: source.documentSourceSpanId,
        documentVersionId: source.documentVersionId,
        evidenceClaimId: claim.id,
        organizationId,
        relation: "supports",
      })
    )
    const persistedCitations = await Effect.runPromise(
      repository.listEvidenceCitationsEffect({
        evidenceClaimId: claim.id,
        organizationId,
      })
    )
    const auditEvents = await Effect.runPromise(
      auditService.listAuditEventsEffect({
        action: evidenceAuditActions.citationAttached,
        organizationId,
        resource: {
          id: citation.id,
          type: "evidence_citation",
        },
      })
    )

    expect(runnerCallCount).toBe(1)
    expect(generationReaderStates).toEqual([false])
    expect(citationSourceReaderStates).toEqual([true])
    expect(persistedCitations.map((record) => record.id)).toEqual([citation.id])
    expect(auditEvents).toHaveLength(1)
  })

  it("retains an earlier Evidence write when direct-mode audit recording fails", async () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
      now: () => evidenceTestDate,
    })
    const repository = createMemoryEvidenceRepository()
    const organizationId = "org_direct_audit_failure"
    const claimId = "eclaim_direct_audit_failure_1"
    const service = createEvidenceService({
      audit: auditService,
      createClaimId: () => claimId,
      getRepository: () => repository,
      now: () => evidenceTestDate,
      persistenceMode: "direct",
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.createClaimEffect({
          authorization: createEvidenceAuthorization(organizationId),
          claimText: "The direct write remains after required Audit fails.",
          context: {
            requestId: " ",
          },
          organizationId,
        })
      )
    )
    const persisted = await Effect.runPromise(
      repository.getEvidenceClaimEffect({
        evidenceClaimId: claimId,
        organizationId,
      })
    )

    expect(error).toBeInstanceOf(EvidenceAuditRecordError)
    expect(persisted?.id).toBe(claimId)
  })

  it("rejects invalid untyped persistence combinations at construction", () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
    })
    const repository = createMemoryEvidenceRepository()
    const runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })

    expect(() =>
      // @ts-expect-error Database persistence rejects repository overrides.
      createEvidenceService({
        getRepository: () => repository,
      })
    ).toThrow(/Select direct or custom-transaction persistence explicitly/)
    expect(() =>
      // @ts-expect-error Database persistence rejects audit overrides.
      createEvidenceService({
        audit: auditService,
      })
    ).toThrow(/Select direct or custom-transaction persistence explicitly/)
    expect(() =>
      createEvidenceService({
        persistenceMode: "direct",
        // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
        runLifecycleTransactionEffect,
      })
    ).toThrow(/Select custom-transaction persistence explicitly/)
    expect(() =>
      createEvidenceService({
        // @ts-expect-error Direct persistence requires a repository resolver function.
        getRepository: "not-a-function",
        persistenceMode: "direct",
      })
    ).toThrow(/getRepository must be a repository resolver function/)
    expect(() =>
      // @ts-expect-error Custom-transaction persistence requires a lifecycle runner.
      createEvidenceService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
      })
    ).toThrow(/requires runLifecycleTransactionEffect/)
    expect(() =>
      // @ts-expect-error Custom-transaction persistence requires a root repository resolver.
      createEvidenceService({
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
    ).toThrow(/requires getRepository for root reads outside lifecycle transactions/)
    expect(() =>
      createEvidenceService({
        audit: auditService,
        getRepository: () => repository,
        // @ts-expect-error Custom-transaction persistence rejects audit overrides.
        persistenceMode: "custom-transaction",
        // @ts-expect-error Custom-transaction persistence rejects audit overrides.
        runLifecycleTransactionEffect,
      })
    ).toThrow(/runner must provide its transaction-scoped audit service/)
    expect(() =>
      createEvidenceService({
        // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
        persistenceMode: "unsupported",
      })
    ).toThrow(/Unsupported Evidence persistence mode/)
  })
})
