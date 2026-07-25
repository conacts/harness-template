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
  const createId = options.createId ?? createAuditTestIdSequence(options.records)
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

function createAuditTestIdSequence(records: readonly AuditEventRecord[] = []): () => string {
  let index = records.reduce((greatestIndex, record) => {
    const seededIndex = parseAuditTestIdIndex(record.id)

    return seededIndex === null ? greatestIndex : Math.max(greatestIndex, seededIndex)
  }, 0)

  return () => {
    index += 1

    return `audit_test_${index}`
  }
}

function parseAuditTestIdIndex(id: string): number | null {
  const match = /^audit_test_([1-9]\d*)$/.exec(id)
  const indexText = match?.[1]

  if (indexText === undefined) {
    return null
  }

  const index = Number(indexText)

  return Number.isSafeInteger(index) && index < Number.MAX_SAFE_INTEGER ? index : null
}
