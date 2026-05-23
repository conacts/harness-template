import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { auditEvent, evidenceClaim, organization } from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { evidenceAuditActions } from "./audit/index.js"
import { EvidenceAuditRecordError } from "./errors.js"
import { createEvidenceService } from "./service.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("evidence service transaction integration", () => {
  it("commits support-status updates and required audit writes together", async () => {
    const organizationRecord = await createTestOrganization("commit")
    const service = createEvidenceService()
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const updated = await Effect.runPromise(
      service.updateClaimSupportStatusEffect({
        confidenceScore: 92,
        context: {
          requestId: "request_evidence_transaction_commit",
        },
        evidenceClaimId: claim.id,
        organizationId: organizationRecord.id,
        supportStatus: "supported",
      })
    )
    const persistedClaim = await getClaim(claim.id, organizationRecord.id)
    const supportAuditEvents = await listSupportStatusAuditEvents(organizationRecord.id, claim.id)

    expect(updated.supportStatus).toBe("supported")
    expect(updated.confidenceScore).toBe(92)
    expect(persistedClaim?.supportStatus).toBe("supported")
    expect(persistedClaim?.confidenceScore).toBe(92)
    expect(supportAuditEvents).toHaveLength(1)
    expect(supportAuditEvents[0]).toMatchObject({
      action: evidenceAuditActions.supportStatusUpdated,
      organizationId: organizationRecord.id,
      requestId: "request_evidence_transaction_commit",
      resourceId: claim.id,
      resourceType: "evidence_claim",
    })
    expect(supportAuditEvents[0]?.metadataJson).toMatchObject({
      nextConfidenceScore: 92,
      nextSupportStatus: "supported",
      previousConfidenceScore: null,
      previousSupportStatus: "unassessed",
    })
  })

  it("rolls back support-status updates when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("rollback")
    const service = createEvidenceService()
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        service.updateClaimSupportStatusEffect({
          confidenceScore: 92,
          context: {
            requestId: " ",
          },
          evidenceClaimId: claim.id,
          organizationId: organizationRecord.id,
          supportStatus: "supported",
        })
      )
    )
    const persistedClaim = await getClaim(claim.id, organizationRecord.id)
    const supportAuditEvents = await listSupportStatusAuditEvents(organizationRecord.id, claim.id)

    expect(error).toBeInstanceOf(EvidenceAuditRecordError)
    expect(error._tag).toBe("EvidenceAuditRecordError")
    expect(persistedClaim?.supportStatus).toBe("unassessed")
    expect(persistedClaim?.confidenceScore).toBeNull()
    expect(supportAuditEvents).toEqual([])
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_evidence_service_${label}_${runId}`,
    slug: `evidence-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

async function getClaim(evidenceClaimId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(evidenceClaim)
    .where(
      and(eq(evidenceClaim.id, evidenceClaimId), eq(evidenceClaim.organizationId, organizationId))
    )
    .limit(1)

  return rows[0] ?? null
}

async function listSupportStatusAuditEvents(organizationId: string, evidenceClaimId: string) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, organizationId),
        eq(auditEvent.action, evidenceAuditActions.supportStatusUpdated),
        eq(auditEvent.resourceId, evidenceClaimId)
      )
    )
}
