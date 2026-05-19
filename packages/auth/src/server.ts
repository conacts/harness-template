import { apiKey } from "@better-auth/api-key"
import { drizzleAdapter } from "@better-auth/drizzle-adapter"
import { db } from "@repo/db/client"
import * as schema from "@repo/db/schema"
import { betterAuth } from "better-auth"
import { admin, organization } from "better-auth/plugins"
import { and, count, desc, eq, type SQL } from "drizzle-orm"

import { createApiActorContext } from "./context.js"
import { env } from "./env.js"
import { organizationAccessControl, organizationRoles } from "./permissions.js"
import {
  apiKeyConfigIds,
  apiKeyPrefixes,
  defaultApiKeyPermissions,
  resolveApiKeyConfigIdFromKey,
  resolveApiKeyReferenceType,
  type ApiActorContext,
  type ApiPermissionSet,
} from "./policy.js"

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
    apiKey([
      {
        configId: apiKeyConfigIds.orgLive,
        defaultPrefix: apiKeyPrefixes[apiKeyConfigIds.orgLive],
        enableMetadata: true,
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 600,
          timeWindow: 60_000,
        },
        references: "organization",
        requireName: true,
      },
      {
        configId: apiKeyConfigIds.orgTest,
        defaultPrefix: apiKeyPrefixes[apiKeyConfigIds.orgTest],
        enableMetadata: true,
        keyExpiration: {
          defaultExpiresIn: 60 * 60 * 24 * 30,
        },
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 300,
          timeWindow: 60_000,
        },
        references: "organization",
        requireName: true,
      },
      {
        configId: apiKeyConfigIds.userDev,
        defaultPrefix: apiKeyPrefixes[apiKeyConfigIds.userDev],
        enableMetadata: true,
        keyExpiration: {
          defaultExpiresIn: 60 * 60 * 24 * 14,
        },
        permissions: {
          defaultPermissions: defaultApiKeyPermissions,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 120,
          timeWindow: 60_000,
        },
        references: "user",
        requireName: true,
      },
    ]),
  ],
})

export type Auth = typeof auth
export type AuthSession = typeof auth.$Infer.Session

export async function verifyApiKey(options: {
  configId?: string
  key: string
  permissions?: ApiPermissionSet
}): Promise<ApiActorContext | null> {
  const configId = options.configId ?? resolveApiKeyConfigIdFromKey(options.key)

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
  referenceType: "organization" | "user"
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
  assertApiKeyOwner(input)

  const created = await auth.api.createApiKey({
    body: {
      configId: input.configId,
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
  const limit = input.limit ?? 50
  const offset = input.offset ?? 0
  const filters = createApiKeyFilters(input)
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

export async function revokeManagedApiKey(
  input: RevokeManagedApiKeyInput
): Promise<ManagedApiKey> {
  const updated = await auth.api.updateApiKey({
    body: {
      configId: input.configId,
      enabled: false,
      keyId: input.keyId,
      userId: input.userId,
    },
  })

  return serializeApiKey(updated)
}

function assertApiKeyOwner(input: CreateManagedApiKeyInput): void {
  const referenceType = resolveApiKeyReferenceType(input.configId)

  if (referenceType === "organization" && !input.organizationId) {
    throw new Error(
      `organizationId is required when creating ${input.configId} API keys.`
    )
  }
}

function createApiKeyFilters(input: ListManagedApiKeysInput): SQL[] {
  const filters: SQL[] = []

  if (input.configId) {
    filters.push(eq(schema.apikey.configId, input.configId))
  }

  if (input.organizationId && input.userId) {
    throw new Error("List by organizationId or userId, not both.")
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
    referenceType: resolveApiKeyReferenceType(apiKey.configId),
    remaining: apiKey.remaining,
    requestCount: apiKey.requestCount,
    start: apiKey.start,
    updatedAt: serializeDate(apiKey.updatedAt),
  } satisfies ManagedApiKey

  if (!options.includeKey) {
    return serialized
  }

  if (!apiKey.key) {
    throw new Error("Created API key response did not include the raw key.")
  }

  return {
    ...serialized,
    key: apiKey.key,
  }
}

function serializeDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value
}

function serializeNullableDate(value: Date | string | null): string | null {
  return value ? serializeDate(value) : null
}

function normalizePermissions(
  value: ApiPermissionSet | string | null
): ApiPermissionSet | null {
  const normalized = normalizeJson(value)

  if (
    !normalized ||
    typeof normalized !== "object" ||
    Array.isArray(normalized)
  ) {
    return null
  }

  if (
    !Object.values(normalized).every(
      (actions) =>
        Array.isArray(actions) &&
        actions.every((action) => typeof action === "string")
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
