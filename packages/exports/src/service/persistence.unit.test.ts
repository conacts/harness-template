import { AuditRepositoryError, createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { StorageService } from "@repo/storage"
import { Effect } from "effect"
import { describe, expect, it } from "@effect/vitest"

import {
  createExportsService,
  createMarkdownExportRenderer,
  createMemoryExportsRepository,
  ExportAuditRecordError,
  ExportRepositoryError,
  type ExportAccessAuthorizationInput,
  type ExportRenderer,
  type ExportSourceResourceValidator,
  type ExportsPersistenceMode,
  type ExportsRepository,
  type ExportsRepositoryResolver,
  type MarkdownExportInput,
  type RunExportsLifecycleTransactionEffect,
} from "../index.js"
import { exportAuditActions } from "../audit/index.js"
import { createFakeExportStorageService, exportsTestDate } from "../testing/index.js"

describe("exports service persistence", () => {
  /* oxlint-disable vitest/no-standalone-expect -- @effect/vitest it.effect callbacks are test scopes. */
  it.effect(
    "keeps source validation, rendering, Storage work, and root reads outside a custom runner",
    () =>
      Effect.gen(function* () {
        const auditRepository = createMemoryAuditEventRepository()
        const baseAuditService = createAuditService({
          createId: createSequenceId(["audit_exports_custom_1", "audit_exports_custom_2"]),
          getRepository: () => auditRepository,
          now: () => exportsTestDate,
        })
        const repository = createMemoryExportsRepository()
        const baseStorageService = createFakeExportStorageService()
        let insideRunner = false
        let runnerCallCount = 0
        const auditStates: boolean[] = []
        const rendererStates: boolean[] = []
        const rootRepositoryStates: boolean[] = []
        const sourceValidationStates: boolean[] = []
        const storageReserveStates: boolean[] = []
        const storageUploadStates: boolean[] = []
        const auditService = observeAuditWrites(baseAuditService, auditStates, () => insideRunner)
        const getRepository: ExportsRepositoryResolver = () => {
          rootRepositoryStates.push(insideRunner)
          return repository
        }
        const runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect = (run) =>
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
        const sourceResources: ExportSourceResourceValidator = {
          validateEffect: () =>
            Effect.sync(() => {
              sourceValidationStates.push(insideRunner)
            }),
        }
        const baseRenderer = createMarkdownExportRenderer()
        const renderer: ExportRenderer<MarkdownExportInput> = {
          format: baseRenderer.format,
          renderEffect: (input) =>
            Effect.sync(() => {
              rendererStates.push(insideRunner)
            }).pipe(Effect.flatMap(() => baseRenderer.renderEffect(input))),
        }
        const storageService: StorageService = {
          ...baseStorageService,
          reserveStorageObjectEffect: (input) =>
            Effect.sync(() => {
              storageReserveStates.push(insideRunner)
            }).pipe(Effect.flatMap(() => baseStorageService.reserveStorageObjectEffect(input))),
          uploadReservedStorageObjectEffect: (input) =>
            Effect.sync(() => {
              storageUploadStates.push(insideRunner)
            }).pipe(
              Effect.flatMap(() => baseStorageService.uploadReservedStorageObjectEffect(input))
            ),
        }
        const persistenceMode: ExportsPersistenceMode = "custom-transaction"
        const service = createExportsService({
          createId: () => "export_custom_transaction_1",
          getRepository,
          now: () => exportsTestDate,
          persistenceMode,
          runLifecycleTransactionEffect,
          sourceResources,
          storage: storageService,
        })
        const organizationId = "org_exports_custom"
        const authorization = createExportAuthorization(organizationId)
        const completed = yield* service.renderAndStoreExportEffect({
          authorization,
          organizationId,
          renderer,
          rendererInput: {
            body: "Custom transaction boundaries stay short.",
            title: "Custom Export",
          },
          sourceResource: {
            id: "eclaim_exports_custom",
            type: "evidence_claim",
          },
          title: "Custom Export",
        })
        const fetched = yield* service.getExportEffect({
          authorization,
          exportArtifactId: completed.id,
          organizationId,
        })
        const auditEvents = yield* baseAuditService.listAuditEventsEffect({
          organizationId,
        })

        expect(runnerCallCount).toBe(2)
        expect(rootRepositoryStates.length).toBeGreaterThan(0)
        expect(rootRepositoryStates.every((state) => state === false)).toBe(true)
        expect(sourceValidationStates).toEqual([false])
        expect(rendererStates).toEqual([false])
        expect(storageReserveStates).toEqual([false])
        expect(storageUploadStates).toEqual([false])
        expect(auditStates).toEqual([true, true])
        expect(fetched).toEqual(completed)
        expect(completed.status).toBe("completed")
        expect(auditEvents.map((event) => event.action).sort()).toEqual(
          [exportAuditActions.completed, exportAuditActions.created].sort()
        )
      })
  )

  it.effect("persists completion compensation and deletes Storage outside a custom runner", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const auditService = createAuditService({
        getRepository: () => auditRepository,
        now: () => exportsTestDate,
      })
      const baseRepository = createMemoryExportsRepository()
      const baseStorageService = createFakeExportStorageService()
      const completionError = new ExportRepositoryError({
        cause: new Error("Completion repository failed."),
        operation: "completeExportArtifact",
      })
      let insideRunner = false
      let runnerCallCount = 0
      const cleanupStates: Array<{ readonly operation: string; readonly state: boolean }> = []
      const rootRepositoryStates: boolean[] = []
      const storageDeleteStates: boolean[] = []
      const repository = {
        ...baseRepository,
        completeExportArtifactEffect: () => Effect.fail(completionError),
        createExportStorageCleanupRequestEffect: (input) =>
          Effect.sync(() => {
            cleanupStates.push({
              operation: "create",
              state: insideRunner,
            })
          }).pipe(
            Effect.flatMap(() => baseRepository.createExportStorageCleanupRequestEffect(input))
          ),
        getExportStorageCleanupRequestEffect: (input) =>
          Effect.sync(() => {
            cleanupStates.push({
              operation: "get",
              state: insideRunner,
            })
          }).pipe(Effect.flatMap(() => baseRepository.getExportStorageCleanupRequestEffect(input))),
        markExportStorageCleanupRequestCompletedEffect: (input) =>
          Effect.sync(() => {
            cleanupStates.push({
              operation: "complete",
              state: insideRunner,
            })
          }).pipe(
            Effect.flatMap(() =>
              baseRepository.markExportStorageCleanupRequestCompletedEffect(input)
            )
          ),
      } satisfies ExportsRepository
      const storageService: StorageService = {
        ...baseStorageService,
        deleteStorageObjectEffect: (input) =>
          Effect.sync(() => {
            storageDeleteStates.push(insideRunner)
          }).pipe(Effect.flatMap(() => baseStorageService.deleteStorageObjectEffect(input))),
      }
      const getRepository: ExportsRepositoryResolver = () => {
        rootRepositoryStates.push(insideRunner)
        return repository
      }
      const runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect = (run) =>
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
      const service = createExportsService({
        createId: () => "export_custom_compensation_1",
        createStorageCleanupRequestId: () => "export_cleanup_custom_1",
        getRepository,
        now: () => exportsTestDate,
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
        storage: storageService,
      })
      const organizationId = "org_exports_custom_compensation"
      const error = yield* Effect.flip(
        service.renderAndStoreExportEffect({
          authorization: createExportAuthorization(organizationId),
          organizationId,
          renderer: createMarkdownExportRenderer(),
          rendererInput: {
            body: "Completion fails after upload.",
            title: "Compensated Export",
          },
          sourceResource: {
            id: "source_exports_custom_compensation",
            type: "opaque_source",
          },
          title: "Compensated Export",
        })
      )
      const cleanupRequest = yield* baseRepository.getExportStorageCleanupRequestEffect({
        cleanupRequestId: "export_cleanup_custom_1",
      })
      const storageObjects = yield* baseStorageService.listStorageObjectsEffect({
        owner: {
          organizationId,
          type: "organization",
        },
      })

      expect(error).toBe(completionError)
      expect(runnerCallCount).toBe(2)
      expect(rootRepositoryStates.length).toBeGreaterThan(0)
      expect(rootRepositoryStates.every((state) => state === false)).toBe(true)
      expect(cleanupStates.map(({ operation }) => operation)).toEqual(["create", "get", "complete"])
      expect(cleanupStates.every(({ state }) => state === false)).toBe(true)
      expect(storageDeleteStates).toEqual([false])
      expect(cleanupRequest?.status).toBe("completed")
      expect(storageObjects[0]?.status).toBe("deleted")
    })
  )

  it.effect("retains an earlier Export write when direct-mode Audit recording fails", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const auditService = createAuditService({
        getRepository: () => auditRepository,
        now: () => exportsTestDate,
      })
      const repository = createMemoryExportsRepository()
      const organizationId = "org_exports_direct_audit_failure"
      const exportArtifactId = "export_direct_audit_failure_1"
      const service = createExportsService({
        audit: auditService,
        createId: () => exportArtifactId,
        getRepository: () => repository,
        now: () => exportsTestDate,
        persistenceMode: "direct",
      })
      const error = yield* Effect.flip(
        service.createExportEffect({
          authorization: createExportAuthorization(organizationId),
          context: {
            requestId: " ",
          },
          format: "markdown",
          organizationId,
          sourceResource: {
            id: "source_exports_direct_audit_failure",
            type: "opaque_source",
          },
          title: "Direct Export",
        })
      )
      const persisted = yield* repository.getExportArtifactEffect({
        exportArtifactId,
        organizationId,
      })

      expect(error).toBeInstanceOf(ExportAuditRecordError)
      expect(persisted?.id).toBe(exportArtifactId)
      expect(persisted?.status).toBe("pending")
    })
  )

  it.effect(
    "preserves a direct completed link when completion Audit fails without deleting Storage",
    () =>
      Effect.gen(function* () {
        const auditRepository = createMemoryAuditEventRepository()
        const baseAuditService = createAuditService({
          getRepository: () => auditRepository,
          now: () => exportsTestDate,
        })
        const auditService: AuditService = {
          ...baseAuditService,
          recordAuditEventEffect: (input) =>
            input.action === exportAuditActions.completed
              ? Effect.fail(
                  new AuditRepositoryError({
                    cause: new Error("Completion Audit failed."),
                    operation: "recordCompletion",
                  })
                )
              : baseAuditService.recordAuditEventEffect(input),
        }
        const repository = createMemoryExportsRepository()
        const baseStorageService = createFakeExportStorageService()
        let deleteCallCount = 0
        const storageService: StorageService = {
          ...baseStorageService,
          deleteStorageObjectEffect: (input) =>
            Effect.sync(() => {
              deleteCallCount += 1
            }).pipe(Effect.flatMap(() => baseStorageService.deleteStorageObjectEffect(input))),
        }
        const organizationId = "org_exports_direct_completion_audit_failure"
        const exportArtifactId = "export_direct_completion_audit_failure_1"
        const service = createExportsService({
          audit: auditService,
          createId: () => exportArtifactId,
          createStorageCleanupRequestId: () => "export_cleanup_direct_audit_failure_1",
          getRepository: () => repository,
          now: () => exportsTestDate,
          persistenceMode: "direct",
          storage: storageService,
        })
        const error = yield* Effect.flip(
          service.renderAndStoreExportEffect({
            authorization: createExportAuthorization(organizationId),
            organizationId,
            renderer: createMarkdownExportRenderer(),
            rendererInput: {
              body: "The completed link remains authoritative.",
              title: "Direct Completion",
            },
            sourceResource: {
              id: "source_exports_direct_completion_audit_failure",
              type: "opaque_source",
            },
            title: "Direct Completion",
          })
        )
        const persisted = yield* repository.getExportArtifactEffect({
          exportArtifactId,
          organizationId,
        })
        const cleanupRequests = yield* repository.listReadyExportStorageCleanupRequestsEffect({
          now: exportsTestDate,
        })
        const storageObjects = yield* baseStorageService.listStorageObjectsEffect({
          owner: {
            organizationId,
            type: "organization",
          },
        })

        expect(error).toBeInstanceOf(ExportAuditRecordError)
        expect(persisted?.status).toBe("completed")
        expect(persisted?.storageObjectId).toBe("obj_export_1")
        expect(cleanupRequests).toEqual([])
        expect(deleteCallCount).toBe(0)
        expect(storageObjects[0]?.status).toBe("available")
      })
  )

  /* oxlint-enable vitest/no-standalone-expect */
  it("rejects invalid untyped persistence combinations at construction", () => {
    const auditRepository = createMemoryAuditEventRepository()
    const auditService = createAuditService({
      getRepository: () => auditRepository,
    })
    const repository = createMemoryExportsRepository()
    const runLifecycleTransactionEffect: RunExportsLifecycleTransactionEffect = (run) =>
      run({
        auditService,
        repository,
      })

    expect(() =>
      // @ts-expect-error Database persistence rejects repository overrides.
      createExportsService({
        getRepository: () => repository,
      })
    ).toThrow(/Select direct or custom-transaction persistence explicitly/)
    expect(() =>
      // @ts-expect-error Database persistence rejects Audit overrides.
      createExportsService({
        audit: auditService,
      })
    ).toThrow(/Select direct or custom-transaction persistence explicitly/)
    expect(() =>
      createExportsService({
        persistenceMode: "direct",
        // @ts-expect-error Direct persistence rejects lifecycle transaction runners.
        runLifecycleTransactionEffect,
      })
    ).toThrow(/Select custom-transaction persistence explicitly/)
    expect(() =>
      createExportsService({
        // @ts-expect-error Direct persistence requires a repository resolver function.
        getRepository: "not-a-function",
        persistenceMode: "direct",
      })
    ).toThrow(/getRepository must be a repository resolver function/)
    expect(() =>
      // @ts-expect-error Custom-transaction persistence requires a lifecycle runner.
      createExportsService({
        getRepository: () => repository,
        persistenceMode: "custom-transaction",
      })
    ).toThrow(/requires runLifecycleTransactionEffect/)
    expect(() =>
      // @ts-expect-error Custom-transaction persistence requires a root repository resolver.
      createExportsService({
        persistenceMode: "custom-transaction",
        runLifecycleTransactionEffect,
      })
    ).toThrow(/requires getRepository for root reads and cleanup persistence/)
    expect(() =>
      createExportsService({
        audit: auditService,
        getRepository: () => repository,
        // @ts-expect-error Custom-transaction persistence rejects Audit overrides.
        persistenceMode: "custom-transaction",
        // @ts-expect-error Custom-transaction persistence rejects Audit overrides.
        runLifecycleTransactionEffect,
      })
    ).toThrow(/runner must provide its transaction-scoped audit service/)
    expect(() =>
      createExportsService({
        // @ts-expect-error Unsupported persistence modes fail loudly at runtime.
        persistenceMode: "unsupported",
      })
    ).toThrow(/Unsupported Exports persistence mode/)
  })
})

function observeAuditWrites(
  auditService: AuditService,
  states: boolean[],
  readState: () => boolean
): AuditService {
  return {
    ...auditService,
    recordAuditEventEffect: (input) =>
      Effect.sync(() => {
        states.push(readState())
      }).pipe(Effect.flatMap(() => auditService.recordAuditEventEffect(input))),
  }
}

function createExportAuthorization(organizationId: string): ExportAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `key_${organizationId}`,
      configId: "org_test",
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      {
        permissions: ["create", "read", "update"],
        resource: "export_artifact",
      },
    ],
  }
}

function createSequenceId(values: readonly string[]): () => string {
  let index = 0

  return () => values[index++] ?? "audit_exports_overflow"
}
