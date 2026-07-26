import { createHash } from "node:crypto"

export function createSha256Hash(value: string): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`
}

function serializeUnknown(value: unknown): string {
  const serialized: unknown = JSON.stringify(value)

  return typeof serialized === "string" ? serialized : String(value)
}

export function createUnknownHash(value: unknown): string {
  return createSha256Hash(serializeUnknown(value))
}
