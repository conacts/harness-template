import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"

import { AccessDeniedError } from "@repo/access"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { exportAuditActions } from "./audit/index.js"
import {
  ExportInvalidStateError,
  ExportInputError,
  ExportNotFoundError,
  ExportRenderError,
  ExportSourceResourceNotFoundError,
  ExportStorageError,
} from "./errors.js"
import { createMarkdownExportRenderer, type ExportRenderer } from "./renderers/index.js"
import { createExportsService } from "./service.js"
import {
  createExportSourceResourceValidator,
  type ExportAccessAuthorizationInput,
} from "./service/index.js"
import { createMemoryExportsRepository, type ExportsRepository } from "./repository.js"
import { createFakeExportStorageService } from "./testing/index.js"

describe("createExportsService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createExportsService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/exports",
      })
    })
  )

  it.effect("creates, gets, and lists pending export artifacts", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        createdByUserId: "user_1",
        format: "markdown",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })
      const found = yield* service.getExportEffect({
        authorization: createExportAuthorization(),
        exportArtifactId: created.id,
        organizationId: "org_1",
      })
      const records = yield* service.listExportsEffect({
        authorization: createExportAuthorization(),
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: exportAuditActions.created,
        organizationId: "org_1",
      })

      assert.strictEqual(created.id, "export_artifact_1")
      assert.strictEqual(created.status, "pending")
      assert.strictEqual(created.fileName, "evidence-packet.md")
      assert.strictEqual(created.mimeType, "text/markdown")
      assert.strictEqual(created.organizationId, "org_1")
      assert.strictEqual(created.sourceResourceId, "claim_1")
      assert.strictEqual(created.sourceResourceType, "evidence.claim")
      assert.deepStrictEqual(found, created)
      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["export_artifact_1"]
      )
      assert.strictEqual(auditEvents[0]?.resourceId, "export_artifact_1")
    })
  )

  it.effect("completes pending export artifacts with required audit", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })
      const completed = yield* service.completeExportEffect({
        authorization: createExportAuthorization(),
        byteSize: 256,
        checksumSha256: "sha256:export",
        exportArtifactId: created.id,
        organizationId: "org_1",
        storageObjectId: "obj_export_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: exportAuditActions.completed,
        organizationId: "org_1",
      })

      assert.strictEqual(completed.status, "completed")
      assert.strictEqual(completed.storageObjectId, "obj_export_1")
      assert.strictEqual(completed.byteSize, 256)
      assert.strictEqual(completed.checksumSha256, "sha256:export")
      assert.strictEqual(auditEvents[0]?.resourceId, "export_artifact_1")
      assert.strictEqual(auditEvents[0]?.targetId, "obj_export_1")
    })
  )

  it.effect("fails pending export artifacts with required audit", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "markdown",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })
      const failed = yield* service.failExportEffect({
        authorization: createExportAuthorization(),
        errorCode: "render_failed",
        errorMessage: "Renderer returned invalid markdown.",
        exportArtifactId: created.id,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: exportAuditActions.failed,
        organizationId: "org_1",
      })

      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(failed.errorCode, "render_failed")
      assert.strictEqual(failed.errorMessage, "Renderer returned invalid markdown.")
      assert.strictEqual(auditEvents[0]?.resourceId, "export_artifact_1")
      assert.strictEqual(auditEvents[0]?.outcome, "failure")
    })
  )

  it.effect("rejects terminal export artifact transitions", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "markdown",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })

      yield* service.failExportEffect({
        authorization: createExportAuthorization(),
        errorMessage: "Renderer failed.",
        exportArtifactId: created.id,
        organizationId: "org_1",
      })

      const error = yield* Effect.flip(
        service.completeExportEffect({
          authorization: createExportAuthorization(),
          byteSize: 1,
          checksumSha256: "sha256:export",
          exportArtifactId: created.id,
          organizationId: "org_1",
          storageObjectId: "obj_export_1",
        })
      )

      expect(error).toBeInstanceOf(ExportInvalidStateError)
    })
  )

  it.effect("renders, stores, and completes export artifacts", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
        storage: createFakeExportStorageService(),
      })
      const completed = yield* service.renderAndStoreExportEffect({
        authorization: createExportAuthorization(),
        createdByUserId: "user_1",
        organizationId: "org_1",
        renderer: createMarkdownExportRenderer(),
        rendererInput: {
          body: "## Claim\n\nSupported.\n",
          title: "Evidence Packet",
        },
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_1",
      })

      assert.strictEqual(completed.status, "completed")
      assert.strictEqual(completed.storageObjectId, "obj_export_1")
      assert.strictEqual(completed.byteSize, 40)
      assert.strictEqual(
        completed.checksumSha256,
        "9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a"
      )
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action).sort(),
        [exportAuditActions.completed, exportAuditActions.created].sort()
      )
    })
  )

  it.effect("marks created exports failed when rendering fails", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        persistenceMode: "direct",
        storage: createFakeExportStorageService(),
      })
      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(),
          organizationId: "org_1",
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: " ",
          },
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const failed = yield* service.getExportEffect({
        authorization: createExportAuthorization(),
        exportArtifactId: "export_artifact_1",
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: exportAuditActions.failed,
        organizationId: "org_1",
      })

      expect(error).toBeInstanceOf(ExportRenderError)
      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(failed.errorCode, "ExportRenderError")
      assert.strictEqual(auditEvents[0]?.resourceId, "export_artifact_1")
    })
  )

  it.effect("marks created exports failed when storage upload fails", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        persistenceMode: "direct",
        storage: createFakeExportStorageService({
          failUpload: true,
        }),
      })
      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(),
          organizationId: "org_1",
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: "## Claim\n\nSupported.\n",
            title: "Evidence Packet",
          },
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const failed = yield* service.getExportEffect({
        authorization: createExportAuthorization(),
        exportArtifactId: "export_artifact_1",
        organizationId: "org_1",
      })

      expect(error).toBeInstanceOf(ExportStorageError)
      if (!(error instanceof ExportStorageError)) {
        throw new Error("Expected storage upload failure to be an export storage error.")
      }

      assert.strictEqual(error.storageObjectId, "obj_export_1")
      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(failed.errorCode, "ExportStorageError")
      assert.strictEqual(failed.storageObjectId, null)
    })
  )

  it.effect("records a retryable storage cleanup request when completion fails after upload", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const memoryRepository = createMemoryExportsRepository()
      const repository = {
        ...memoryRepository,
        completeExportArtifactEffect: () => Effect.succeed(null),
      } satisfies ExportsRepository
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        createStorageCleanupRequestId: () => "export_storage_cleanup_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
        storage: createFakeExportStorageService({
          failDelete: true,
        }),
      })

      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(),
          organizationId: "org_1",
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: "## Claim\n\nSupported.\n",
            title: "Evidence Packet",
          },
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const cleanupRequests = yield* repository.listReadyExportStorageCleanupRequestsEffect({
        now: new Date("2026-01-01T00:02:00.000Z"),
      })
      const pendingExport = yield* service.getExportEffect({
        authorization: createExportAuthorization(),
        exportArtifactId: "export_artifact_1",
        organizationId: "org_1",
      })

      expect(error).toBeInstanceOf(ExportInputError)
      assert.strictEqual(pendingExport.status, "pending")
      assert.deepStrictEqual(cleanupRequests, [
        {
          attemptCount: 1,
          completedAt: null,
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          exportArtifactId: "export_artifact_1",
          id: "export_storage_cleanup_1",
          idempotencyKey: "export.storage.cleanup:completion_failed:export_artifact_1:obj_export_1",
          lastErrorMessage: "Fake storage delete failed.",
          nextAttemptAt: new Date("2026-01-01T00:01:00.000Z"),
          organizationId: "org_1",
          reason: "completion_failed",
          status: "retryable",
          storageObjectId: "obj_export_1",
          updatedAt: new Date("2026-01-01T00:01:00.000Z"),
        },
      ])
    })
  )

  it.effect("does not create storage cleanup requests for completed exports", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: () => "export_artifact_1",
        createStorageCleanupRequestId: () => "export_storage_cleanup_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
        storage: createFakeExportStorageService(),
      })

      yield* service.renderAndStoreExportEffect({
        authorization: createExportAuthorization(),
        organizationId: "org_1",
        renderer: createMarkdownExportRenderer(),
        rendererInput: {
          body: "## Claim\n\nSupported.\n",
          title: "Evidence Packet",
        },
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })
      const cleanupRequests = yield* repository.listReadyExportStorageCleanupRequestsEffect({
        now: new Date("2026-01-01T00:02:00.000Z"),
      })

      assert.deepStrictEqual(cleanupRequests, [])
    })
  )

  it.effect("does not delete storage that became linked to a completed export", () =>
    Effect.gen(function* () {
      const memoryRepository = createMemoryExportsRepository()
      const repository = {
        ...memoryRepository,
        completeExportArtifactEffect: (input) =>
          memoryRepository
            .completeExportArtifactEffect(input)
            .pipe(Effect.flatMap(() => Effect.succeed(null))),
      } satisfies ExportsRepository
      const storage = createFakeExportStorageService()
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: () => "export_artifact_1",
        createStorageCleanupRequestId: () => "export_storage_cleanup_1",
        getRepository: () => repository,
        now: () => new Date("2026-01-01T00:00:00.000Z"),
        persistenceMode: "direct",
        storage,
      })

      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(),
          organizationId: "org_1",
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: "## Claim\n\nSupported.\n",
            title: "Evidence Packet",
          },
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const cleanupRequests = yield* repository.listReadyExportStorageCleanupRequestsEffect({
        now: new Date("2026-01-01T00:02:00.000Z"),
      })
      const storageObjects = yield* storage.listStorageObjectsEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
      })

      expect(error).toBeInstanceOf(ExportInvalidStateError)
      assert.deepStrictEqual(cleanupRequests, [])
      assert.strictEqual(storageObjects[0]?.status, "available")
    })
  )

  it.effect("denies export creation before product state or audit writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_denied",
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const error = yield* Effect.flip(
        service.createExportEffect({
          authorization: createExportAuthorization({
            permissionGrants: [
              {
                permissions: ["read"],
                resource: "export_artifact",
              },
            ],
          }),
          format: "markdown",
          organizationId: "org_1",
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const records = yield* repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_1",
      })

      expect(error).toBeInstanceOf(AccessDeniedError)
      if (!(error instanceof AccessDeniedError)) {
        throw new Error("Expected export creation to fail with an access denial.")
      }

      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(
        error.safeSummary,
        "API key is missing required permission export_artifact:create."
      )
      assert.deepStrictEqual(records, [])
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("denies render-and-store before rendering, storage, or audit writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const storage = createFakeExportStorageService()
      let renderCalled = false
      const renderer = {
        format: "markdown",
        renderEffect: () =>
          Effect.sync(() => {
            renderCalled = true

            return {
              body: "## Claim\n\nSupported.\n",
              byteSize: 24,
              checksumSha256: "sha256:should-not-render",
              fileExtension: "md",
              format: "markdown",
              mimeType: "text/markdown",
            }
          }),
      } satisfies ExportRenderer<{ readonly body: string }>
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_denied",
        getRepository: () => repository,
        persistenceMode: "direct",
        storage,
      })

      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization({
            permissionGrants: [
              {
                permissions: ["read"],
                resource: "export_artifact",
              },
            ],
          }),
          organizationId: "org_1",
          renderer,
          rendererInput: {
            body: "## Claim\n\nSupported.\n",
          },
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const records = yield* repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        organizationId: "org_1",
      })
      const storageObjects = yield* storage.listStorageObjectsEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
      })

      expect(error).toBeInstanceOf(AccessDeniedError)
      assert.strictEqual(renderCalled, false)
      assert.deepStrictEqual(records, [])
      assert.deepStrictEqual(auditEvents, [])
      assert.deepStrictEqual(storageObjects, [])
    })
  )

  it.effect("rejects foreign source resources before rendering, storage, or lifecycle writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const storage = createFakeExportStorageService()
      let renderCalled = false
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_foreign_source",
        getRepository: () => repository,
        persistenceMode: "direct",
        sourceResources: createExportSourceResourceValidator({
          evidenceClaim: () => Effect.succeed(null),
        }),
        storage,
      })
      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(),
          organizationId: "org_1",
          renderer: {
            format: "markdown",
            renderEffect: () =>
              Effect.sync(() => {
                renderCalled = true

                return {
                  body: "should not render",
                  byteSize: 17,
                  checksumSha256: "sha256:should-not-render",
                  fileExtension: "md",
                  format: "markdown",
                  mimeType: "text/markdown",
                }
              }),
          },
          rendererInput: undefined,
          sourceResource: {
            id: "eclaim_foreign",
            type: "evidence_claim",
          },
          title: "Foreign Evidence Packet",
        })
      )
      const records = yield* repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({ organizationId: "org_1" })
      const storageObjects = yield* storage.listStorageObjectsEffect({
        owner: { organizationId: "org_1", type: "organization" },
      })

      expect(error).toBeInstanceOf(ExportSourceResourceNotFoundError)
      assert.strictEqual(renderCalled, false)
      assert.deepStrictEqual(records, [])
      assert.deepStrictEqual(auditEvents, [])
      assert.deepStrictEqual(storageObjects, [])
    })
  )

  it.effect("denies export completion before lifecycle or audit writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_denied_complete",
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })

      const error = yield* Effect.flip(
        service.completeExportEffect({
          authorization: createExportAuthorization({
            permissionGrants: [
              {
                permissions: ["create"],
                resource: "export_artifact",
              },
            ],
          }),
          byteSize: 256,
          checksumSha256: "sha256:export",
          exportArtifactId: created.id,
          organizationId: "org_1",
          storageObjectId: "obj_export_1",
        })
      )
      const found = yield* service.getExportEffect({
        authorization: createExportAuthorization(),
        exportArtifactId: created.id,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: exportAuditActions.completed,
        organizationId: "org_1",
      })

      expect(error).toBeInstanceOf(AccessDeniedError)
      if (!(error instanceof AccessDeniedError)) {
        throw new Error("Expected export completion to fail with an access denial.")
      }

      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(
        error.safeSummary,
        "API key is missing required permission export_artifact:update."
      )
      assert.strictEqual(found.status, "pending")
      assert.strictEqual(found.storageObjectId, null)
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("denies export failure before lifecycle or audit writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_denied_fail",
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "markdown",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })

      const error = yield* Effect.flip(
        service.failExportEffect({
          authorization: createExportAuthorization({
            permissionGrants: [
              {
                permissions: ["create"],
                resource: "export_artifact",
              },
            ],
          }),
          errorCode: "render_failed",
          errorMessage: "Renderer returned invalid markdown.",
          exportArtifactId: created.id,
          organizationId: "org_1",
        })
      )
      const found = yield* service.getExportEffect({
        authorization: createExportAuthorization(),
        exportArtifactId: created.id,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: exportAuditActions.failed,
        organizationId: "org_1",
      })

      expect(error).toBeInstanceOf(AccessDeniedError)
      if (!(error instanceof AccessDeniedError)) {
        throw new Error("Expected export failure to fail with an access denial.")
      }

      assert.strictEqual(error.reasonCode, "api_key_scope_denied")
      assert.strictEqual(
        error.safeSummary,
        "API key is missing required permission export_artifact:update."
      )
      assert.strictEqual(found.status, "pending")
      assert.strictEqual(found.errorCode, null)
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("denies export reads and lists when read permission is missing", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: () => "export_artifact_read_denied",
        getRepository: () => repository,
        persistenceMode: "direct",
      })
      const created = yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })
      const deniedAuthorization = createExportAuthorization({
        permissionGrants: [
          {
            permissions: ["create", "update"],
            resource: "export_artifact",
          },
        ],
      })

      const getError = yield* Effect.flip(
        service.getExportEffect({
          authorization: deniedAuthorization,
          exportArtifactId: created.id,
          organizationId: "org_1",
        })
      )
      const missingGetError = yield* Effect.flip(
        service.getExportEffect({
          authorization: deniedAuthorization,
          exportArtifactId: "export_artifact_missing",
          organizationId: "org_1",
        })
      )
      const listError = yield* Effect.flip(
        service.listExportsEffect({
          authorization: deniedAuthorization,
          organizationId: "org_1",
        })
      )
      const records = yield* repository.listExportArtifactsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      expect(getError).toBeInstanceOf(AccessDeniedError)
      expect(missingGetError).toBeInstanceOf(AccessDeniedError)
      expect(listError).toBeInstanceOf(AccessDeniedError)
      if (
        !(getError instanceof AccessDeniedError) ||
        !(missingGetError instanceof AccessDeniedError) ||
        !(listError instanceof AccessDeniedError)
      ) {
        throw new Error("Expected export read operations to fail with access denials.")
      }

      assert.strictEqual(getError.reasonCode, "api_key_scope_denied")
      assert.strictEqual(missingGetError.reasonCode, "api_key_scope_denied")
      assert.strictEqual(listError.reasonCode, "api_key_scope_denied")
      assert.strictEqual(
        getError.safeSummary,
        "API key is missing required permission export_artifact:read."
      )
      assert.deepStrictEqual(
        records.map((record) => record.id),
        [created.id]
      )
    })
  )

  it.effect("filters omitted export lists to workspace-scoped actors", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository({
        workspaceOrganizationIds: new Map([
          ["workspace_1", "org_1"],
          ["workspace_2", "org_1"],
        ]),
      })
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: createIdSequence(["export_workspace_1", "export_workspace_2"]),
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Workspace 1 Packet",
        workspaceId: "workspace_1",
      })
      yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_2",
          type: "evidence.claim",
        },
        title: "Workspace 2 Packet",
        workspaceId: "workspace_2",
      })

      const records = yield* service.listExportsEffect({
        authorization: createExportAuthorization({
          actor: {
            apiKeyId: "key_1",
            configId: "org_test",
            environment: "test",
            organizationId: "org_1",
            type: "api_key",
            workspaceId: "workspace_1",
          },
        }),
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        records.map((record) => record.id),
        ["export_workspace_1"]
      )
    })
  )

  it.effect("hides sibling workspace exports from workspace-scoped reads", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository({
        workspaceOrganizationIds: new Map([
          ["workspace_1", "org_1"],
          ["workspace_2", "org_1"],
        ]),
      })
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: () => "export_workspace_2",
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_2",
          type: "evidence.claim",
        },
        title: "Workspace 2 Packet",
        workspaceId: "workspace_2",
      })

      const error = yield* Effect.flip(
        service.getExportEffect({
          authorization: createExportAuthorization({
            actor: {
              apiKeyId: "key_1",
              configId: "org_test",
              environment: "test",
              organizationId: "org_1",
              type: "api_key",
              workspaceId: "workspace_1",
            },
          }),
          exportArtifactId: "export_workspace_2",
          organizationId: "org_1",
        })
      )

      expect(error).toBeInstanceOf(ExportNotFoundError)
    })
  )

  it.effect("cleans up uploaded storage when finalization fails", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const baseRepository = createMemoryExportsRepository()
      const repository = {
        ...baseRepository,
        completeExportArtifactEffect: () => Effect.succeed(null),
      } satisfies ExportsRepository
      const storage = createFakeExportStorageService()
      const service = createExportsService({
        audit,
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        persistenceMode: "direct",
        storage,
      })
      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(),
          organizationId: "org_1",
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: "## Claim\n\nSupported.\n",
            title: "Evidence Packet",
          },
          sourceResource: {
            id: "claim_1",
            type: "evidence.claim",
          },
          title: "Evidence Packet",
        })
      )
      const storageObjects = yield* storage.listStorageObjectsEffect({
        owner: {
          organizationId: "org_1",
          type: "organization",
        },
      })

      expect(error).toBeInstanceOf(ExportInputError)
      assert.deepStrictEqual(
        storageObjects.map((storageObject) => ({
          id: storageObject.id,
          status: storageObject.status,
        })),
        [
          {
            id: "obj_export_1",
            status: "deleted",
          },
        ]
      )
    })
  )

  it.effect("scopes export reads by organization", () =>
    Effect.gen(function* () {
      const repository = createMemoryExportsRepository()
      const service = createExportsService({
        audit: createTestAuditService(),
        createId: () => "export_artifact_1",
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      yield* service.createExportEffect({
        authorization: createExportAuthorization(),
        format: "json",
        organizationId: "org_1",
        sourceResource: {
          id: "claim_1",
          type: "evidence.claim",
        },
        title: "Evidence Packet",
      })

      const error = yield* Effect.flip(
        service.getExportEffect({
          authorization: createExportAuthorization({
            actor: {
              apiKeyId: "key_other",
              configId: "org_test",
              environment: "test",
              organizationId: "org_other",
              type: "api_key",
            },
          }),
          exportArtifactId: "export_artifact_1",
          organizationId: "org_other",
        })
      )

      expect(error).toBeInstanceOf(ExportNotFoundError)
    })
  )
})

function createTestAuditService() {
  const repository = createMemoryAuditEventRepository()

  return createAuditService({
    createId: createIdSequence(["audit_1", "audit_2", "audit_3", "audit_4"]),
    getRepository: () => repository,
  })
}

function createExportAuthorization(
  overrides: Partial<ExportAccessAuthorizationInput> = {}
): ExportAccessAuthorizationInput {
  return {
    actor: overrides.actor ?? {
      apiKeyId: "key_1",
      configId: "org_test",
      environment: "test",
      organizationId: "org_1",
      type: "api_key",
    },
    allowedActionIds: overrides.allowedActionIds,
    permissionGrants: overrides.permissionGrants ?? [
      {
        permissions: ["create", "read", "update"],
        resource: "export_artifact",
      },
    ],
  }
}

function createIdSequence(values: readonly string[]): () => string {
  let index = 0

  return () => values[index++] ?? "id_overflow"
}
