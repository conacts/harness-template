import { isApiPermissionSet, type ApiPermissionSet } from "./organization-policy.js"

export { isApiPermissionSet, normalizeOrganizationApiKeyGrant } from "./organization-policy.js"

export function normalizeApiPermissionSet(value: unknown): ApiPermissionSet | null {
  const normalized = normalizeJson(value)

  return isApiPermissionSet(normalized) ? normalized : null
}

function normalizeJson(value: unknown): unknown {
  if (typeof value !== "string") {
    return value
  }

  try {
    const parsed: unknown = JSON.parse(value)

    return typeof parsed === "string" ? normalizeJson(parsed) : parsed
  } catch {
    return value
  }
}
