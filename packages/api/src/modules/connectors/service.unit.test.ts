import type { ApiActorContext } from "@repo/auth"
import { createConnectorAuthorization, createTestConnectorsService } from "@repo/connectors/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createConnectorsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    connector_connection: ["create", "read", "update"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("createConnectorsApiService", () => {
  it.effect("rejects Better Auth account refs from organization API-created connections", () =>
    Effect.gen(function* () {
      const connectors = createTestConnectorsService()
      const service = createConnectorsApiService({
        connectors: connectors.service,
      })

      const error = yield* Effect.flip(
        service.createConnectionEffect(validActor, {
          credentialRef: {
            id: "account_google_test",
            type: "better_auth_account",
          },
          displayName: "Security Drive",
          organizationId: "org_123",
          providerId: "google_drive",
        })
      )
      const persistedConnections = yield* connectors.service.listConnectionsEffect({
        authorization: createConnectorAuthorization("org_123"),
        organizationId: "org_123",
      })

      if (error._tag !== "ConnectorsInputError") {
        assert.fail(`Expected ConnectorsInputError, received ${error._tag}.`)
      }

      assert.strictEqual(error.field, "credentialRef.type")
      assert.deepStrictEqual(persistedConnections, [])
    })
  )
})
