export const POSTGRES_SQLSTATE = {
  checkViolation: "23514",
  deadlockDetected: "40P01",
  foreignKeyViolation: "23503",
  serializationFailure: "40001",
  uniqueViolation: "23505",
} as const

export type PostgresErrorKind =
  | "conflict"
  | "invalid_reference"
  | "retryable_transaction"
  | "unknown"
  | "validation"

export type PostgresErrorClassification = {
  readonly code: string | null
  readonly constraint: string | null
  readonly kind: PostgresErrorKind
}

type PostgresErrorInfo = {
  readonly code: string
  readonly constraint: string | null
}

export function classifyPostgresError(cause: unknown): PostgresErrorClassification {
  const info = findPostgresErrorInfo(cause)

  if (!info) {
    return {
      code: null,
      constraint: null,
      kind: "unknown",
    }
  }

  switch (info.code) {
    case POSTGRES_SQLSTATE.uniqueViolation:
      return {
        ...info,
        kind: "conflict",
      }
    case POSTGRES_SQLSTATE.foreignKeyViolation:
      return {
        ...info,
        kind: "invalid_reference",
      }
    case POSTGRES_SQLSTATE.checkViolation:
      return {
        ...info,
        kind: "validation",
      }
    case POSTGRES_SQLSTATE.serializationFailure:
    case POSTGRES_SQLSTATE.deadlockDetected:
      return {
        ...info,
        kind: "retryable_transaction",
      }
    default:
      return {
        ...info,
        kind: "unknown",
      }
  }
}

export function isPostgresError(cause: unknown, code: string, constraint?: string): boolean {
  const classification = classifyPostgresError(cause)

  if (classification.code !== code) {
    return false
  }

  return constraint === undefined || classification.constraint === constraint
}

function findPostgresErrorInfo(
  cause: unknown,
  seen: ReadonlySet<unknown> = new Set()
): PostgresErrorInfo | null {
  if (!isObject(cause) || seen.has(cause)) {
    return null
  }

  const code = cause.code

  if (typeof code === "string" && isSqlStateCode(code)) {
    return {
      code,
      constraint: typeof cause.constraint === "string" ? cause.constraint : null,
    }
  }

  const nextSeen = new Set(seen)
  nextSeen.add(cause)

  return findPostgresErrorInfo(cause.cause, nextSeen)
}

function isObject(value: unknown): value is {
  readonly cause?: unknown
  readonly code?: unknown
  readonly constraint?: unknown
} {
  return typeof value === "object" && value !== null
}

function isSqlStateCode(code: string): boolean {
  return /^[0-9A-Z]{5}$/.test(code)
}
