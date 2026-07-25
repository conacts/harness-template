import type { AuditEventRecord, AuditEventRepository } from "../repository.js"
import { createAuditService, type AuditService } from "../service.js"
import { createMemoryAuditEventRepository } from "./repository.js"
import { auditTestDate } from "./types.js"

export type CreateAuditTestHarnessOptions = {
  readonly createId?: () => string
  readonly now?: () => Date
  readonly records?: readonly AuditEventRecord[]
}

export type AuditTestHarness = {
  readonly auditRepository: AuditEventRepository
  readonly auditService: AuditService
}

export function createAuditTestHarness(
  options: CreateAuditTestHarnessOptions = {}
): AuditTestHarness {
  const now = options.now ?? (() => auditTestDate)
  const createId = options.createId ?? createAuditTestIdSequence()
  const auditRepository = createMemoryAuditEventRepository({
    now,
    records: options.records,
  })
  const auditService = createAuditService({
    createId,
    getRepository: () => auditRepository,
    now,
  })

  return {
    auditRepository,
    auditService,
  }
}

function createAuditTestIdSequence(): () => string {
  let index = 0

  return () => {
    index += 1

    return `audit_test_${index}`
  }
}
