import { db } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { and, count, desc, eq, type SQL } from "drizzle-orm"
import { Effect } from "effect"

import {
  parseOptionalApiKeyConfigId,
  parseRequiredApiKeyConfigId,
  readApiKeyReferenceType,
} from "./api-key-config-validation.js"
import { auth } from "./better-auth.js"
import {
  AuthError,
  createApiKeyLimitExceededError,
  createApiKeyOperationFailedError,
  createApiKeyOwnerConflictError,
  createApiKeyOwnerFilterConflictError,
  createApiKeyOwnerRequiredError,
  createApiKeyPaginationInvalidError,
  createApiKeyRawKeyMissingError,
} from "./errors.js"
import { normalizeApiPermissionSet } from "./permission-set.js"
import type { ApiKeyConfigId, ApiKeyReferenceType, ApiPermissionSet } from "./policy.js"

const defaultManagedApiKeyListLimit = 50
const maximumManagedApiKeyListLimit = 100

export type ManagedApiKey = {
  configId: string
  createdAt: string
  enabled: boolean
  expiresAt: string | null
  id: string
  lastRequest: string | null
  metadata: unknown | null
  name: string | null
  permissions: ApiPermissionSet | null
  prefix: string | null
  rateLimitMax: number | null
  rateLimitTimeWindow: number | null
  referenceId: string
  referenceType: ApiKeyReferenceType
  remaining: number | null
  requestCount: number | null
  start: string | null
  updatedAt: string
}

export type CreatedManagedApiKey = ManagedApiKey & {
  key: string
}

export type CreateManagedApiKeyInput = {
  configId: string
  expiresIn?: number
  metadata?: unknown
  name: string
  organizationId?: string
  permissions?: ApiPermissionSet
  userId: string
}

export type ListManagedApiKeysInput = {
  configId?: string
  limit?: number
  offset?: number
  organizationId?: string
  userId?: string
}

export type ManagedApiKeyList = {
  apiKeys: ManagedApiKey[]
  limit: number
  offset: number
  total: number
}

export type RevokeManagedApiKeyInput = {
  configId?: string
  keyId: string
  userId: string
}

type BetterAuthApiKey = {
  configId: string
  createdAt: Date | string
  enabled: boolean | null
  expiresAt: Date | string | null
  id: string
  key?: string
  lastRequest: Date | string | null
  metadata: unknown
  name: string | null
  permissions: ApiPermissionSet | string | null
  prefix: string | null
  rateLimitMax: number | null
  rateLimitTimeWindow: number | null
  referenceId: string
  remaining: number | null
  requestCount: number | null
  start: string | null
  updatedAt: Date | string
}

export async function createManagedApiKey(
  input: CreateManagedApiKeyInput
): Promise<CreatedManagedApiKey> {
  return Effect.runPromise(createManagedApiKeyEffect(input))
}

export const createManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.create")(function* (
  input: CreateManagedApiKeyInput
) {
  const configId = yield* Effect.try({
    try: () => parseRequiredApiKeyConfigId(input.configId),
    catch: (cause) => toAuthOperationError(cause, "parseApiKeyConfig"),
  })

  yield* assertApiKeyOwnerEffect(input, configId)

  const created = yield* Effect.tryPromise({
    try: () =>
      auth.api.createApiKey({
        body: {
          configId,
          expiresIn: input.expiresIn,
          metadata: input.metadata,
          name: input.name,
          organizationId: input.organizationId,
          permissions: input.permissions,
          userId: input.userId,
        },
      }),
    catch: (cause) => createApiKeyOperationFailedError("createApiKey", cause),
  })

  return yield* serializeCreatedApiKeyEffect(created)
})

export async function listManagedApiKeys(
  input: ListManagedApiKeysInput
): Promise<ManagedApiKeyList> {
  return Effect.runPromise(listManagedApiKeysEffect(input))
}

export const listManagedApiKeysEffect = Effect.fn("auth.managedApiKeys.list")(function* (
  input: ListManagedApiKeysInput
) {
  const limit = yield* normalizeListLimitEffect(input.limit)
  const offset = yield* normalizeListOffsetEffect(input.offset)
  const filters = yield* createApiKeyFiltersEffect({
    ...input,
    configId: yield* parseOptionalApiKeyConfigIdEffect(input.configId),
  })
  const where = filters.length > 0 ? and(...filters) : undefined
  const [rows, totalRows] = yield* Effect.tryPromise({
    try: () =>
      Promise.all([
        db
          .select()
          .from(schema.apikey)
          .where(where)
          .orderBy(desc(schema.apikey.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({
            value: count(),
          })
          .from(schema.apikey)
          .where(where),
      ]),
    catch: (cause) => createApiKeyOperationFailedError("listApiKeys", cause),
  })
  const apiKeys = yield* serializeApiKeysEffect(rows)

  return {
    apiKeys,
    limit,
    offset,
    total: totalRows[0]?.value ?? 0,
  }
})

export async function revokeManagedApiKey(input: RevokeManagedApiKeyInput): Promise<ManagedApiKey> {
  return Effect.runPromise(revokeManagedApiKeyEffect(input))
}

export const revokeManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.revoke")(function* (
  input: RevokeManagedApiKeyInput
) {
  const configId = yield* parseOptionalApiKeyConfigIdEffect(input.configId)
  const updated = yield* Effect.tryPromise({
    try: () =>
      auth.api.updateApiKey({
        body: {
          configId,
          enabled: false,
          keyId: input.keyId,
          userId: input.userId,
        },
      }),
    catch: (cause) => createApiKeyOperationFailedError("revokeApiKey", cause),
  })

  return yield* serializeManagedApiKeyEffect(updated)
})

const parseOptionalApiKeyConfigIdEffect = Effect.fn("auth.managedApiKeys.parseOptionalConfigId")(
  function* (configId: string | undefined) {
    return yield* Effect.try({
      try: () => parseOptionalApiKeyConfigId(configId),
      catch: (cause) => toAuthOperationError(cause, "parseApiKeyConfig"),
    })
  }
)

const assertApiKeyOwnerEffect = Effect.fn("auth.managedApiKeys.assertOwner")(function* (
  input: CreateManagedApiKeyInput,
  configId: ApiKeyConfigId
) {
  yield* Effect.try({
    try: () => assertApiKeyOwner(input, configId),
    catch: (cause) => toAuthOperationError(cause, "assertApiKeyOwner"),
  })
})

const createApiKeyFiltersEffect = Effect.fn("auth.managedApiKeys.createFilters")(function* (
  input: ListManagedApiKeysInput & { configId?: ApiKeyConfigId }
) {
  return yield* Effect.try({
    try: () => createApiKeyFilters(input),
    catch: (cause) => toAuthOperationError(cause, "createApiKeyFilters"),
  })
})

const serializeCreatedApiKeyEffect = Effect.fn("auth.managedApiKeys.serializeCreated")(function* (
  apiKey: BetterAuthApiKey
) {
  return yield* Effect.try({
    try: () =>
      serializeApiKey(apiKey, {
        includeKey: true,
      }),
    catch: (cause) => toAuthOperationError(cause, "serializeCreatedApiKey"),
  })
})

const serializeManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.serialize")(function* (
  apiKey: BetterAuthApiKey
) {
  return yield* Effect.try({
    try: () => serializeApiKey(apiKey),
    catch: (cause) => toAuthOperationError(cause, "serializeApiKey"),
  })
})

const serializeApiKeysEffect = Effect.fn("auth.managedApiKeys.serializeList")(function* (
  apiKeys: BetterAuthApiKey[]
) {
  return yield* Effect.try({
    try: () => apiKeys.map((apiKey) => serializeApiKey(apiKey)),
    catch: (cause) => toAuthOperationError(cause, "serializeApiKeys"),
  })
})

const normalizeListLimitEffect = Effect.fn("auth.managedApiKeys.normalizeLimit")(function* (
  limit?: number
) {
  return yield* Effect.try({
    try: () => normalizeListLimit(limit),
    catch: (cause) => toAuthOperationError(cause, "normalizeListLimit"),
  })
})

const normalizeListOffsetEffect = Effect.fn("auth.managedApiKeys.normalizeOffset")(function* (
  offset?: number
) {
  return yield* Effect.try({
    try: () => normalizeListOffset(offset),
    catch: (cause) => toAuthOperationError(cause, "normalizeListOffset"),
  })
})

function toAuthOperationError(cause: unknown, operation: string): AuthError {
  if (cause instanceof AuthError) {
    return cause
  }

  return createApiKeyOperationFailedError(operation, cause)
}

function assertApiKeyOwner(input: CreateManagedApiKeyInput, configId: ApiKeyConfigId): void {
  const referenceType = readApiKeyReferenceType(configId)

  if (referenceType === "organization" && !input.organizationId) {
    throw createApiKeyOwnerRequiredError(configId)
  }

  if (referenceType === "user" && input.organizationId) {
    throw createApiKeyOwnerConflictError(configId)
  }
}

function createApiKeyFilters(
  input: ListManagedApiKeysInput & { configId?: ApiKeyConfigId }
): SQL[] {
  const filters: SQL[] = []

  if (input.configId) {
    filters.push(eq(schema.apikey.configId, input.configId))
  }

  if (input.organizationId && input.userId) {
    throw createApiKeyOwnerFilterConflictError()
  }

  if (input.organizationId) {
    filters.push(eq(schema.apikey.referenceId, input.organizationId))
  }

  if (input.userId) {
    filters.push(eq(schema.apikey.referenceId, input.userId))
  }

  return filters
}

function serializeApiKey(
  apiKey: BetterAuthApiKey,
  options: {
    includeKey: true
  }
): CreatedManagedApiKey
function serializeApiKey(apiKey: BetterAuthApiKey): ManagedApiKey
function serializeApiKey(
  apiKey: BetterAuthApiKey,
  options: {
    includeKey?: boolean
  } = {}
): CreatedManagedApiKey | ManagedApiKey {
  const serialized = {
    configId: apiKey.configId,
    createdAt: serializeDate(apiKey.createdAt),
    enabled: apiKey.enabled ?? false,
    expiresAt: serializeNullableDate(apiKey.expiresAt),
    id: apiKey.id,
    lastRequest: serializeNullableDate(apiKey.lastRequest),
    metadata: normalizeJson(apiKey.metadata),
    name: apiKey.name,
    permissions: normalizeApiPermissionSet(apiKey.permissions),
    prefix: apiKey.prefix,
    rateLimitMax: apiKey.rateLimitMax,
    rateLimitTimeWindow: apiKey.rateLimitTimeWindow,
    referenceId: apiKey.referenceId,
    referenceType: readApiKeyReferenceType(apiKey.configId),
    remaining: apiKey.remaining,
    requestCount: apiKey.requestCount,
    start: apiKey.start,
    updatedAt: serializeDate(apiKey.updatedAt),
  } satisfies ManagedApiKey

  if (!options.includeKey) {
    return serialized
  }

  if (!apiKey.key) {
    throw createApiKeyRawKeyMissingError()
  }

  return {
    ...serialized,
    key: apiKey.key,
  }
}

function normalizeListLimit(limit = defaultManagedApiKeyListLimit): number {
  assertNonNegativeInteger("limit", limit)

  if (limit > maximumManagedApiKeyListLimit) {
    throw createApiKeyLimitExceededError(limit, maximumManagedApiKeyListLimit)
  }

  return limit
}

function normalizeListOffset(offset = 0): number {
  assertNonNegativeInteger("offset", offset)

  return offset
}

function assertNonNegativeInteger(field: string, value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw createApiKeyPaginationInvalidError(field, value)
  }
}

function serializeDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value
}

function serializeNullableDate(value: Date | string | null): string | null {
  return value ? serializeDate(value) : null
}

function normalizeJson(value: unknown): unknown | null {
  if (value === null || value === undefined) {
    return null
  }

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
