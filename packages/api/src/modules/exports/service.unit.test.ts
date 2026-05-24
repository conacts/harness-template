import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { createExportsService, createMemoryExportsRepository } from "@repo/exports"
import { createFakeExportStorageService } from "@repo/exports/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createExportsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    export_artifact: ["create", "read"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("createExportsApiService", () => {
  it.effect("renders and stores generic markdown exports", () =>
    Effect.gen(function* () {
      const exportsRepository = createMemoryExportsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2"]),
        getRepository: () => auditRepository,
        now: () => new Date("2026-05-23T00:00:00.000Z"),
      })
      const exportsService = createExportsService({
        audit,
        createId: () => "export_1",
        getRepository: () => exportsRepository,
        now: () => new Date("2026-05-23T00:00:00.000Z"),
        storage: createFakeExportStorageService(),
      })
      const service = createExportsApiService({
        exports: exportsService,
      })
      const exportArtifact = yield* service.createExportEffect(validActor, {
        format: "markdown",
        input: {
          body: "The export body.",
          title: "Evidence Packet",
        },
        organizationId: "org_123",
        sourceResource: {
          id: "eclaim_123",
          type: "evidence_claim",
        },
        title: "Evidence Packet",
        workspaceId: "workspace_123",
      })
      const listed = yield* service.listExportsEffect(validActor, {
        organizationId: "org_123",
      })
      const loaded = yield* service.getExportEffect(validActor, {
        exportArtifactId: "export_1",
        query: {
          organizationId: "org_123",
        },
      })
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_123",
      })

      assert.strictEqual(exportArtifact.id, "export_1")
      assert.strictEqual(exportArtifact.status, "completed")
      assert.strictEqual(exportArtifact.storageObjectId, "obj_export_1")
      assert.deepStrictEqual(exportArtifact.sourceResource, {
        id: "eclaim_123",
        type: "evidence_claim",
      })
      assert.deepStrictEqual(
        listed.exports.map((record) => record.id),
        ["export_1"]
      )
      assert.strictEqual(loaded.id, "export_1")
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "export.completed",
        "export.created",
      ])
    })
  )

  it.effect("requires an organization-scoped API key", () =>
    Effect.gen(function* () {
      const service = createExportsApiService({
        exports: createExportsService({
          getRepository: () => createMemoryExportsRepository(),
          storage: createFakeExportStorageService(),
        }),
      })
      const error = yield* Effect.flip(
        service.createExportEffect(
          {
            ...validActor,
            organizationId: null,
          },
          {
            format: "json",
            input: {
              ok: true,
            },
            organizationId: "org_123",
            sourceResource: {
              id: "eclaim_123",
              type: "evidence_claim",
            },
            title: "Evidence Packet",
          }
        )
      )

      assert.strictEqual(error._tag, "ExportsOrganizationForbiddenError")
    })
  )

  it.effect("fails export creation before state changes when action permission is missing", () =>
    Effect.gen(function* () {
      const exportsRepository = createMemoryExportsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        getRepository: () => auditRepository,
      })
      const service = createExportsApiService({
        exports: createExportsService({
          audit,
          createId: () => "export_denied",
          getRepository: () => exportsRepository,
          storage: createFakeExportStorageService(),
        }),
      })
      const error = yield* Effect.flip(
        service.createExportEffect(
          {
            ...validActor,
            permissions: {
              organization: ["read", "write"],
            },
          },
          {
            format: "json",
            input: {
              ok: true,
            },
            organizationId: "org_123",
            sourceResource: {
              id: "eclaim_123",
              type: "evidence_claim",
            },
            title: "Evidence Packet",
          }
        )
      )
      const records = yield* exportsRepository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_123",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_123",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      if (error._tag !== "AccessDeniedError") {
        throw new Error("Expected access denial.")
      }

      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.deepStrictEqual(records, [])
      assert.deepStrictEqual(auditEvents, [])
    })
  )
})

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (!value) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
