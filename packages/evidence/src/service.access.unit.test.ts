import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { evidenceAuditActions } from "./audit/index.js"
import type { EvidenceRepository } from "./repository.js"
import { createEvidenceService } from "./service.js"
import {
  buildEvidenceClaimRecord,
  createEvidenceAuthorization,
  createEvidenceCitationSourceRecord,
  createMemoryEvidenceRepository,
  evidenceTestDate,
} from "./testing/index.js"

describe("evidence service access policy", () => {
  it.effect("requires evidence action permissions before reads and lifecycle writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository({
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: null,
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
        ],
      })
      const service = createEvidenceService({
        audit,
        createCitationId: () => "ecite_1",
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
        persistenceMode: "direct",
      })
      const organizationOnlyAuthorization = createEvidenceAuthorization("org_1", [
        { permissions: ["read", "write"], resource: "organization" },
      ])
      const deniedCreate = yield* Effect.flip(
        service.createClaimEffect({
          authorization: organizationOnlyAuthorization,
          claimText: "Vendor encrypts customer data at rest.",
          organizationId: "org_1",
        })
      )
      const claim = yield* service.createClaimEffect({
        authorization: createEvidenceAuthorization("org_1"),
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
      })
      const deniedList = yield* Effect.flip(
        service.listClaimsEffect({
          authorization: organizationOnlyAuthorization,
          organizationId: "org_1",
        })
      )
      const deniedGet = yield* Effect.flip(
        service.getClaimEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedBundle = yield* Effect.flip(
        service.getClaimBundleEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedBundleWithoutCitationRead = yield* Effect.flip(
        service.getClaimBundleEffect({
          authorization: createEvidenceAuthorization("org_1", [
            { permissions: ["read"], resource: "evidence_claim" },
          ]),
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedCitation = yield* Effect.flip(
        service.attachCitationEffect({
          authorization: organizationOnlyAuthorization,
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          relation: "supports",
        })
      )
      const deniedCitationList = yield* Effect.flip(
        service.listCitationsEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedSupportUpdate = yield* Effect.flip(
        service.updateClaimSupportStatusEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          supportStatus: "supported",
        })
      )
      const auditEvents = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      for (const error of [
        deniedCreate,
        deniedList,
        deniedGet,
        deniedBundle,
        deniedBundleWithoutCitationRead,
        deniedCitation,
        deniedCitationList,
        deniedSupportUpdate,
      ]) {
        assert.strictEqual(error._tag, "AccessDeniedError")
      }
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action),
        [evidenceAuditActions.claimCreated]
      )
    })
  )

  it.effect("denies claim-by-id operations before loading claim records", () =>
    Effect.gen(function* () {
      const baseRepository = createMemoryEvidenceRepository({
        claims: [
          buildEvidenceClaimRecord({
            id: "eclaim_1",
            organizationId: "org_1",
            sourceResourceId: null,
            sourceResourceType: null,
            workspaceId: null,
          }),
        ],
      })
      let claimReads = 0
      const repository: EvidenceRepository = {
        ...baseRepository,
        getEvidenceClaimEffect: (input) =>
          Effect.gen(function* () {
            claimReads += 1

            return yield* baseRepository.getEvidenceClaimEffect(input)
          }),
      }
      const service = createEvidenceService({
        audit: createTestAuditService(),
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const authorization = createEvidenceAuthorization("org_1", [
        { permissions: ["read"], resource: "organization" },
      ])

      const deniedGet = yield* Effect.flip(
        service.getClaimEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
        })
      )
      const deniedBundle = yield* Effect.flip(
        service.getClaimBundleEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
        })
      )
      const deniedCitation = yield* Effect.flip(
        service.attachCitationEffect({
          authorization,
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
          relation: "supports",
        })
      )
      const deniedCitationList = yield* Effect.flip(
        service.listCitationsEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
        })
      )
      const deniedSupportUpdate = yield* Effect.flip(
        service.updateClaimSupportStatusEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
          supportStatus: "supported",
        })
      )

      for (const error of [
        deniedGet,
        deniedBundle,
        deniedCitation,
        deniedCitationList,
        deniedSupportUpdate,
      ]) {
        assert.strictEqual(error._tag, "AccessDeniedError")
      }
      assert.strictEqual(claimReads, 0)
    })
  )

  it.effect("constrains claim-by-id lookups to the authorized workspace scope", () =>
    Effect.gen(function* () {
      const baseRepository = createMemoryEvidenceRepository({
        claims: [
          buildEvidenceClaimRecord({
            id: "eclaim_workspace_2",
            organizationId: "org_1",
            workspaceId: "workspace_2",
          }),
        ],
        workspaceLinks: [
          { id: "workspace_1", organizationId: "org_1" },
          { id: "workspace_2", organizationId: "org_1" },
        ],
      })
      const claimReads: string[] = []
      const repository: EvidenceRepository = {
        ...baseRepository,
        getEvidenceClaimEffect: (input) =>
          Effect.gen(function* () {
            claimReads.push(input.workspaceId ?? "none")

            return yield* baseRepository.getEvidenceClaimEffect(input)
          }),
      }
      const service = createEvidenceService({
        audit: createTestAuditService(),
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const authorization = createEvidenceAuthorization("org_1")
      const workspaceAuthorization = {
        ...authorization,
        actor: {
          ...authorization.actor,
          workspaceId: "workspace_1",
        },
      }

      const crossWorkspaceError = yield* Effect.flip(
        service.getClaimEffect({
          authorization: workspaceAuthorization,
          evidenceClaimId: "eclaim_workspace_2",
          organizationId: "org_1",
        })
      )
      const missingError = yield* Effect.flip(
        service.getClaimEffect({
          authorization: workspaceAuthorization,
          evidenceClaimId: "eclaim_missing",
          organizationId: "org_1",
        })
      )

      assert.strictEqual(crossWorkspaceError._tag, "EvidenceNotFoundError")
      assert.strictEqual(missingError._tag, "EvidenceNotFoundError")
      assert.deepStrictEqual(claimReads, ["workspace_1", "workspace_1"])
    })
  )

  it.effect("constrains claim lists to the authorized workspace scope", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        claims: [
          buildEvidenceClaimRecord({
            id: "eclaim_workspace_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
          buildEvidenceClaimRecord({
            id: "eclaim_workspace_2",
            organizationId: "org_1",
            workspaceId: "workspace_2",
          }),
        ],
        workspaceLinks: [
          { id: "workspace_1", organizationId: "org_1" },
          { id: "workspace_2", organizationId: "org_1" },
        ],
      })
      const service = createEvidenceService({
        audit: createTestAuditService(),
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const authorization = createEvidenceAuthorization("org_1")
      const claims = yield* service.listClaimsEffect({
        authorization: {
          ...authorization,
          actor: {
            ...authorization.actor,
            workspaceId: "workspace_1",
          },
        },
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        claims.map((claim) => claim.id),
        ["eclaim_workspace_1"]
      )
    })
  )
})

function createTestAuditService() {
  const repository = createMemoryAuditEventRepository({ now: () => evidenceTestDate })

  return createAuditService({
    createId: createIdSequence(["audit_1", "audit_2", "audit_3", "audit_4", "audit_5"]),
    getRepository: () => repository,
    now: () => evidenceTestDate,
  })
}

function createIdSequence(values: readonly string[]): () => string {
  let index = 0

  return () => {
    const value = values[index]
    index += 1

    if (value === undefined || value.length === 0) {
      throw new Error("Test id sequence exhausted.")
    }

    return value
  }
}
