import type { db as databaseClient } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { and, count, desc, eq, type SQL } from "drizzle-orm"
import { Effect } from "effect"

import {
  createApiKeyLimitExceededError,
  createApiKeyNotFoundError,
  createApiKeyOperationFailedError,
  createApiKeyOwnerConflictError,
  createApiKeyOwnerFilterConflictError,
  createApiKeyOwnerRequiredError,
  createApiKeyPaginationInvalidError,
  createApiKeyRawKeyMissingError,
  createUnknownApiKeyConfigError,
} from "./errors.js"
import { normalizeApiPermissionSet } from "./permissions.js"
import {
  isApiKeyConfigId,
  resolveApiKeyReferenceType,
  type ApiKeyConfigId,
  type ApiKeyReferenceType,
  type ApiPermissionSet,
} from "./policy.js"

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

export type GetManagedApiKeyInput = {
  keyId: string
  organizationId: string
}

export type ManagedApiKeyList = {
  apiKeys: ManagedApiKey[]
  limit: number
  offset: number
  total: number
}

export type RevokeManagedApiKeyInput = {
  configId: string
  keyId: string
  userId: string
}

export type BetterAuthApiKey = {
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

export type ManagedApiKeyDatabase = typeof databaseClient

export type ManagedApiKeyAuthApi = {
  readonly createApiKey: (input: {
    readonly body: {
      readonly configId: ApiKeyConfigId
      readonly expiresIn?: number
      readonly metadata?: unknown
      readonly name: string
      readonly organizationId?: string
      readonly permissions?: ApiPermissionSet
      readonly userId: string
    }
  }) => Promise<BetterAuthApiKey>
  readonly updateApiKey: (input: {
    readonly body: {
      readonly configId: ApiKeyConfigId
      readonly enabled: boolean
      readonly keyId: string
      readonly userId: string
    }
  }) => Promise<BetterAuthApiKey>
}

export type ManagedApiKeyEffectOptions = {
  readonly authApi?: ManagedApiKeyAuthApi
  readonly database?: ManagedApiKeyDatabase
}

export const createManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.create")(function* (
  input: CreateManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const configId = yield* parseRequiredApiKeyConfigIdEffect(input.configId)

  yield* assertApiKeyOwnerEffect(input, configId)

  const authApi = yield* resolveManagedApiKeyAuthApiEffect(options.authApi)
  const created = yield* Effect.tryPromise({
    try: () =>
      authApi.createApiKey({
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

export const listManagedApiKeysEffect = Effect.fn("auth.managedApiKeys.list")(function* (
  input: ListManagedApiKeysInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const limit = yield* normalizeListLimitEffect(input.limit)
  const offset = yield* normalizeListOffsetEffect(input.offset)
  const filters = yield* createApiKeyFiltersEffect({
    ...input,
    configId: yield* parseOptionalApiKeyConfigIdEffect(input.configId),
  })
  const where = filters.length > 0 ? and(...filters) : undefined
  const database = yield* resolveManagedApiKeyDatabaseEffect(options.database)
  const [rows, totalRows] = yield* Effect.tryPromise({
    try: () =>
      Promise.all([
        database
          .select()
          .from(schema.apikey)
          .where(where)
          .orderBy(desc(schema.apikey.createdAt))
          .limit(limit)
          .offset(offset),
        database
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

export const getManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.get")(function* (
  input: GetManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const database = yield* resolveManagedApiKeyDatabaseEffect(options.database)
  const rows = yield* Effect.tryPromise({
    try: () =>
      database
        .select()
        .from(schema.apikey)
        .where(
          and(
            eq(schema.apikey.id, input.keyId),
            eq(schema.apikey.referenceId, input.organizationId)
          )
        )
        .limit(1),
    catch: (cause) => createApiKeyOperationFailedError("getApiKey", cause),
  })
  const apiKey = rows[0]

  if (!apiKey) {
    return yield* Effect.fail(createApiKeyNotFoundError(input.keyId))
  }

  const serialized = yield* serializeManagedApiKeyEffect(apiKey)

  if (serialized.referenceType !== "organization") {
    return yield* Effect.fail(createApiKeyNotFoundError(input.keyId))
  }

  return serialized
})

export const revokeManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.revoke")(function* (
  input: RevokeManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const configId = yield* parseRequiredApiKeyConfigIdEffect(input.configId)
  const authApi = yield* resolveManagedApiKeyAuthApiEffect(options.authApi)
  const updated = yield* Effect.tryPromise({
    try: () =>
      authApi.updateApiKey({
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

const resolveManagedApiKeyAuthApiEffect = Effect.fn("auth.managedApiKeys.resolveAuthApi")(
  function* (authApi: ManagedApiKeyAuthApi | undefined) {
    if (authApi) {
      return authApi
    }

    return yield* Effect.fail(
      createApiKeyOperationFailedError(
        "resolveAuthApi",
        new Error("Missing Better Auth API dependency. Use @repo/auth/server or pass authApi.")
      )
    )
  }
)

const resolveManagedApiKeyDatabaseEffect = Effect.fn("auth.managedApiKeys.resolveDatabase")(
  function* (database: ManagedApiKeyDatabase | undefined) {
    if (database) {
      return database
    }

    const dbClientModule = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) => createApiKeyOperationFailedError("resolveDatabase", cause),
    })

    return dbClientModule.db
  }
)

const parseRequiredApiKeyConfigIdEffect = Effect.fn("auth.managedApiKeys.parseRequiredConfigId")(
  function* (configId: string | undefined) {
    if (configId && isApiKeyConfigId(configId)) {
      return configId
    }

    return yield* Effect.fail(createUnknownApiKeyConfigError(configId ?? "<missing>"))
  }
)

const parseOptionalApiKeyConfigIdEffect = Effect.fn("auth.managedApiKeys.parseOptionalConfigId")(
  function* (configId: string | undefined) {
    if (!configId) {
      return undefined
    }

    return yield* parseRequiredApiKeyConfigIdEffect(configId)
  }
)

const readApiKeyReferenceTypeEffect = Effect.fn("auth.managedApiKeys.readReferenceType")(function* (
  configId: string
) {
  const referenceType = resolveApiKeyReferenceType(configId)

  if (!referenceType) {
    return yield* Effect.fail(createUnknownApiKeyConfigError(configId))
  }

  return referenceType
})

const assertApiKeyOwnerEffect = Effect.fn("auth.managedApiKeys.assertOwner")(function* (
  input: CreateManagedApiKeyInput,
  configId: ApiKeyConfigId
) {
  const referenceType = yield* readApiKeyReferenceTypeEffect(configId)

  if (referenceType === "organization" && !input.organizationId) {
    return yield* Effect.fail(createApiKeyOwnerRequiredError(configId))
  }

  if (referenceType === "user" && input.organizationId) {
    return yield* Effect.fail(createApiKeyOwnerConflictError(configId))
  }
})

const createApiKeyFiltersEffect = Effect.fn("auth.managedApiKeys.createFilters")(function* (
  input: ListManagedApiKeysInput & { configId?: ApiKeyConfigId }
) {
  const filters: SQL[] = []

  if (input.configId) {
    filters.push(eq(schema.apikey.configId, input.configId))
  }

  if (input.organizationId && input.userId) {
    return yield* Effect.fail(createApiKeyOwnerFilterConflictError())
  }

  if (input.organizationId) {
    filters.push(eq(schema.apikey.referenceId, input.organizationId))
  }

  if (input.userId) {
    filters.push(eq(schema.apikey.referenceId, input.userId))
  }

  return filters
})

const serializeCreatedApiKeyEffect = Effect.fn("auth.managedApiKeys.serializeCreated")(function* (
  apiKey: BetterAuthApiKey
) {
  const serialized = yield* serializeManagedApiKeyEffect(apiKey)

  if (!apiKey.key) {
    return yield* Effect.fail(createApiKeyRawKeyMissingError())
  }

  return {
    ...serialized,
    key: apiKey.key,
  } satisfies CreatedManagedApiKey
})

const serializeManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.serialize")(function* (
  apiKey: BetterAuthApiKey
) {
  const referenceType = yield* readApiKeyReferenceTypeEffect(apiKey.configId)

  return {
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
    referenceType,
    remaining: apiKey.remaining,
    requestCount: apiKey.requestCount,
    start: apiKey.start,
    updatedAt: serializeDate(apiKey.updatedAt),
  } satisfies ManagedApiKey
})

const serializeApiKeysEffect = Effect.fn("auth.managedApiKeys.serializeList")(function* (
  apiKeys: BetterAuthApiKey[]
) {
  return yield* Effect.all(apiKeys.map((apiKey) => serializeManagedApiKeyEffect(apiKey)))
})

const normalizeListLimitEffect = Effect.fn("auth.managedApiKeys.normalizeLimit")(function* (
  limit = defaultManagedApiKeyListLimit
) {
  yield* assertNonNegativeIntegerEffect("limit", limit)

  if (limit > maximumManagedApiKeyListLimit) {
    return yield* Effect.fail(createApiKeyLimitExceededError(limit, maximumManagedApiKeyListLimit))
  }

  return limit
})

const normalizeListOffsetEffect = Effect.fn("auth.managedApiKeys.normalizeOffset")(function* (
  offset = 0
) {
  yield* assertNonNegativeIntegerEffect("offset", offset)

  return offset
})

const assertNonNegativeIntegerEffect = Effect.fn("auth.managedApiKeys.assertNonNegativeInteger")(
  function* (field: string, value: number) {
    if (!Number.isInteger(value) || value < 0) {
      return yield* Effect.fail(createApiKeyPaginationInvalidError(field, value))
    }
  }
)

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
