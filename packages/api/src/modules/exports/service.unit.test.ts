import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import * as exportsPackage from "@repo/exports"
import {
  createExportSourceResourceValidator,
  createExportsService,
  createMemoryExportsRepository,
} from "@repo/exports"
import { createFakeExportStorageService } from "@repo/exports/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { vi } from "vitest"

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
  it.effect("uses owner validation for recognized sources through the package default", () =>
    Effect.gen(function* () {
      const ownerReads: unknown[] = []
      const createExportsServiceSpy = vi.spyOn(exportsPackage, "createExportsService")

      try {
        createExportsApiService({
          sourceResourceOwners: {
            evidence: {
              getClaimLinkTargetEffect: (input) => {
                ownerReads.push(input)
                return Effect.succeed(null)
              },
            },
          },
        })
        const sourceResources = createExportsServiceSpy.mock.calls.at(-1)?.[0]?.sourceResources

        if (!sourceResources) {
          throw new Error("Expected the package default to configure source-resource validation.")
        }

        const error = yield* Effect.flip(
          sourceResources.validateEffect({
            authorization: {
              actor: {
                apiKeyId: "key_123",
                configId: "org_test",
                environment: "test",
                organizationId: "org_123",
                type: "api_key",
              },
            },
            organizationId: "org_123",
            sourceResource: {
              id: "eclaim_missing",
              type: "evidence_claim",
            },
            workspaceId: null,
          })
        )

        assert.strictEqual(error._tag, "ExportSourceResourceNotFoundError")
        assert.deepStrictEqual(ownerReads, [
          {
            evidenceClaimId: "eclaim_missing",
            organizationId: "org_123",
          },
        ])
      } finally {
        createExportsServiceSpy.mockRestore()
      }
    })
  )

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
        persistenceMode: "direct",
        sourceResources: createTestExportSourceResourceValidator(),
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
      const exportsRepository = createMemoryExportsRepository()
      const service = createExportsApiService({
        exports: createExportsService({
          getRepository: () => exportsRepository,
          persistenceMode: "direct",
          sourceResources: createTestExportSourceResourceValidator(),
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
          persistenceMode: "direct",
          sourceResources: createTestExportSourceResourceValidator(),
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

  it.effect("fails export reads before returning rows when read permission is missing", () =>
    Effect.gen(function* () {
      const exportsRepository = createMemoryExportsRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1"]),
        getRepository: () => createMemoryAuditEventRepository(),
      })
      const exportsService = createExportsService({
        audit,
        createId: () => "export_pending",
        getRepository: () => exportsRepository,
        persistenceMode: "direct",
        sourceResources: createTestExportSourceResourceValidator(),
      })
      const service = createExportsApiService({
        exports: exportsService,
      })

      yield* createPendingExportEffect(exportsService)

      const deniedActor = {
        ...validActor,
        permissions: {
          export_artifact: ["create"],
          organization: ["read", "write"],
        },
      } satisfies ApiActorContext
      const listError = yield* Effect.flip(
        service.listExportsEffect(deniedActor, {
          organizationId: "org_123",
        })
      )
      const getError = yield* Effect.flip(
        service.getExportEffect(deniedActor, {
          exportArtifactId: "export_pending",
          query: {
            organizationId: "org_123",
          },
        })
      )
      const missingGetError = yield* Effect.flip(
        service.getExportEffect(deniedActor, {
          exportArtifactId: "export_missing",
          query: {
            organizationId: "org_123",
          },
        })
      )

      assert.strictEqual(listError._tag, "AccessDeniedError")
      assert.strictEqual(getError._tag, "AccessDeniedError")
      assert.strictEqual(missingGetError._tag, "AccessDeniedError")
      if (
        listError._tag !== "AccessDeniedError" ||
        getError._tag !== "AccessDeniedError" ||
        missingGetError._tag !== "AccessDeniedError"
      ) {
        throw new Error("Expected access denials.")
      }

      assert.strictEqual(listError.reasonCode, "api_key_scope_denied")
      assert.strictEqual(getError.reasonCode, "api_key_scope_denied")
      assert.strictEqual(missingGetError.reasonCode, "api_key_scope_denied")
    })
  )

  it.effect("fails export completion before state changes when update permission is missing", () =>
    Effect.gen(function* () {
      const exportsRepository = createMemoryExportsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2"]),
        getRepository: () => auditRepository,
      })
      const exportsService = createExportsService({
        audit,
        createId: () => "export_pending",
        getRepository: () => exportsRepository,
        persistenceMode: "direct",
        sourceResources: createTestExportSourceResourceValidator(),
      })
      const service = createExportsApiService({
        exports: exportsService,
      })

      yield* createPendingExportEffect(exportsService)

      const error = yield* Effect.flip(
        service.completeExportEffect(validActor, {
          exportArtifactId: "export_pending",
          values: {
            byteSize: 256,
            checksumSha256: "sha256:export",
            organizationId: "org_123",
            storageObjectId: "obj_export_1",
          },
        })
      )
      const records = yield* exportsRepository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_123",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: "export.completed",
        organizationId: "org_123",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      if (error._tag !== "AccessDeniedError") {
        throw new Error("Expected access denial.")
      }

      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(records[0]?.status, "pending")
      assert.strictEqual(records[0]?.storageObjectId, null)
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("fails export failure before state changes when update permission is missing", () =>
    Effect.gen(function* () {
      const exportsRepository = createMemoryExportsRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2"]),
        getRepository: () => auditRepository,
      })
      const exportsService = createExportsService({
        audit,
        createId: () => "export_pending",
        getRepository: () => exportsRepository,
        persistenceMode: "direct",
        sourceResources: createTestExportSourceResourceValidator(),
      })
      const service = createExportsApiService({
        exports: exportsService,
      })

      yield* createPendingExportEffect(exportsService)

      const error = yield* Effect.flip(
        service.failExportEffect(validActor, {
          exportArtifactId: "export_pending",
          values: {
            errorCode: "render_failed",
            errorMessage: "Renderer returned invalid markdown.",
            organizationId: "org_123",
          },
        })
      )
      const records = yield* exportsRepository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_123",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: "export.failed",
        organizationId: "org_123",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      if (error._tag !== "AccessDeniedError") {
        throw new Error("Expected access denial.")
      }

      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(records[0]?.status, "pending")
      assert.strictEqual(records[0]?.errorCode, null)
      assert.deepStrictEqual(auditEvents, [])
    })
  )
})

function createPendingExportEffect(exportsService: ReturnType<typeof createExportsService>) {
  return exportsService.createExportEffect({
    actor: {
      id: validActor.apiKeyId,
      type: validActor.actorType,
    },
    authorization: {
      actor: {
        apiKeyId: validActor.apiKeyId,
        configId: validActor.configId,
        environment: validActor.environment,
        organizationId: validActor.organizationId,
        type: "api_key",
      },
      permissionGrants: [
        {
          permissions: ["create"],
          resource: "export_artifact",
        },
      ],
    },
    format: "json",
    organizationId: "org_123",
    sourceResource: {
      id: "eclaim_123",
      type: "evidence_claim",
    },
    title: "Evidence Packet",
  })
}

function createTestExportSourceResourceValidator() {
  return createExportSourceResourceValidator({
    evidenceClaim: (input) =>
      Effect.succeed({
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
      }),
  })
}

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (value === undefined || value.length === 0) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
