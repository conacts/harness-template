import type { AiGenerationMetadata } from "@repo/db/schema"

type AiJsonValue =
  | boolean
  | null
  | number
  | string
  | readonly AiJsonValue[]
  | { readonly [key: string]: AiJsonValue }

const invalidMetadataMessage = "AI generation metadata must contain only JSON-safe values."

export function snapshotAiGenerationMetadata(
  value: AiGenerationMetadata | null
): AiGenerationMetadata | null {
  if (value === null) {
    return null
  }

  if (!isPlainRecord(value)) {
    throw new TypeError(invalidMetadataMessage)
  }

  return snapshotAiJsonRecord(value, new WeakSet())
}

function snapshotAiJsonValue(value: unknown, ancestors: WeakSet<object>): AiJsonValue {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return value
  }

  if (Array.isArray(value)) {
    return snapshotContainer(value, ancestors, () =>
      Array.from({ length: value.length }, (_, index) => {
        if (!(index in value)) {
          throw new TypeError(invalidMetadataMessage)
        }

        return snapshotAiJsonValue(value[index], ancestors)
      })
    )
  }

  if (isPlainRecord(value)) {
    return snapshotAiJsonRecord(value, ancestors)
  }

  throw new TypeError(invalidMetadataMessage)
}

function snapshotAiJsonRecord(
  value: Readonly<Record<string, unknown>>,
  ancestors: WeakSet<object>
): { readonly [key: string]: AiJsonValue } {
  return snapshotContainer(value, ancestors, () => {
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new TypeError(invalidMetadataMessage)
    }

    const snapshot: Record<string, AiJsonValue> = {}

    for (const key of Object.keys(value)) {
      Object.defineProperty(snapshot, key, {
        configurable: true,
        enumerable: true,
        value: snapshotAiJsonValue(value[key], ancestors),
        writable: true,
      })
    }

    return snapshot
  })
}

function snapshotContainer<T>(value: object, ancestors: WeakSet<object>, snapshot: () => T): T {
  if (ancestors.has(value)) {
    throw new TypeError(invalidMetadataMessage)
  }

  ancestors.add(value)

  try {
    return snapshot()
  } finally {
    ancestors.delete(value)
  }
}

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false
  }

  const prototype = Reflect.getPrototypeOf(value)

  return prototype === null || prototype === Object.prototype
}
