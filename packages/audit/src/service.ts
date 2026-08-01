import { Effect } from "effect"

import { AuditInputError, AuditRepositoryError, type AuditServiceError } from "./errors.js"
import type {
  GetResourceTimelineInput,
  ListAuditEventsInput,
  RecordAuditEventInput,
} from "./events.js"
import { redactAuditMetadataEffect } from "./metadata.js"
import type {
  AuditEventRecord,
  AuditEventRepository,
  CreateAuditEventRecordInput,
} from "./repository.js"

export type AuditHealth = {
  readonly ok: true
  readonly packageName: string
}

export type AuditServiceEffect<T> = Effect.Effect<T, AuditServiceError>

export type AuditService = {
  readonly checkHealthEffect: () => AuditServiceEffect<AuditHealth>
  readonly getResourceTimelineEffect: (
    input: GetResourceTimelineInput
  ) => AuditServiceEffect<AuditEventRecord[]>
  readonly listAuditEventsEffect: (
    input: ListAuditEventsInput
  ) => AuditServiceEffect<AuditEventRecord[]>
  readonly recordAuditEventEffect: (
    input: RecordAuditEventInput
  ) => AuditServiceEffect<AuditEventRecord>
}

export type CreateAuditServiceOptions = {
  readonly createId?: () => string
  readonly getRepository?: () => Promise<AuditEventRepository> | AuditEventRepository
  readonly now?: () => Date
  readonly packageName?: string
}

const defaultAuditEventLimit = 100
const maxAuditEventLimit = 500

export function createAuditService(options: CreateAuditServiceOptions = {}): AuditService {
  const createId = options.createId ?? createAuditEventId
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const packageName = options.packageName ?? "@repo/audit"
  const resolveRepositoryEffect = Effect.fn("audit.service.resolveRepository")(function* () {
    if (!getRepository) {
      const { createDefaultAuditEventRepositoryEffect } = yield* Effect.tryPromise({
        try: () => import("./repository.js"),
        catch: (cause) =>
          new AuditRepositoryError({
            cause,
            operation: "resolveAuditEventRepository",
          }),
      })

      return yield* createDefaultAuditEventRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new AuditRepositoryError({
          cause,
          operation: "resolveAuditEventRepository",
        }),
    })
  })
  const checkHealthEffect = Effect.fn("audit.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies AuditHealth)
  )
  const recordAuditEventEffect = Effect.fn("audit.service.record")(function* (
    input: RecordAuditEventInput
  ) {
    const recordInput = yield* normalizeRecordAuditEventInputEffect({
      createId,
      input,
      now,
    })
    const repository = yield* resolveRepositoryEffect()

    return yield* repository.createAuditEventEffect(recordInput)
  })
  const listAuditEventsEffect = Effect.fn("audit.service.list")(function* (
    input: ListAuditEventsInput
  ) {
    const normalized = yield* normalizeListAuditEventsInputEffect(input)
    const repository = yield* resolveRepositoryEffect()

    return yield* repository.listAuditEventsEffect(normalized)
  })
  const getResourceTimelineEffect = Effect.fn("audit.service.getResourceTimeline")(function* (
    input: GetResourceTimelineInput
  ) {
    return yield* listAuditEventsEffect({
      limit: input.limit,
      organizationId: input.organizationId,
      resource: input.resource,
    })
  })

  return {
    checkHealthEffect,
    getResourceTimelineEffect,
    listAuditEventsEffect,
    recordAuditEventEffect,
  }
}

export function createAuditEventId(): string {
  return `audit_${crypto.randomUUID()}`
}

const normalizeRecordAuditEventInputEffect = Effect.fn("audit.service.normalizeRecordInput")(
  function* (args: {
    readonly createId: () => string
    readonly input: RecordAuditEventInput
    readonly now: () => Date
  }) {
    const input = args.input
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const action = yield* normalizeRequiredTextEffect("action", input.action)
    const resource = yield* normalizeResourceEffect(input.resource, "resource")
    const target = input.target ? yield* normalizeResourceEffect(input.target, "target") : null
    const id = yield* normalizeRequiredTextEffect("id", args.createId())
    const actorId = yield* normalizeOptionalTextEffect("actor.id", input.actor.id)
    const workflowRunId = yield* normalizeOptionalTextEffect(
      "context.workflowRunId",
      input.context?.workflowRunId
    )
    const requestId = yield* normalizeOptionalTextEffect(
      "context.requestId",
      input.context?.requestId
    )
    const correlationId = yield* normalizeOptionalTextEffect(
      "context.correlationId",
      input.context?.correlationId
    )
    const idempotencyKey = yield* normalizeOptionalTextEffect(
      "context.idempotencyKey",
      input.context?.idempotencyKey
    )
    const message = yield* normalizeOptionalTextEffect("message", input.message)
    const metadataJson = yield* redactAuditMetadataEffect(input.metadata)
    const occurredAt = yield* normalizeDateEffect("occurredAt", input.occurredAt ?? args.now())

    return {
      action,
      actorId,
      actorType: input.actor.type,
      correlationId,
      id,
      idempotencyKey,
      message,
      metadataJson,
      occurredAt,
      organizationId,
      outcome: input.outcome,
      requestId,
      resourceId: resource.id,
      resourceType: resource.type,
      targetId: target?.id ?? null,
      targetType: target?.type ?? null,
      workflowRunId,
    } satisfies CreateAuditEventRecordInput
  }
)

const normalizeListAuditEventsInputEffect = Effect.fn("audit.service.normalizeListInput")(
  function* (input: ListAuditEventsInput) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const resource = input.resource
      ? yield* normalizeResourceEffect(input.resource, "resource")
      : undefined
    const action =
      input.action === undefined
        ? undefined
        : yield* normalizeRequiredTextEffect("action", input.action)
    const idempotencyKey = yield* normalizeOptionalTextEffect(
      "idempotencyKey",
      input.idempotencyKey
    )
    const limit = yield* normalizeAuditEventLimitEffect(input.limit)

    return {
      action,
      idempotencyKey,
      limit,
      organizationId,
      resource,
    }
  }
)

const normalizeResourceEffect = Effect.fn("audit.service.normalizeResource")(function* (
  resource: { readonly id: string; readonly type: string },
  field: string
) {
  return {
    id: yield* normalizeRequiredTextEffect(`${field}.id`, resource.id),
    type: yield* normalizeRequiredTextEffect(`${field}.type`, resource.type),
  }
})

const normalizeRequiredTextEffect = Effect.fn("audit.service.normalizeRequiredText")(function* (
  field: string,
  value: string
) {
  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new AuditInputError({
        field,
        message: `Audit ${field} must be a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeOptionalTextEffect = Effect.fn("audit.service.normalizeOptionalText")(function* (
  field: string,
  value: string | null | undefined
) {
  if (value === null || value === undefined) {
    return null
  }

  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new AuditInputError({
        field,
        message: `Audit ${field} must be omitted or a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeDateEffect = Effect.fn("audit.service.normalizeDate")(function* (
  field: string,
  value: Date
) {
  if (!Number.isFinite(value.getTime())) {
    return yield* Effect.fail(
      new AuditInputError({
        field,
        message: `Audit ${field} must be a valid Date.`,
      })
    )
  }

  return value
})

const normalizeAuditEventLimitEffect = Effect.fn("audit.service.normalizeLimit")(function* (
  limit: number | undefined
) {
  if (limit === undefined) {
    return defaultAuditEventLimit
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxAuditEventLimit) {
    return yield* Effect.fail(
      new AuditInputError({
        field: "limit",
        message: `Audit limit must be a safe integer from 1 through ${maxAuditEventLimit}.`,
      })
    )
  }

  return limit
})
