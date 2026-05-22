export type JsonRecord = Readonly<Record<string, unknown>>

export function assertRecord(value: unknown, label: string): JsonRecord {
  if (isJsonRecord(value)) {
    return value
  }

  throw new Error(`Expected ${label} to be a JSON object.`)
}

export function readRecordField(record: JsonRecord, field: string, label: string): JsonRecord {
  return assertRecord(record[field], `${label}.${field}`)
}

export function readStringField(record: JsonRecord, field: string, label: string): string {
  const value = record[field]

  if (typeof value === "string" && value.length > 0) {
    return value
  }

  throw new Error(`Expected ${label}.${field} to be a non-empty string.`)
}

export function readNumberField(record: JsonRecord, field: string, label: string): number {
  const value = record[field]

  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  throw new Error(`Expected ${label}.${field} to be a finite number.`)
}

export function readStringArrayField(record: JsonRecord, field: string, label: string): string[] {
  const value = record[field]

  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value
  }

  throw new Error(`Expected ${label}.${field} to be an array of strings.`)
}

export function readRecordArrayField(
  record: JsonRecord,
  field: string,
  label: string
): JsonRecord[] {
  const value = record[field]

  if (Array.isArray(value) && value.every(isJsonRecord)) {
    return value
  }

  throw new Error(`Expected ${label}.${field} to be an array of JSON objects.`)
}

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
