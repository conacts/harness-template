import { createAuditService, type AuditEventRecord, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { StorageObjectRecord, StorageService } from "@repo/storage"
import { Effect } from "effect"

import { createMarkdownExportRenderer, type MarkdownExportInput } from "../../renderers/index.js"
import {
  createMemoryExportsRepository,
  type ExportArtifactRecord,
  type ExportsRepository,
} from "../../repository/index.js"
import { createExportsService, type ExportsService } from "../../service/index.js"
import { createFakeExportStorageService } from "../storage.js"
import { exportsTestDate } from "../types.js"

export type CreateCompletedMarkdownExportScenarioOptions = {
  readonly createdByUserId?: string | null
  readonly fileName?: string
  readonly markdown?: MarkdownExportInput
  readonly organizationId?: string
  readonly sourceResourceId?: string
  readonly sourceResourceType?: string
  readonly title?: string
  readonly workspaceId?: string | null
}

export type CompletedMarkdownExportScenario = {
  readonly auditEvents: readonly AuditEventRecord[]
  readonly auditService: AuditService
  readonly exportArtifact: ExportArtifactRecord
  readonly repository: ExportsRepository
  readonly service: ExportsService
  readonly storageObject: StorageObjectRecord
  readonly storageService: StorageService
}

export const createCompletedMarkdownExportScenarioEffect = Effect.fn(
  "exports.testing.scenarios.createCompletedMarkdownExport"
)(function* (options: CreateCompletedMarkdownExportScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_exports_scenario"
  const workspaceId = options.workspaceId ?? "workspace_exports_scenario"
  const createdByUserId = options.createdByUserId ?? "user_exports_scenario"
  const auditRepository = createMemoryAuditEventRepository()
  const auditService = createAuditService({
    createId: createSequentialIdFactory("audit_exports_scenario"),
    getRepository: () => auditRepository,
    now: () => exportsTestDate,
  })
  const repository = createMemoryExportsRepository({
    workspaceOrganizationIds: createScenarioWorkspaceMap(workspaceId, organizationId),
  })
  const storageService = createFakeExportStorageService()
  const service = createExportsService({
    audit: auditService,
    createId: () => "export_artifact_exports_scenario",
    getRepository: () => repository,
    now: () => exportsTestDate,
    storage: storageService,
  })
  const exportArtifact = yield* service.renderAndStoreExportEffect({
    actor: {
      id: createdByUserId,
      type: "user",
    },
    context: {
      correlationId: "corr_exports_scenario",
      requestId: "req_exports_scenario",
    },
    createdByUserId,
    fileName: options.fileName ?? "evidence-packet.md",
    organizationId,
    renderer: createMarkdownExportRenderer(),
    rendererInput: options.markdown ?? {
      body: "Customer data is encrypted at rest.",
      title: "Evidence Packet",
    },
    sourceResource: {
      id: options.sourceResourceId ?? "eclaim_exports_scenario",
      type: options.sourceResourceType ?? "evidence.claim",
    },
    title: options.title ?? "Evidence Packet",
    workspaceId,
  })
  const storageObjects = yield* storageService.listStorageObjectsEffect({
    owner: {
      organizationId,
      type: "organization",
    },
  })
  const storageObject = yield* requireScenarioRecordEffect(
    storageObjects.find((record) => record.id === exportArtifact.storageObjectId),
    "Expected completed export scenario to create a storage object."
  )
  const auditEvents = yield* auditService.listAuditEventsEffect({
    limit: 20,
    organizationId,
  })

  return {
    auditEvents,
    auditService,
    exportArtifact,
    repository,
    service,
    storageObject,
    storageService,
  } satisfies CompletedMarkdownExportScenario
})

function createSequentialIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}

function createScenarioWorkspaceMap(
  workspaceId: string | null,
  organizationId: string
): ReadonlyMap<string, string> {
  return workspaceId ? new Map([[workspaceId, organizationId]]) : new Map()
}

function requireScenarioRecordEffect<TRecord>(
  record: TRecord | undefined,
  message: string
): Effect.Effect<TRecord, Error> {
  return record ? Effect.succeed(record) : Effect.fail(new Error(message))
}
