import type { ApiPermissionSet } from "./policy.js"

export function normalizeApiPermissionSet(value: unknown): ApiPermissionSet | null {
  const normalized = normalizeJson(value)

  return isApiPermissionSet(normalized) ? normalized : null
}

export function isApiPermissionSet(value: unknown): value is ApiPermissionSet {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false
  }

  return Object.values(value).every(
    (actions) => Array.isArray(actions) && actions.every((action) => typeof action === "string")
  )
}

function normalizeJson(value: unknown): unknown {
  if (typeof value !== "string") {
    return value
  }

  try {
    const parsed = JSON.parse(value)

    return typeof parsed === "string" ? normalizeJson(parsed) : parsed
  } catch {
    return value
  }
}
