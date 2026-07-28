import { Effect, type Schema } from "effect"

import { AuditMetadataError } from "./errors.js"

export type AuditMetadata = Schema.JsonObject
export type AuditMetadataInput = Readonly<Record<string, unknown>>

const maxMetadataDepth = 8
const redactedValue = "[REDACTED]"
const exactSensitiveKeys = new Set([
  "authorization",
  "body",
  "content",
  "document",
  "headers",
  "prompt",
  "providerresponse",
  "raw",
  "rawdocument",
  "rawprompt",
  "rawproviderpayload",
  "requestbody",
  "requestheaders",
  "responsebody",
  "responseheaders",
  "token",
])
const sensitiveKeyFragments = [
  "apikey",
  "authorization",
  "cookie",
  "credential",
  "password",
  "privatekey",
  "providerresponse",
  "rawdocument",
  "rawprompt",
  "rawproviderpayload",
  "requestbody",
  "requestheaders",
  "responsebody",
  "responseheaders",
  "secret",
]

export function redactAuditMetadataEffect(
  metadata: AuditMetadataInput | null | undefined
): Effect.Effect<AuditMetadata | null, AuditMetadataError> {
  if (metadata === null || metadata === undefined) {
    return Effect.succeed(null)
  }

  return sanitizeAuditMetadataObjectEffect(metadata, "$", 0)
}

export function isSensitiveAuditMetadataKey(key: string): boolean {
  const normalized = normalizeMetadataKey(key)

  return (
    exactSensitiveKeys.has(normalized) ||
    sensitiveKeyFragments.some((fragment) => normalized.includes(fragment))
  )
}

function sanitizeAuditMetadataObjectEffect(
  metadata: Readonly<Record<string, unknown>>,
  path: string,
  depth: number
): Effect.Effect<AuditMetadata, AuditMetadataError> {
  return Effect.gen(function* () {
    if (depth > maxMetadataDepth) {
      return yield* Effect.fail(
        new AuditMetadataError({
          message: `Audit metadata exceeds the maximum depth of ${maxMetadataDepth}.`,
          path,
        })
      )
    }

    const output: Record<string, Schema.Json> = {}

    for (const [key, value] of Object.entries(metadata)) {
      const childPath = `${path}.${key}`

      output[key] = isSensitiveAuditMetadataKey(key)
        ? redactedValue
        : yield* sanitizeAuditMetadataValueEffect(value, childPath, depth + 1)
    }

    return output
  })
}

function sanitizeAuditMetadataValueEffect(
  value: unknown,
  path: string,
  depth: number
): Effect.Effect<Schema.Json, AuditMetadataError> {
  return Effect.gen(function* () {
    if (value === null || typeof value === "string" || typeof value === "boolean") {
      return value
    }

    if (typeof value === "number") {
      if (Number.isFinite(value)) {
        return value
      }

      return yield* Effect.fail(
        new AuditMetadataError({
          message: "Audit metadata numbers must be finite JSON numbers.",
          path,
        })
      )
    }

    if (Array.isArray(value)) {
      return yield* sanitizeAuditMetadataArrayEffect(value, path, depth)
    }

    if (isPlainRecord(value)) {
      return yield* sanitizeAuditMetadataObjectEffect(value, path, depth)
    }

    return yield* Effect.fail(
      new AuditMetadataError({
        message: "Audit metadata must be JSON-compatible.",
        path,
      })
    )
  })
}

function sanitizeAuditMetadataArrayEffect(
  values: readonly unknown[],
  path: string,
  depth: number
): Effect.Effect<readonly Schema.Json[], AuditMetadataError> {
  return Effect.gen(function* () {
    if (depth > maxMetadataDepth) {
      return yield* Effect.fail(
        new AuditMetadataError({
          message: `Audit metadata exceeds the maximum depth of ${maxMetadataDepth}.`,
          path,
        })
      )
    }

    const output: Schema.Json[] = []

    for (const [index, value] of values.entries()) {
      output.push(yield* sanitizeAuditMetadataValueEffect(value, `${path}[${index}]`, depth + 1))
    }

    return output
  })
}

function normalizeMetadataKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "")
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false
  }

  const prototype = Reflect.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}
