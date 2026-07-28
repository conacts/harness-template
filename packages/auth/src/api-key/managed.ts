import type { db as databaseClient } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { and, count, desc, eq, inArray, type SQL } from "drizzle-orm"
import { Effect } from "effect"
import { APIError } from "better-auth"

import {
  createApiKeyLimitExceededError,
  createApiKeyNotFoundError,
  createApiKeyOperationFailedError,
  createApiKeyOwnerConflictError,
  createApiKeyOwnerFilterConflictError,
  createApiKeyOwnerRequiredError,
  createApiKeyOwnerTypeMismatchError,
  createApiKeyPaginationInvalidError,
  createApiKeyRawKeyMissingError,
  createUnknownApiKeyConfigError,
} from "./errors.js"
import { normalizeApiPermissionSet } from "./permissions.js"
import {
  apiKeyConfigIds,
  isApiKeyConfigId,
  resolveApiKeyConfigIdFromKey,
  resolveApiKeyReferenceType,
  type ApiKeyConfigId,
  type ApiKeyReferenceType,
  type ApiPermissionSet,
} from "./policy.js"

const defaultManagedApiKeyListLimit = 50
const maximumManagedApiKeyListLimit = 100
const organizationManagedApiKeyConfigIds = [
  apiKeyConfigIds.orgLive,
  apiKeyConfigIds.orgTest,
] as const
const userManagedApiKeyConfigIds = [apiKeyConfigIds.userDev] as const

export type ManagedApiKey = {
  configId: string
  createdAt: string
  enabled: boolean
  expiresAt: string | null
  id: string
  lastRequest: string | null
  metadata: unknown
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
  configId: string | undefined
  keyId: string
  userId: string
}

export type UpdateManagedApiKeyInput = {
  configId: string
  expiresIn?: number
  keyId: string
  name?: string
  permissions?: ApiPermissionSet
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
  readonly getApiKey: (input: {
    readonly headers: Headers
    readonly query: {
      readonly configId: ApiKeyConfigId
      readonly id: string
    }
  }) => Promise<BetterAuthApiKey>
  readonly listApiKeys: (input: {
    readonly headers: Headers
    readonly query: {
      readonly configId?: ApiKeyConfigId
      readonly limit: number
      readonly offset: number
      readonly organizationId?: string
      readonly sortBy: "createdAt"
      readonly sortDirection: "desc"
    }
  }) => Promise<{
    readonly apiKeys: BetterAuthApiKey[]
    readonly limit?: number
    readonly offset?: number
    readonly total: number
  }>
  readonly updateApiKey: (input: {
    readonly body: {
      readonly configId: ApiKeyConfigId
      readonly enabled?: boolean
      readonly expiresIn?: number
      readonly keyId: string
      readonly name?: string
      readonly permissions?: ApiPermissionSet
      readonly userId: string
    }
  }) => Promise<BetterAuthApiKey>
}

export type ManagedApiKeyEffectOptions = {
  readonly authApi?: ManagedApiKeyAuthApi
  readonly database?: ManagedApiKeyDatabase
  readonly headers?: Headers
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

  const serialized = yield* serializeCreatedApiKeyEffect(created)
  const referenceType = yield* readApiKeyReferenceTypeEffect(configId)
  const referenceId = referenceType === "organization" ? input.organizationId : input.userId

  yield* assertManagedApiKeyIdentityEffect(serialized, {
    configId,
    referenceId,
    referenceType,
  })

  if (resolveApiKeyConfigIdFromKey(serialized.key) !== configId) {
    return yield* failProviderInvariantEffect(
      "createApiKey",
      "Created API key prefix did not match its requested configuration."
    )
  }

  return serialized
})

export const listManagedApiKeysEffect = Effect.fn("auth.managedApiKeys.list")(function* (
  input: ListManagedApiKeysInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const limit = yield* normalizeListLimitEffect(input.limit)
  const offset = yield* normalizeListOffsetEffect(input.offset)
  const configId = yield* parseOptionalApiKeyConfigIdEffect(input.configId)
  const headers = options.headers

  yield* assertListOwnerFiltersEffect(input, configId)

  if (headers !== undefined && !hasText(input.userId)) {
    const authApi = yield* resolveManagedApiKeyAuthApiEffect(options.authApi)
    const listed = yield* Effect.tryPromise({
      try: () =>
        authApi.listApiKeys({
          headers,
          query: {
            configId,
            limit,
            offset,
            organizationId: input.organizationId,
            sortBy: "createdAt",
            sortDirection: "desc",
          },
        }),
      catch: (cause) => createApiKeyOperationFailedError("listApiKeys", cause),
    })

    const apiKeys = yield* serializeApiKeysEffect(listed.apiKeys)

    yield* assertListedApiKeysMatchFiltersEffect(apiKeys, { ...input, configId })

    return {
      apiKeys,
      limit: listed.limit ?? limit,
      offset: listed.offset ?? offset,
      total: listed.total,
    }
  }

  const filters = yield* createApiKeyFiltersEffect({
    ...input,
    configId,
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

  yield* assertListedApiKeysMatchFiltersEffect(apiKeys, { ...input, configId })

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
  const authApi = yield* resolveManagedApiKeyAuthApiEffect(options.authApi)
  const headers = yield* resolveManagedApiKeyHeadersEffect(options.headers)

  for (const configId of organizationManagedApiKeyConfigIds) {
    const apiKey = yield* Effect.tryPromise({
      try: async () => {
        try {
          return await authApi.getApiKey({
            headers,
            query: { configId, id: input.keyId },
          })
        } catch (cause) {
          if (cause instanceof APIError && (cause.statusCode === 403 || cause.statusCode === 404)) {
            return null
          }

          throw cause
        }
      },
      catch: (cause) => createApiKeyOperationFailedError("getApiKey", cause),
    })

    if (!apiKey) {
      continue
    }

    const serialized = yield* serializeManagedApiKeyEffect(apiKey)

    if (serialized.configId !== configId) {
      return yield* failProviderInvariantEffect(
        "getApiKey",
        "Better Auth returned an API key from a different configuration."
      )
    }

    if (
      serialized.referenceType !== "organization" ||
      serialized.referenceId !== input.organizationId
    ) {
      continue
    }

    return serialized
  }

  return yield* Effect.fail(createApiKeyNotFoundError(input.keyId))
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

  const serialized = yield* serializeManagedApiKeyEffect(updated)

  yield* assertManagedApiKeyIdentityEffect(serialized, {
    configId,
    keyId: input.keyId,
  })

  return serialized
})

export const updateManagedApiKeyEffect = Effect.fn("auth.managedApiKeys.update")(function* (
  input: UpdateManagedApiKeyInput,
  options: ManagedApiKeyEffectOptions = {}
) {
  const configId = yield* parseRequiredApiKeyConfigIdEffect(input.configId)
  const authApi = yield* resolveManagedApiKeyAuthApiEffect(options.authApi)
  const updated = yield* Effect.tryPromise({
    try: () =>
      authApi.updateApiKey({
        body: {
          configId,
          expiresIn: input.expiresIn,
          keyId: input.keyId,
          name: input.name,
          permissions: input.permissions,
          userId: input.userId,
        },
      }),
    catch: (cause) => createApiKeyOperationFailedError("updateApiKey", cause),
  })

  const serialized = yield* serializeManagedApiKeyEffect(updated)

  yield* assertManagedApiKeyIdentityEffect(serialized, {
    configId,
    keyId: input.keyId,
  })

  return serialized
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

const resolveManagedApiKeyHeadersEffect = Effect.fn("auth.managedApiKeys.resolveHeaders")(
  function* (headers: Headers | undefined) {
    if (headers) {
      return headers
    }

    return yield* Effect.fail(
      createApiKeyOperationFailedError(
        "resolveHeaders",
        new Error("Missing browser session headers for Better Auth API key access.")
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
    if (hasText(configId) && isApiKeyConfigId(configId)) {
      return configId
    }

    return yield* Effect.fail(createUnknownApiKeyConfigError(configId ?? "<missing>"))
  }
)

const parseOptionalApiKeyConfigIdEffect = Effect.fn("auth.managedApiKeys.parseOptionalConfigId")(
  function* (configId: string | undefined) {
    if (!hasText(configId)) {
      return undefined
    }

    return yield* parseRequiredApiKeyConfigIdEffect(configId)
  }
)

const readApiKeyReferenceTypeEffect = Effect.fn("auth.managedApiKeys.readReferenceType")(function* (
  configId: string
) {
  const referenceType = resolveApiKeyReferenceType(configId)

  if (referenceType === null || referenceType.length === 0) {
    return yield* Effect.fail(createUnknownApiKeyConfigError(configId))
  }

  return referenceType
})

const assertApiKeyOwnerEffect = Effect.fn("auth.managedApiKeys.assertOwner")(function* (
  input: CreateManagedApiKeyInput,
  configId: ApiKeyConfigId
) {
  const referenceType = yield* readApiKeyReferenceTypeEffect(configId)

  if (referenceType === "organization" && !hasText(input.organizationId)) {
    return yield* Effect.fail(createApiKeyOwnerRequiredError(configId))
  }

  if (referenceType === "user" && hasText(input.organizationId)) {
    return yield* Effect.fail(createApiKeyOwnerConflictError(configId))
  }
})

const createApiKeyFiltersEffect = Effect.fn("auth.managedApiKeys.createFilters")(function* (
  input: ListManagedApiKeysInput & { configId?: ApiKeyConfigId }
) {
  const filters: SQL[] = []

  if (hasText(input.configId)) {
    filters.push(eq(schema.apikey.configId, input.configId))
  }

  if (hasText(input.organizationId) && hasText(input.userId)) {
    return yield* Effect.fail(createApiKeyOwnerFilterConflictError())
  }

  if (hasText(input.organizationId)) {
    filters.push(eq(schema.apikey.referenceId, input.organizationId))
    if (!hasText(input.configId)) {
      filters.push(inArray(schema.apikey.configId, organizationManagedApiKeyConfigIds))
    }
  }

  if (hasText(input.userId)) {
    filters.push(eq(schema.apikey.referenceId, input.userId))
    if (!hasText(input.configId)) {
      filters.push(inArray(schema.apikey.configId, userManagedApiKeyConfigIds))
    }
  }

  return filters
})

const assertListOwnerFiltersEffect = Effect.fn("auth.managedApiKeys.assertListOwnerFilters")(
  function* (input: ListManagedApiKeysInput, configId: ApiKeyConfigId | undefined) {
    if (hasText(input.organizationId) && hasText(input.userId)) {
      return yield* Effect.fail(createApiKeyOwnerFilterConflictError())
    }

    if (configId === undefined) {
      return
    }

    const referenceType = yield* readApiKeyReferenceTypeEffect(configId)

    if (hasText(input.organizationId) && referenceType !== "organization") {
      return yield* Effect.fail(
        createApiKeyOwnerTypeMismatchError(configId, referenceType, "organization")
      )
    }

    if (hasText(input.userId) && referenceType !== "user") {
      return yield* Effect.fail(createApiKeyOwnerTypeMismatchError(configId, referenceType, "user"))
    }
  }
)

const assertListedApiKeysMatchFiltersEffect = Effect.fn("auth.managedApiKeys.assertListedIdentity")(
  function* (
    apiKeys: readonly ManagedApiKey[],
    input: ListManagedApiKeysInput & { readonly configId?: ApiKeyConfigId }
  ) {
    for (const apiKey of apiKeys) {
      if (hasText(input.configId) && apiKey.configId !== input.configId) {
        return yield* failProviderInvariantEffect(
          "listApiKeys",
          "Better Auth returned an API key from a different configuration."
        )
      }

      if (
        hasText(input.organizationId) &&
        (apiKey.referenceType !== "organization" || apiKey.referenceId !== input.organizationId)
      ) {
        return yield* failProviderInvariantEffect(
          "listApiKeys",
          "Better Auth returned an API key from a different organization."
        )
      }

      if (
        hasText(input.userId) &&
        (apiKey.referenceType !== "user" || apiKey.referenceId !== input.userId)
      ) {
        return yield* failProviderInvariantEffect(
          "listApiKeys",
          "API key storage returned an API key for a different user."
        )
      }
    }
  }
)

const assertManagedApiKeyIdentityEffect = Effect.fn("auth.managedApiKeys.assertIdentity")(
  function* (
    apiKey: ManagedApiKey,
    expected: {
      readonly configId: ApiKeyConfigId
      readonly keyId?: string
      readonly referenceId?: string
      readonly referenceType?: ApiKeyReferenceType
    }
  ) {
    if (
      apiKey.configId !== expected.configId ||
      (expected.keyId !== undefined && apiKey.id !== expected.keyId) ||
      (expected.referenceId !== undefined && apiKey.referenceId !== expected.referenceId) ||
      (expected.referenceType !== undefined && apiKey.referenceType !== expected.referenceType)
    ) {
      return yield* failProviderInvariantEffect(
        "validateApiKeyIdentity",
        "Better Auth returned API key identity outside the requested owner or configuration."
      )
    }
  }
)

const failProviderInvariantEffect = Effect.fn("auth.managedApiKeys.failProviderInvariant")(
  function* (operation: string, message: string) {
    return yield* Effect.fail(createApiKeyOperationFailedError(operation, new Error(message)))
  }
)

const serializeCreatedApiKeyEffect = Effect.fn("auth.managedApiKeys.serializeCreated")(function* (
  apiKey: BetterAuthApiKey
) {
  const serialized = yield* serializeManagedApiKeyEffect(apiKey)

  if (!hasText(apiKey.key)) {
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
  if (!apiKey.id.trim() || !apiKey.referenceId.trim()) {
    return yield* failProviderInvariantEffect(
      "serializeApiKey",
      "Better Auth returned API key identity with a missing stable id."
    )
  }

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
  limit: number = defaultManagedApiKeyListLimit
) {
  yield* assertNonNegativeIntegerEffect("limit", limit)

  if (limit > maximumManagedApiKeyListLimit) {
    return yield* Effect.fail(createApiKeyLimitExceededError(limit, maximumManagedApiKeyListLimit))
  }

  return limit
})

const normalizeListOffsetEffect = Effect.fn("auth.managedApiKeys.normalizeOffset")(function* (
  offset: number = 0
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
  return value === null || (typeof value === "string" && value.length === 0)
    ? null
    : serializeDate(value)
}

function hasText<T extends string>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined && value.length > 0
}

function normalizeJson(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null
  }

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
