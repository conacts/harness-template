import type { AuditService } from "@repo/audit"
import { createAuditTestHarness, type AuditTestHarness } from "@repo/audit/testing"

import {
  createInMemoryWorkspaceOutboxRepository,
  createNoopWorkspaceQueuePublisher,
  type WorkspaceQueuePublisher,
} from "../queues/index.js"
import type { WorkspaceRecord } from "../repository.js"
import { createWorkspacesService, type WorkspacesService } from "../service.js"
import { createInMemoryWorkspaceRepository } from "./repository.js"

export type CreateDirectWorkspacesTestHarnessOptions = {
  readonly auditRecorder?: Pick<AuditService, "recordAuditEventEffect">
  readonly queuePublisher?: WorkspaceQueuePublisher
  readonly workspaceRecords?: readonly WorkspaceRecord[]
}

export type DirectWorkspacesTestHarness = {
  readonly audit: AuditTestHarness
  readonly outbox: ReturnType<typeof createInMemoryWorkspaceOutboxRepository>
  readonly persistenceMode: "direct"
  readonly queuePublisher: WorkspaceQueuePublisher
  readonly service: WorkspacesService
  readonly workspaces: ReturnType<typeof createInMemoryWorkspaceRepository>
}

export function createDirectWorkspacesTestHarness(
  options: CreateDirectWorkspacesTestHarnessOptions = {}
): DirectWorkspacesTestHarness {
  const defaultAudit = createAuditTestHarness()
  const audit = {
    ...defaultAudit,
    auditService: createHarnessAuditService(defaultAudit.auditService, options.auditRecorder),
  }
  const outbox = createInMemoryWorkspaceOutboxRepository()
  const queuePublisher = options.queuePublisher ?? createNoopWorkspaceQueuePublisher()
  const workspaces = createInMemoryWorkspaceRepository([...(options.workspaceRecords ?? [])])
  const persistenceMode: "direct" = "direct"
  const service = createWorkspacesService({
    audit: audit.auditService,
    getOutboxRepository: () => outbox,
    getRepository: () => workspaces.repository,
    persistenceMode,
    queuePublisher,
  })

  return {
    audit,
    outbox,
    persistenceMode,
    queuePublisher,
    service,
    workspaces,
  }
}

function createHarnessAuditService(
  auditService: AuditService,
  auditRecorder: Pick<AuditService, "recordAuditEventEffect"> | undefined
): AuditService {
  return {
    ...auditService,
    recordAuditEventEffect:
      auditRecorder?.recordAuditEventEffect ?? auditService.recordAuditEventEffect,
  }
}
