import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import type { UserActorContext } from "../actor.js"
import { apiKeyConstraints } from "./config.js"
import type {
  CreateManagedApiKeyInput,
  ManagedApiKey,
  UpdateManagedApiKeyInput,
} from "./managed.js"
import { createOrganizationApiKeyService, organizationApiKeyAuditActions } from "./product.js"
import type { AuthServerService } from "./service.js"

const adminActor: UserActorContext = {
  actorType: "user",
  membership: { id: "member_admin", role: "admin" },
  organizationId: "org_test",
  permissions: { apiKey: ["create", "delete", "read", "update"] },
  userId: "user_admin",
}

const memberActor: UserActorContext = {
  actorType: "user",
  membership: { id: "member_user", role: "member" },
  organizationId: "org_test",
  permissions: { apiKey: ["read"] },
  userId: "user_member",
}

const browserRequestContext = {
  headers: new Headers({
    authorization: "Bearer must-not-forward",
    cookie: "better-auth.session_token=test",
    origin: "https://attacker.example.test",
    "x-api-key": "must-not-forward",
  }),
}

describe("organization API key service", () => {
  it.effect("normalizes grants, adds tenant gates, and records redacted creation audit", () =>
    Effect.gen(function* () {
      const auditRepository = createMemoryAuditEventRepository()
      const calls: CreateManagedApiKeyInput[] = []
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          createId: () => "audit_created",
          getRepository: () => auditRepository,
        }),
        managedApiKeys: createManagedService({
          createManagedApiKeyEffect: (input) => {
            calls.push(input)
            return Effect.succeed({
              ...apiKeyRecord,
              key: "org_test_secret",
              permissions: input.permissions ?? null,
            })
          },
        }),
      })

      const created = yield* service.createEffect(adminActor, {
        configId: "org_test",
        expiresIn: 2_592_000,
        name: "  CI key  ",
        permissions: {
          workspace: ["read", "create", "read"],
          organization: ["read"],
        },
      })
      const events = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: adminActor.organizationId,
      })

      assert.strictEqual(created.key, "org_test_secret")
      assert.deepStrictEqual(calls[0], {
        configId: "org_test",
        expiresIn: 2_592_000,
        name: "CI key",
        organizationId: "org_test",
        permissions: {
          organization: ["read", "write"],
          workspace: ["create", "read"],
        },
        userId: "user_admin",
      })
      const createdEvent = events[0]
      assert.isDefined(createdEvent)
      if (!createdEvent) return

      assert.strictEqual(createdEvent.action, organizationApiKeyAuditActions.created)
      assert.deepStrictEqual(createdEvent.metadataJson, {
        configId: "org_test",
        expiresAt: "2026-08-20T00:00:00.000Z",
        permissionCount: 4,
        prefix: "org_test",
      })
      assert.isFalse(JSON.stringify(createdEvent.metadataJson).includes("secret"))
    })
  )

  it.effect("rejects grants outside the product issuance vocabulary before key creation", () =>
    Effect.gen(function* () {
      const calls: CreateManagedApiKeyInput[] = []
      const service = createOrganizationApiKeyService({
        managedApiKeys: createManagedService({
          createManagedApiKeyEffect: (input) => {
            calls.push(input)
            return Effect.succeed({ ...apiKeyRecord, key: "org_test_secret" })
          },
        }),
      })

      const resourceError = yield* Effect.flip(
        service.createEffect(adminActor, {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Unknown resource",
          permissions: { document: ["read"] },
        })
      )
      const actionError = yield* Effect.flip(
        service.createEffect(adminActor, {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Unknown action",
          permissions: { organization: ["delete"] },
        })
      )

      assert.strictEqual(resourceError.code, "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID")
      assert.strictEqual(actionError.code, "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID")
      assert.strictEqual(calls.length, 0)
    })
  )

  it.effect("accepts the Better Auth name and expiration limits and rejects overflow", () =>
    Effect.gen(function* () {
      const calls: CreateManagedApiKeyInput[] = []
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          getRepository: () => createMemoryAuditEventRepository(),
        }),
        managedApiKeys: createManagedService({
          createManagedApiKeyEffect: (input) => {
            calls.push(input)
            return Effect.succeed({ ...apiKeyRecord, key: "org_test_secret" })
          },
        }),
      })
      const maximumName = "k".repeat(apiKeyConstraints.name.maximumLength)

      yield* service.createEffect(adminActor, {
        configId: "org_test",
        expiresIn: apiKeyConstraints.expiration.minimumSeconds,
        name: maximumName,
        permissions: { organization: ["read"] },
      })
      const nameError = yield* Effect.flip(
        service.createEffect(adminActor, {
          configId: "org_test",
          expiresIn: apiKeyConstraints.expiration.minimumSeconds,
          name: `${maximumName}k`,
          permissions: { organization: ["read"] },
        })
      )
      const expiryError = yield* Effect.flip(
        service.createEffect(adminActor, {
          configId: "org_test",
          expiresIn: apiKeyConstraints.expiration.maximumSeconds + 1,
          name: "Overflow expiry",
          permissions: { organization: ["read"] },
        })
      )

      assert.strictEqual(calls.length, 1)
      assert.strictEqual(calls[0]?.name.length, apiKeyConstraints.name.maximumLength)
      assert.strictEqual(nameError.code, "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID")
      assert.strictEqual(expiryError.code, "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID")
    })
  )

  it.effect("allows members to list redacted organization keys but denies creation", () =>
    Effect.gen(function* () {
      const receivedHeaders: Array<Headers | undefined> = []
      const service = createOrganizationApiKeyService({
        managedApiKeys: createManagedService({
          listManagedApiKeysEffect: (_input, options) => {
            receivedHeaders.push(options?.headers)
            return Effect.succeed({ apiKeys: [apiKeyRecord], limit: 50, offset: 0, total: 1 })
          },
        }),
      })

      const listed = yield* service.listEffect(memberActor, browserRequestContext)
      const error = yield* Effect.flip(
        service.createEffect(memberActor, {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Denied",
          permissions: { organization: ["read"] },
        })
      )

      assert.strictEqual(listed.apiKeys.length, 2)
      assert.deepStrictEqual(
        receivedHeaders.map((headers) => (headers ? Object.fromEntries(headers) : null)),
        [{ cookie: "better-auth.session_token=test" }, { cookie: "better-auth.session_token=test" }]
      )
      assert.strictEqual(error.code, "AUTH_ORGANIZATION_API_KEY_PERMISSION_DENIED")
    })
  )

  it.effect("retrieves every Better Auth page for each organization key configuration", () =>
    Effect.gen(function* () {
      const calls: Array<{ configId?: string; limit?: number; offset?: number }> = []
      const service = createOrganizationApiKeyService({
        managedApiKeys: createManagedService({
          listManagedApiKeysEffect: (input) => {
            calls.push(input)

            if (input.configId === "org_live") {
              return Effect.succeed({ apiKeys: [], limit: 100, offset: 0, total: 0 })
            }

            const offset = input.offset ?? 0
            const count = offset === 0 ? 100 : 1
            const apiKeys = Array.from({ length: count }, (_, index) => ({
              ...apiKeyRecord,
              id: `key_${offset + index}`,
            }))

            return Effect.succeed({ apiKeys, limit: 100, offset, total: 101 })
          },
        }),
      })

      const listed = yield* service.listEffect(memberActor, browserRequestContext)

      assert.strictEqual(listed.apiKeys.length, 101)
      assert.strictEqual(listed.total, 101)
      assert.deepStrictEqual(
        calls.map(({ configId, limit, offset }) => ({ configId, limit, offset })),
        [
          { configId: "org_live", limit: 100, offset: 0 },
          { configId: "org_test", limit: 100, offset: 0 },
          { configId: "org_test", limit: 100, offset: 100 },
        ]
      )
    })
  )

  it.effect("fails closed when a management dependency returns another organization's key", () =>
    Effect.gen(function* () {
      const service = createOrganizationApiKeyService({
        managedApiKeys: createManagedService({
          listManagedApiKeysEffect: () =>
            Effect.succeed({
              apiKeys: [{ ...apiKeyRecord, referenceId: "org_other" }],
              limit: 50,
              offset: 0,
              total: 1,
            }),
        }),
      })

      const error = yield* Effect.flip(service.listEffect(memberActor, browserRequestContext))

      assert.strictEqual(error.code, "AUTH_API_KEY_OPERATION_FAILED")
    })
  )

  it.effect("looks up organization ownership before revoking and records audit", () =>
    Effect.gen(function* () {
      const calls: unknown[] = []
      let getHeaders: Headers | undefined
      const repository = createMemoryAuditEventRepository()
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          createId: () => "audit_revoked",
          getRepository: () => repository,
        }),
        managedApiKeys: createManagedService({
          getManagedApiKeyEffect: (input, options) => {
            calls.push(input)
            getHeaders = options?.headers
            return Effect.succeed(apiKeyRecord)
          },
          revokeManagedApiKeyEffect: (input) => {
            calls.push(input)
            return Effect.succeed({ ...apiKeyRecord, enabled: false })
          },
        }),
      })

      const revoked = yield* service.revokeEffect(
        adminActor,
        { keyId: " key_test " },
        browserRequestContext
      )
      const events = yield* repository.listAuditEventsEffect({
        limit: 10,
        organizationId: adminActor.organizationId,
      })

      assert.isFalse(revoked.enabled)
      assert.deepStrictEqual(Object.fromEntries(getHeaders ?? []), {
        cookie: "better-auth.session_token=test",
      })
      assert.deepStrictEqual(calls, [
        { keyId: "key_test", organizationId: "org_test" },
        { configId: "org_test", keyId: "key_test", userId: "user_admin" },
      ])
      assert.strictEqual(events[0]?.action, organizationApiKeyAuditActions.revoked)
    })
  )

  it.effect("normalizes updates, verifies ownership, and records changed fields", () =>
    Effect.gen(function* () {
      const calls: UpdateManagedApiKeyInput[] = []
      let getHeaders: Headers | undefined
      const repository = createMemoryAuditEventRepository()
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          createId: () => "audit_updated",
          getRepository: () => repository,
        }),
        managedApiKeys: createManagedService({
          getManagedApiKeyEffect: (_input, options) => {
            getHeaders = options?.headers
            return Effect.succeed(apiKeyRecord)
          },
          updateManagedApiKeyEffect: (input) => {
            calls.push(input)
            return Effect.succeed({
              ...apiKeyRecord,
              expiresAt: "2026-07-23T00:00:00.000Z",
              name: input.name ?? null,
              permissions: input.permissions ?? null,
            })
          },
        }),
      })

      const updated = yield* service.updateEffect(
        adminActor,
        {
          expiresIn: 172_800,
          keyId: " key_test ",
          name: "  Renamed key  ",
          permissions: { workspace: ["read", "read"] },
        },
        browserRequestContext
      )
      const events = yield* repository.listAuditEventsEffect({
        limit: 10,
        organizationId: adminActor.organizationId,
      })

      assert.deepStrictEqual(Object.fromEntries(getHeaders ?? []), {
        cookie: "better-auth.session_token=test",
      })
      assert.deepStrictEqual(calls, [
        {
          configId: "org_test",
          expiresIn: 172_800,
          keyId: "key_test",
          name: "Renamed key",
          permissions: { organization: ["read"], workspace: ["read"] },
          userId: "user_admin",
        },
      ])
      assert.strictEqual(updated.name, "Renamed key")
      assert.deepStrictEqual(events[0]?.metadataJson, {
        changedFields: ["name", "expiresIn", "permissions"],
        configId: "org_test",
        expiresAt: "2026-07-23T00:00:00.000Z",
        permissionCount: 2,
        prefix: "org_test",
      })
      assert.isFalse(JSON.stringify(events[0]?.metadataJson).includes("Renamed key"))
    })
  )

  it.effect("rejects empty updates and member updates before provider calls", () =>
    Effect.gen(function* () {
      let calls = 0
      const service = createOrganizationApiKeyService({
        managedApiKeys: createManagedService({
          updateManagedApiKeyEffect: () => {
            calls += 1
            return Effect.succeed(apiKeyRecord)
          },
        }),
      })

      const emptyError = yield* Effect.flip(
        service.updateEffect(adminActor, { keyId: "key_test" }, browserRequestContext)
      )
      const permissionError = yield* Effect.flip(
        service.updateEffect(
          memberActor,
          { keyId: "key_test", name: "Denied" },
          browserRequestContext
        )
      )

      assert.strictEqual(emptyError.code, "AUTH_ORGANIZATION_API_KEY_INPUT_INVALID")
      assert.strictEqual(permissionError.code, "AUTH_ORGANIZATION_API_KEY_PERMISSION_DENIED")
      assert.strictEqual(calls, 0)
    })
  )

  it.effect("rejects mutated key identity before audit", () =>
    Effect.gen(function* () {
      const repository = createMemoryAuditEventRepository()
      const service = createOrganizationApiKeyService({
        audit: createAuditService({ getRepository: () => repository }),
        managedApiKeys: createManagedService({
          updateManagedApiKeyEffect: () =>
            Effect.succeed({ ...apiKeyRecord, referenceId: "org_other" }),
        }),
      })

      const error = yield* Effect.flip(
        service.updateEffect(
          adminActor,
          { keyId: "key_test", name: "Provider mismatch" },
          browserRequestContext
        )
      )
      const events = yield* repository.listAuditEventsEffect({
        limit: 10,
        organizationId: adminActor.organizationId,
      })

      assert.strictEqual(error.code, "AUTH_API_KEY_OPERATION_FAILED")
      assert.strictEqual(events.length, 0)
    })
  )

  it.effect("fails loudly when audit recording fails after update", () =>
    Effect.gen(function* () {
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          getRepository: () => {
            throw new Error("audit unavailable")
          },
        }),
        managedApiKeys: createManagedService(),
      })

      const error = yield* Effect.flip(
        service.updateEffect(
          adminActor,
          { keyId: "key_test", name: "Updated before audit failure" },
          browserRequestContext
        )
      )

      assert.strictEqual(error.code, "AUTH_ORGANIZATION_API_KEY_AUDIT_FAILED")
    })
  )

  it.effect("fails loudly when audit recording fails after creation", () =>
    Effect.gen(function* () {
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          getRepository: () => {
            throw new Error("audit unavailable")
          },
        }),
        managedApiKeys: createManagedService(),
      })
      const error = yield* Effect.flip(
        service.createEffect(adminActor, {
          configId: "org_test",
          expiresIn: 2_592_000,
          name: "Audit failure",
          permissions: { organization: ["read"] },
        })
      )

      assert.strictEqual(error.code, "AUTH_ORGANIZATION_API_KEY_AUDIT_FAILED")
    })
  )

  it.effect("fails loudly when audit recording fails after revocation", () =>
    Effect.gen(function* () {
      const service = createOrganizationApiKeyService({
        audit: createAuditService({
          getRepository: () => {
            throw new Error("audit unavailable")
          },
        }),
        managedApiKeys: createManagedService(),
      })
      const error = yield* Effect.flip(
        service.revokeEffect(adminActor, { keyId: "key_test" }, browserRequestContext)
      )

      assert.strictEqual(error.code, "AUTH_ORGANIZATION_API_KEY_AUDIT_FAILED")
    })
  )
})

const apiKeyRecord: ManagedApiKey = {
  configId: "org_test",
  createdAt: "2026-07-21T00:00:00.000Z",
  enabled: true,
  expiresAt: "2026-08-20T00:00:00.000Z",
  id: "key_test",
  lastRequest: null,
  metadata: null,
  name: "CI key",
  permissions: { organization: ["read"], workspace: ["create"] },
  prefix: "org_test",
  rateLimitMax: 300,
  rateLimitTimeWindow: 60_000,
  referenceId: "org_test",
  referenceType: "organization",
  remaining: null,
  requestCount: null,
  start: null,
  updatedAt: "2026-07-21T00:00:00.000Z",
}

function createManagedService(overrides: Partial<AuthServerService> = {}): AuthServerService {
  return {
    createManagedApiKeyEffect: () => Effect.succeed({ ...apiKeyRecord, key: "org_test_secret" }),
    getManagedApiKeyEffect: () => Effect.succeed(apiKeyRecord),
    listManagedApiKeysEffect: () =>
      Effect.succeed({ apiKeys: [apiKeyRecord], limit: 50, offset: 0, total: 1 }),
    revokeManagedApiKeyEffect: () => Effect.succeed({ ...apiKeyRecord, enabled: false }),
    updateManagedApiKeyEffect: () => Effect.succeed(apiKeyRecord),
    verifyApiKeyEffect: () => Effect.succeed(null),
    ...overrides,
  }
}
