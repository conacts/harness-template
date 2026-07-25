import type { AgentJsonObject, AgentJsonValue } from "../agents.js"

export function snapshotAgentJsonObject(
  value: Readonly<Record<string, unknown>> | null
): AgentJsonObject | null {
  if (!value) {
    return null
  }

  const snapshot: Record<string, AgentJsonValue> = {}

  for (const [key, entry] of Object.entries(value)) {
    const jsonValue = snapshotAgentJsonValue(entry)

    if (jsonValue !== undefined) {
      snapshot[key] = jsonValue
    }
  }

  return snapshot
}

function snapshotAgentJsonValue(value: unknown): AgentJsonValue | undefined {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "number" ||
    typeof value === "string"
  ) {
    return value
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => snapshotAgentJsonValue(entry))
      .filter((entry): entry is AgentJsonValue => entry !== undefined)
  }

  if (isReadonlyRecord(value)) {
    return snapshotAgentJsonObject(value) ?? {}
  }

  return undefined
}

function isReadonlyRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
