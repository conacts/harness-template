import { defineAction, type ActionDefinition } from "@repo/actions"

import { evidenceAuditActions } from "./audit/actions.js"

export const evidenceActionManifest = [
  defineAction({
    id: "evidence.claims.list",
    kind: "query",
    owner: "@repo/evidence",
    requiredPermissions: [{ permissions: ["read"], resource: "evidence_claim" }],
    surfaces: [{ operationId: "listEvidenceClaims", type: "api" }],
  }),
  defineAction({
    id: "evidence.claim.get",
    kind: "query",
    owner: "@repo/evidence",
    requiredPermissions: [{ permissions: ["read"], resource: "evidence_claim" }],
    surfaces: [{ operationId: "getEvidenceClaim", type: "api" }],
  }),
  defineAction({
    id: "evidence.claim.bundle.get",
    kind: "query",
    owner: "@repo/evidence",
    requiredPermissions: [
      { permissions: ["read"], resource: "evidence_claim" },
      { permissions: ["read"], resource: "evidence_citation" },
    ],
    surfaces: [{ operationId: "getEvidenceClaimBundle", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: evidenceAuditActions.claimCreated, outcomes: ["success"] }],
    id: "evidence.claim.create",
    kind: "mutation",
    owner: "@repo/evidence",
    requiredPermissions: [{ permissions: ["create"], resource: "evidence_claim" }],
    surfaces: [{ operationId: "createEvidenceClaim", type: "api" }],
  }),
  defineAction({
    auditExpectations: [{ action: evidenceAuditActions.citationAttached, outcomes: ["success"] }],
    id: "evidence.citation.attach",
    kind: "mutation",
    owner: "@repo/evidence",
    requiredPermissions: [{ permissions: ["create"], resource: "evidence_citation" }],
    surfaces: [{ operationId: "attachEvidenceCitation", type: "api" }],
  }),
  defineAction({
    id: "evidence.citations.list",
    kind: "query",
    owner: "@repo/evidence",
    requiredPermissions: [{ permissions: ["read"], resource: "evidence_citation" }],
    surfaces: [{ operationId: "listEvidenceCitations", type: "api" }],
  }),
  defineAction({
    auditExpectations: [
      { action: evidenceAuditActions.supportStatusUpdated, outcomes: ["success"] },
    ],
    id: "evidence.claim.support_status.update",
    kind: "mutation",
    owner: "@repo/evidence",
    requiredPermissions: [{ permissions: ["update"], resource: "evidence_claim" }],
    surfaces: [{ operationId: "updateEvidenceSupportStatus", type: "api" }],
  }),
] satisfies readonly ActionDefinition[]
