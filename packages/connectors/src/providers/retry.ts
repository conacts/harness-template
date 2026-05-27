import type { ConnectorsProviderError } from "../errors.js"

export const connectorProviderErrorCategoryValues = [
  "capacity",
  "credentials",
  "cursor_invalid",
  "rate_limit",
  "remote",
  "resource",
  "unknown",
  "validation",
] as const

export const connectorProviderBackoffStrategyValues = [
  "exponential",
  "none",
  "provider_retry_after",
] as const

export type ConnectorProviderErrorCategory = (typeof connectorProviderErrorCategoryValues)[number]

export type ConnectorProviderBackoffStrategy =
  (typeof connectorProviderBackoffStrategyValues)[number]

export type ConnectorProviderRetryPolicy = {
  readonly backoffStrategy: ConnectorProviderBackoffStrategy
  readonly category: ConnectorProviderErrorCategory
  readonly maxAttempts: number
  readonly retryable: boolean
}

export function classifyConnectorProviderError(
  error: Pick<ConnectorsProviderError, "code" | "retryable">
): ConnectorProviderRetryPolicy {
  const code = error.code.toUpperCase()

  if (code.includes("RATE_LIMIT") || code.includes("QUOTA") || code.endsWith("HTTP_429")) {
    return {
      backoffStrategy: "provider_retry_after",
      category: "rate_limit",
      maxAttempts: 5,
      retryable: true,
    }
  }

  if (
    code.includes("CURSOR_INVALID") ||
    code.includes("INVALID_CURSOR") ||
    code.includes("INVALID_PAGE_TOKEN")
  ) {
    return {
      backoffStrategy: "none",
      category: "cursor_invalid",
      maxAttempts: 1,
      retryable: false,
    }
  }

  if (
    code.includes("TOKEN") ||
    code.includes("CREDENTIAL") ||
    code.includes("ACCOUNT_NOT_FOUND") ||
    code.endsWith("HTTP_401")
  ) {
    return {
      backoffStrategy: "none",
      category: "credentials",
      maxAttempts: 1,
      retryable: false,
    }
  }

  if (code.includes("TOO_LARGE") || code.includes("FILE_SIZE") || code.includes("CAPACITY")) {
    return {
      backoffStrategy: "none",
      category: "capacity",
      maxAttempts: 1,
      retryable: false,
    }
  }

  if (
    code.includes("BAD_REQUEST") ||
    code.includes("FIELD_MISSING") ||
    code.includes("UNSUPPORTED")
  ) {
    return {
      backoffStrategy: "none",
      category: "validation",
      maxAttempts: 1,
      retryable: false,
    }
  }

  if (code.includes("DELETED") || code.includes("NOT_FOUND") || code.endsWith("HTTP_404")) {
    return {
      backoffStrategy: "none",
      category: "resource",
      maxAttempts: 1,
      retryable: false,
    }
  }

  if (error.retryable) {
    return {
      backoffStrategy: "exponential",
      category: "remote",
      maxAttempts: 3,
      retryable: true,
    }
  }

  return {
    backoffStrategy: "none",
    category: "unknown",
    maxAttempts: 1,
    retryable: false,
  }
}

export function createConnectorProviderRetryMetadata(
  error: Pick<
    ConnectorsProviderError,
    "code" | "operation" | "providerId" | "resourceId" | "retryable"
  >
): Readonly<Record<string, unknown>> {
  const policy = classifyConnectorProviderError(error)

  return {
    providerBackoffStrategy: policy.backoffStrategy,
    providerErrorCategory: policy.category,
    providerErrorCode: error.code,
    providerId: error.providerId,
    providerMaxAttempts: policy.maxAttempts,
    providerOperation: error.operation,
    providerResourceId: error.resourceId,
    providerRetryable: policy.retryable,
  }
}
