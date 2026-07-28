import { createHash } from "node:crypto"

import { Effect } from "effect"

export function createSequenceIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}

export function requireFirstEffect<T>(records: readonly T[], message: string): Effect.Effect<T> {
  return Effect.sync(() => {
    const record = records[0]

    if (record === undefined) {
      throw new Error(message)
    }

    return record
  })
}

export function requireTextEffect(
  value: string | null | undefined,
  message: string
): Effect.Effect<string> {
  return Effect.sync(() => {
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(message)
    }

    return value
  })
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}
