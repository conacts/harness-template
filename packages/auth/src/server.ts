import { apiKey } from "@better-auth/api-key"
import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { db } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { betterAuth } from "better-auth"
import { admin } from "better-auth/plugins/admin"
import { organization } from "better-auth/plugins/organization"
import { and, count, desc, eq, type SQL } from "drizzle-orm"

import { createApiActorContext } from "./context.js"
import { env } from "./env.js"
import {
  createApiKeyLimitExceededError,
  createApiKeyOwnerConflictError,
  createApiKeyOwnerFilterConflictError,
  createApiKeyOwnerRequiredError,
  createApiKeyPaginationInvalidError,
  createApiKeyRawKeyMissingError,
  createUnknownApiKeyConfigError,
} from "./errors.js"
import { organizationAccessControl, organizationRoles } from "./permissions.js"
import {
  apiKeyConfigs,
  isApiKeyConfigId,
  resolveApiKeyConfigIdFromKey,
  resolveApiKeyReferenceType,
  type ApiActorContext,
  type ApiKeyConfigId,
  type ApiKeyReferenceType,
  type ApiPermissionSet,
} from "./policy.js"

const defaultManagedApiKeyListLimit = 50
const maximumManagedApiKeyListLimit = 100

export const auth = betterAuth({
  appName: "Harness Template",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  experimental: {
    joins: true,
  },
  plugins: [
    organization({
      ac: organizationAccessControl,
      roles: organizationRoles,
      async sendInvitationEmail() {
        // Email transport is intentionally app-specific and not part of the template yet.
      },
    }),
    admin(),
    apiKey(apiKeyConfigs.map(createBetterAuthApiKeyConfig)),
  ],
})

export type Auth = typeof auth
export type AuthSession = typeof auth.$Infer.Session

export async function verifyApiKey(options: {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
}): Promise<ApiActorContext | null> {
  const configId = options.configId
    ? parseOptionalApiKeyConfigId(options.configId)
    : resolveApiKeyConfigIdFromKey(options.key)

  if (!configId) {
    return null
  }

  const result = await auth.api.verifyApiKey({
    body: {
      configId,
      key: options.key,
      permissions: options.permissions,
    },
  })

  if (!result.valid || !result.key) {
    return null
  }

  return createApiActorContext(result.key)
}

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

function createBetterAuthApiKeyConfig(config: (typeof apiKeyConfigs)[number]) {
  const baseConfig = {
    configId: config.configId,
    defaultPrefix: config.prefix,
    enableMetadata: true,
    permissions: {
      defaultPermissions: config.defaultPermissions,
    },
    rateLimit: config.rateLimit,
    references: config.referenceType,
    requireName: true,
  }

  if (!("keyExpirationSeconds" in config)) {
    return baseConfig
  }

  return {
    ...baseConfig,
    keyExpiration: {
      defaultExpiresIn: config.keyExpirationSeconds,
    },
  }
}

export async function createManagedApiKey(
  input: CreateManagedApiKeyInput
): Promise<CreatedManagedApiKey> {
  const configId = parseRequiredApiKeyConfigId(input.configId)

  assertApiKeyOwner(input, configId)

  const created = await auth.api.createApiKey({
    body: {
      configId,
      expiresIn: input.expiresIn,
      metadata: input.metadata,
      name: input.name,
      organizationId: input.organizationId,
      permissions: input.permissions,
      userId: input.userId,
    },
  })

  return serializeApiKey(created, {
    includeKey: true,
  })
}

export async function listManagedApiKeys(
  input: ListManagedApiKeysInput
): Promise<ManagedApiKeyList> {
  const limit = normalizeListLimit(input.limit)
  const offset = normalizeListOffset(input.offset)
  const filters = createApiKeyFilters({
    ...input,
    configId: parseOptionalApiKeyConfigId(input.configId),
  })
  const where = filters.length > 0 ? and(...filters) : undefined
  const [rows, totalRows] = await Promise.all([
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
  ])

  return {
    apiKeys: rows.map((row) => serializeApiKey(row)),
    limit,
    offset,
    total: totalRows[0]?.value ?? 0,
  }
}

export async function revokeManagedApiKey(input: RevokeManagedApiKeyInput): Promise<ManagedApiKey> {
  const configId = parseOptionalApiKeyConfigId(input.configId)
  const updated = await auth.api.updateApiKey({
    body: {
      configId,
      enabled: false,
      keyId: input.keyId,
      userId: input.userId,
    },
  })

  return serializeApiKey(updated)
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
    permissions: normalizePermissions(apiKey.permissions),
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

function parseRequiredApiKeyConfigId(configId: string): ApiKeyConfigId {
  if (isApiKeyConfigId(configId)) {
    return configId
  }

  throw createUnknownApiKeyConfigError(configId)
}

function parseOptionalApiKeyConfigId(configId: string | undefined): ApiKeyConfigId | undefined {
  if (!configId) {
    return undefined
  }

  return parseRequiredApiKeyConfigId(configId)
}

function readApiKeyReferenceType(configId: string): ApiKeyReferenceType {
  const referenceType = resolveApiKeyReferenceType(configId)

  if (!referenceType) {
    throw createUnknownApiKeyConfigError(configId)
  }

  return referenceType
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

function normalizePermissions(value: ApiPermissionSet | string | null): ApiPermissionSet | null {
  const normalized = normalizeJson(value)

  if (!normalized || typeof normalized !== "object" || Array.isArray(normalized)) {
    return null
  }

  if (
    !Object.values(normalized).every(
      (actions) => Array.isArray(actions) && actions.every((action) => typeof action === "string")
    )
  ) {
    return null
  }

  return normalized as ApiPermissionSet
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
