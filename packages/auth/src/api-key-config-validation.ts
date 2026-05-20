import { createUnknownApiKeyConfigError } from "./errors.js"
import {
  isApiKeyConfigId,
  resolveApiKeyReferenceType,
  type ApiKeyConfigId,
  type ApiKeyReferenceType,
} from "./policy.js"

export function parseRequiredApiKeyConfigId(configId: string): ApiKeyConfigId {
  if (isApiKeyConfigId(configId)) {
    return configId
  }

  throw createUnknownApiKeyConfigError(configId)
}

export function parseOptionalApiKeyConfigId(
  configId: string | undefined
): ApiKeyConfigId | undefined {
  if (!configId) {
    return undefined
  }

  return parseRequiredApiKeyConfigId(configId)
}

export function readApiKeyReferenceType(configId: string): ApiKeyReferenceType {
  const referenceType = resolveApiKeyReferenceType(configId)

  if (!referenceType) {
    throw createUnknownApiKeyConfigError(configId)
  }

  return referenceType
}
