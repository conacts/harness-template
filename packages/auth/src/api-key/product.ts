import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import { hasProductPermission, type UserActorContext } from "../actor.js"
import type { CreatedManagedApiKey, ManagedApiKey, ManagedApiKeyList } from "./managed.js"
import {
  OrganizationApiKeyAuditError,
  OrganizationApiKeyConfigUnsupportedError,
  type OrganizationApiKeyError,
  OrganizationApiKeyInputError,
  OrganizationApiKeyPermissionDeniedError,
} from "./product-errors.js"
import { apiKeyConfigIds, apiKeyConstraints, type ApiPermissionSet } from "./policy.js"
import type { AuthServerService } from "./service.js"

export const organizationApiKeyAuditActions = {
  created: "api_key.created",
  revoked: "api_key.revoked",
} as const

export const organizationApiKeyConfigIds = [
  apiKeyConfigIds.orgLive,
  apiKeyConfigIds.orgTest,
] as const

export type OrganizationApiKeyConfigId = (typeof organizationApiKeyConfigIds)[number]

export type CreateOrganizationApiKeyInput = {
  readonly configId: string
  readonly expiresIn: number
  readonly name: string
  readonly permissions: ApiPermissionSet
}

export type RevokeOrganizationApiKeyInput = {
  readonly keyId: string
}

export type OrganizationApiKeyRequestContext = {
  readonly headers: Headers
}

export type OrganizationApiKeyService = {
  readonly createEffect: (
    actor: UserActorContext,
    input: CreateOrganizationApiKeyInput
  ) => Effect.Effect<CreatedManagedApiKey, OrganizationApiKeyError>
  readonly listEffect: (
    actor: UserActorContext,
    context: OrganizationApiKeyRequestContext
  ) => Effect.Effect<ManagedApiKeyList, OrganizationApiKeyError>
  readonly revokeEffect: (
    actor: UserActorContext,
    input: RevokeOrganizationApiKeyInput,
    context: OrganizationApiKeyRequestContext
  ) => Effect.Effect<ManagedApiKey, OrganizationApiKeyError>
}

export type CreateOrganizationApiKeyServiceOptions = {
  readonly audit?: AuditService
  readonly managedApiKeys: Pick<
    AuthServerService,
    | "createManagedApiKeyEffect"
    | "getManagedApiKeyEffect"
    | "listManagedApiKeysEffect"
    | "revokeManagedApiKeyEffect"
  >
}

export function createOrganizationApiKeyService(
  options: CreateOrganizationApiKeyServiceOptions
): OrganizationApiKeyService {
  const audit = options.audit ?? createAuditService()

  const listEffect = Effect.fn("auth.organizationApiKeys.list")(function* (
    actor: UserActorContext,
    context: OrganizationApiKeyRequestContext
  ) {
    yield* requireApiKeyPermissionEffect(actor, "read")
    const lists = yield* Effect.all(
      organizationApiKeyConfigIds.map((configId) =>
        options.managedApiKeys.listManagedApiKeysEffect(
          {
            configId,
            organizationId: actor.organizationId,
          },
          { headers: context.headers }
        )
      )
    )
    const apiKeys = lists
      .flatMap((list) => list.apiKeys)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))

    return {
      apiKeys,
      limit: apiKeys.length,
      offset: 0,
      total: lists.reduce((total, list) => total + list.total, 0),
    }
  })

  const createEffect = Effect.fn("auth.organizationApiKeys.create")(function* (
    actor: UserActorContext,
    input: CreateOrganizationApiKeyInput
  ) {
    yield* requireApiKeyPermissionEffect(actor, "create")
    const configId = yield* normalizeOrganizationConfigIdEffect(input.configId)
    const name = yield* normalizeNameEffect(input.name)
    const expiresIn = yield* normalizeExpiryEffect(input.expiresIn)
    const permissions = yield* normalizePermissionGrantEffect(input.permissions)
    const created = yield* options.managedApiKeys.createManagedApiKeyEffect({
      configId,
      expiresIn,
      name,
      organizationId: actor.organizationId,
      permissions,
      userId: actor.userId,
    })

    yield* recordAuditEffect(audit, {
      action: organizationApiKeyAuditActions.created,
      actor,
      apiKey: created,
    })

    return created
  })

  const revokeEffect = Effect.fn("auth.organizationApiKeys.revoke")(function* (
    actor: UserActorContext,
    input: RevokeOrganizationApiKeyInput,
    context: OrganizationApiKeyRequestContext
  ) {
    yield* requireApiKeyPermissionEffect(actor, "delete")
    const keyId = yield* normalizeKeyIdEffect(input.keyId)
    const existing = yield* options.managedApiKeys.getManagedApiKeyEffect(
      {
        keyId,
        organizationId: actor.organizationId,
      },
      { headers: context.headers }
    )
    const revoked = yield* options.managedApiKeys.revokeManagedApiKeyEffect({
      configId: existing.configId,
      keyId,
      userId: actor.userId,
    })

    yield* recordAuditEffect(audit, {
      action: organizationApiKeyAuditActions.revoked,
      actor,
      apiKey: revoked,
    })

    return revoked
  })

  return { createEffect, listEffect, revokeEffect }
}

const requireApiKeyPermissionEffect = Effect.fn("auth.organizationApiKeys.requirePermission")(
  function* (actor: UserActorContext, permission: "create" | "delete" | "read") {
    if (!hasProductPermission(actor, { apiKey: [permission] })) {
      return yield* Effect.fail(new OrganizationApiKeyPermissionDeniedError(permission))
    }
  }
)

const normalizeOrganizationConfigIdEffect = Effect.fn("auth.organizationApiKeys.normalizeConfig")(
  function* (configId: string) {
    if (configId === apiKeyConfigIds.orgLive || configId === apiKeyConfigIds.orgTest) {
      return configId
    }

    return yield* Effect.fail(new OrganizationApiKeyConfigUnsupportedError(configId))
  }
)

const normalizeNameEffect = Effect.fn("auth.organizationApiKeys.normalizeName")(function* (
  value: string
) {
  const name = value.trim()

  if (
    name.length < apiKeyConstraints.name.minimumLength ||
    name.length > apiKeyConstraints.name.maximumLength
  ) {
    return yield* Effect.fail(
      new OrganizationApiKeyInputError("name", "API key name must be 1 through 128 characters.")
    )
  }

  return name
})

const normalizeKeyIdEffect = Effect.fn("auth.organizationApiKeys.normalizeKeyId")(function* (
  value: string
) {
  const keyId = value.trim()

  if (!keyId) {
    return yield* Effect.fail(new OrganizationApiKeyInputError("keyId", "API key id is required."))
  }

  return keyId
})

const normalizeExpiryEffect = Effect.fn("auth.organizationApiKeys.normalizeExpiry")(function* (
  value: number
) {
  if (
    !Number.isSafeInteger(value) ||
    value < apiKeyConstraints.expiration.minimumSeconds ||
    value > apiKeyConstraints.expiration.maximumSeconds
  ) {
    return yield* Effect.fail(
      new OrganizationApiKeyInputError(
        "expiresIn",
        "API key expiry must be from 1 through 365 days."
      )
    )
  }

  return value
})

const normalizePermissionGrantEffect = Effect.fn("auth.organizationApiKeys.normalizePermissions")(
  function* (input: ApiPermissionSet) {
    const entries = Object.entries(input)

    if (entries.length === 0 || entries.length > 32) {
      return yield* Effect.fail(
        new OrganizationApiKeyInputError(
          "permissions",
          "Select between 1 and 32 permission resources."
        )
      )
    }

    const normalized: ApiPermissionSet = {}

    for (const [rawResource, rawActions] of entries) {
      const resource = rawResource.trim()
      const actions = [...new Set(rawActions.map((action) => action.trim()))].filter(Boolean).sort()

      if (!resource || resource.length > 64 || actions.length === 0 || actions.length > 32) {
        return yield* Effect.fail(
          new OrganizationApiKeyInputError(
            "permissions",
            "Permission resources and actions must be non-empty and at most 64 characters."
          )
        )
      }

      if (actions.some((action) => action.length > 64)) {
        return yield* Effect.fail(
          new OrganizationApiKeyInputError(
            "permissions",
            "Permission resources and actions must be non-empty and at most 64 characters."
          )
        )
      }

      normalized[resource] = actions
    }

    return Object.fromEntries(
      Object.entries(normalized).sort(([left], [right]) => left.localeCompare(right))
    )
  }
)

const recordAuditEffect = Effect.fn("auth.organizationApiKeys.recordAudit")(function* (
  audit: AuditService,
  input: {
    readonly action: string
    readonly actor: UserActorContext
    readonly apiKey: ManagedApiKey
  }
) {
  // architecture-allow required-audit-outside-transaction -- Better Auth owns the preceding
  // credential mutation; this boundary fails loudly and tells callers to refresh persisted state.
  yield* audit
    .recordAuditEventEffect({
      action: input.action,
      actor: { id: input.actor.userId, type: "user" },
      metadata: {
        configId: input.apiKey.configId,
        expiresAt: input.apiKey.expiresAt,
        permissionCount: Object.values(input.apiKey.permissions ?? {}).reduce(
          (count, actions) => count + actions.length,
          0
        ),
        prefix: input.apiKey.prefix,
      },
      organizationId: input.actor.organizationId,
      outcome: "success",
      resource: { id: input.apiKey.id, type: "api_key" },
    })
    .pipe(Effect.mapError((cause) => new OrganizationApiKeyAuditError({ cause })))
})

export type OrganizationApiKeyServiceEffect<T> = Effect.Effect<T, OrganizationApiKeyError>
