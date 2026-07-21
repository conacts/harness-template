import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import { hasProductPermission, type UserActorContext } from "../actor.js"
import { createSessionHeaders } from "../session/resolve.js"
import { createApiKeyOperationFailedError } from "./errors.js"
import type { CreatedManagedApiKey, ManagedApiKey, ManagedApiKeyList } from "./managed.js"
import {
  OrganizationApiKeyAuditError,
  OrganizationApiKeyConfigUnsupportedError,
  type OrganizationApiKeyError,
  OrganizationApiKeyInputError,
  OrganizationApiKeyPermissionDeniedError,
} from "./product-errors.js"
import {
  apiKeyConfigIds,
  apiKeyConstraints,
  normalizeOrganizationApiKeyGrant,
  type ApiPermissionSet,
} from "./policy.js"
import type { AuthServerService } from "./service.js"

export const organizationApiKeyAuditActions = {
  created: "api_key.created",
  revoked: "api_key.revoked",
  updated: "api_key.updated",
} as const

export const organizationApiKeyConfigIds = [
  apiKeyConfigIds.orgLive,
  apiKeyConfigIds.orgTest,
] as const

const organizationApiKeyPageSize = 100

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

export type UpdateOrganizationApiKeyInput = {
  readonly expiresIn?: number
  readonly keyId: string
  readonly name?: string
  readonly permissions?: ApiPermissionSet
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
  readonly updateEffect: (
    actor: UserActorContext,
    input: UpdateOrganizationApiKeyInput,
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
    | "updateManagedApiKeyEffect"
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
    const headers = yield* createManagementSessionHeadersEffect(context.headers)
    const lists = yield* Effect.all(
      organizationApiKeyConfigIds.map((configId) =>
        listAllOrganizationApiKeysForConfigEffect(options.managedApiKeys, actor, configId, headers)
      )
    )
    const apiKeys = lists
      .flatMap((list) => list.apiKeys)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))

    yield* Effect.all(
      apiKeys.map((apiKey) => assertOrganizationManagedApiKeyEffect(actor, apiKey, "listApiKeys"))
    )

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

    yield* assertOrganizationManagedApiKeyEffect(actor, created, "createApiKey")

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
    const headers = yield* createManagementSessionHeadersEffect(context.headers)
    const existing = yield* options.managedApiKeys.getManagedApiKeyEffect(
      {
        keyId,
        organizationId: actor.organizationId,
      },
      { headers }
    )

    yield* assertOrganizationManagedApiKeyEffect(actor, existing, "revokeApiKey")
    const revoked = yield* options.managedApiKeys.revokeManagedApiKeyEffect({
      configId: existing.configId,
      keyId,
      userId: actor.userId,
    })

    yield* assertSameManagedApiKeyIdentityEffect(existing, revoked, "revokeApiKey")

    yield* recordAuditEffect(audit, {
      action: organizationApiKeyAuditActions.revoked,
      actor,
      apiKey: revoked,
    })

    return revoked
  })

  const updateEffect = Effect.fn("auth.organizationApiKeys.update")(function* (
    actor: UserActorContext,
    input: UpdateOrganizationApiKeyInput,
    context: OrganizationApiKeyRequestContext
  ) {
    yield* requireApiKeyPermissionEffect(actor, "update")
    const update = yield* normalizeUpdateInputEffect(input)
    const headers = yield* createManagementSessionHeadersEffect(context.headers)
    const existing = yield* options.managedApiKeys.getManagedApiKeyEffect(
      {
        keyId: update.keyId,
        organizationId: actor.organizationId,
      },
      { headers }
    )

    yield* assertOrganizationManagedApiKeyEffect(actor, existing, "updateApiKey")
    const updated = yield* options.managedApiKeys.updateManagedApiKeyEffect({
      configId: existing.configId,
      expiresIn: update.expiresIn,
      keyId: update.keyId,
      name: update.name,
      permissions: update.permissions,
      userId: actor.userId,
    })

    yield* assertSameManagedApiKeyIdentityEffect(existing, updated, "updateApiKey")

    yield* recordAuditEffect(audit, {
      action: organizationApiKeyAuditActions.updated,
      actor,
      apiKey: updated,
      changedFields: update.changedFields,
    })

    return updated
  })

  return { createEffect, listEffect, revokeEffect, updateEffect }
}

const listAllOrganizationApiKeysForConfigEffect = Effect.fn(
  "auth.organizationApiKeys.listAllForConfig"
)(function* (
  managedApiKeys: CreateOrganizationApiKeyServiceOptions["managedApiKeys"],
  actor: UserActorContext,
  configId: OrganizationApiKeyConfigId,
  headers: Headers
) {
  const apiKeys: ManagedApiKey[] = []
  const seenKeyIds = new Set<string>()
  let offset = 0
  let reportedTotal = 0

  while (true) {
    const page = yield* managedApiKeys.listManagedApiKeysEffect(
      {
        configId,
        limit: organizationApiKeyPageSize,
        offset,
        organizationId: actor.organizationId,
      },
      { headers }
    )
    reportedTotal = page.total

    for (const apiKey of page.apiKeys) {
      if (seenKeyIds.has(apiKey.id)) {
        return yield* Effect.fail(
          createApiKeyOperationFailedError(
            "listApiKeys",
            new Error("Better Auth returned a duplicate API key while paginating.")
          )
        )
      }

      seenKeyIds.add(apiKey.id)
      apiKeys.push(apiKey)
    }

    offset += page.apiKeys.length

    if (offset >= reportedTotal) {
      return {
        apiKeys,
        limit: organizationApiKeyPageSize,
        offset: 0,
        total: apiKeys.length,
      }
    }

    if (page.apiKeys.length === 0) {
      return yield* Effect.fail(
        createApiKeyOperationFailedError(
          "listApiKeys",
          new Error("Better Auth returned an empty API key page before the reported total.")
        )
      )
    }
  }
})

const requireApiKeyPermissionEffect = Effect.fn("auth.organizationApiKeys.requirePermission")(
  function* (actor: UserActorContext, permission: "create" | "delete" | "read" | "update") {
    if (!hasProductPermission(actor, { apiKey: [permission] })) {
      return yield* Effect.fail(new OrganizationApiKeyPermissionDeniedError(permission))
    }
  }
)

const createManagementSessionHeadersEffect = Effect.fn(
  "auth.organizationApiKeys.createSessionHeaders"
)(function* (headers: Headers) {
  return yield* createSessionHeaders(headers.get("cookie")).pipe(
    Effect.mapError((cause) => createApiKeyOperationFailedError("createSessionHeaders", cause))
  )
})

const assertSameManagedApiKeyIdentityEffect = Effect.fn(
  "auth.organizationApiKeys.assertManagedIdentity"
)(function* (existing: ManagedApiKey, mutated: ManagedApiKey, operation: string) {
  if (
    existing.id !== mutated.id ||
    existing.configId !== mutated.configId ||
    existing.referenceId !== mutated.referenceId ||
    existing.referenceType !== mutated.referenceType
  ) {
    return yield* Effect.fail(
      createApiKeyOperationFailedError(
        operation,
        new Error("Better Auth returned API key identity outside the verified owner boundary.")
      )
    )
  }
})

const assertOrganizationManagedApiKeyEffect = Effect.fn(
  "auth.organizationApiKeys.assertOrganizationOwner"
)(function* (actor: UserActorContext, apiKey: ManagedApiKey, operation: string) {
  if (
    apiKey.referenceType !== "organization" ||
    apiKey.referenceId !== actor.organizationId ||
    !organizationApiKeyConfigIds.some((configId) => configId === apiKey.configId)
  ) {
    return yield* Effect.fail(
      createApiKeyOperationFailedError(
        operation,
        new Error("Better Auth returned API key identity outside the active organization.")
      )
    )
  }
})

const normalizeUpdateInputEffect = Effect.fn("auth.organizationApiKeys.normalizeUpdate")(function* (
  input: UpdateOrganizationApiKeyInput
) {
  const keyId = yield* normalizeKeyIdEffect(input.keyId)
  const name = input.name === undefined ? undefined : yield* normalizeNameEffect(input.name)
  const expiresIn =
    input.expiresIn === undefined ? undefined : yield* normalizeExpiryEffect(input.expiresIn)
  const permissions =
    input.permissions === undefined
      ? undefined
      : yield* normalizePermissionGrantEffect(input.permissions)
  const changedFields = [
    ...(name === undefined ? [] : ["name"]),
    ...(expiresIn === undefined ? [] : ["expiresIn"]),
    ...(permissions === undefined ? [] : ["permissions"]),
  ]

  if (changedFields.length === 0) {
    return yield* Effect.fail(
      new OrganizationApiKeyInputError("update", "Provide at least one API key field to update.")
    )
  }

  return { changedFields, expiresIn, keyId, name, permissions }
})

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
    const normalized = normalizeOrganizationApiKeyGrant(input)

    if (!normalized) {
      return yield* Effect.fail(
        new OrganizationApiKeyInputError(
          "permissions",
          "Select at least one supported organization, member, or workspace permission."
        )
      )
    }

    return normalized
  }
)

const recordAuditEffect = Effect.fn("auth.organizationApiKeys.recordAudit")(function* (
  audit: AuditService,
  input: {
    readonly action: string
    readonly actor: UserActorContext
    readonly apiKey: ManagedApiKey
    readonly changedFields?: readonly string[]
  }
) {
  // architecture-allow required-audit-outside-transaction -- Better Auth owns the preceding
  // credential mutation; this boundary fails loudly and tells callers to refresh persisted state.
  yield* audit
    .recordAuditEventEffect({
      action: input.action,
      actor: { id: input.actor.userId, type: "user" },
      metadata: {
        ...(input.changedFields ? { changedFields: input.changedFields } : {}),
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
