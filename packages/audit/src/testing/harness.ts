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
  const now = options.now ?? (() => new Date(auditTestDate.getTime()))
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
  let index = 0n

  for (const record of records) {
    const seededIndex = parseAuditTestIdIndex(record.id)

    if (seededIndex !== null && seededIndex > index) {
      index = seededIndex
    }
  }

  return () => {
    index += 1n

    return `audit_test_${index}`
  }
}

function parseAuditTestIdIndex(id: string): bigint | null {
  const match = /^audit_test_([1-9]\d*)$/.exec(id)
  const indexText = match?.[1]

  if (indexText === undefined) {
    return null
  }

  return BigInt(indexText)
}
