import { assert, describe, it } from "@effect/vitest"

import * as access from "./index.js"

describe("@repo/access exports", () => {
  it("exports package status, vocabulary, errors, and readers", () => {
    assert.strictEqual(access.accessPackageStatus, "durable-primitive")
    assert.ok(access.accessActorTypes.includes("api_key"))
    assert.ok(access.accessDenialReasonCodes.includes("permission_missing"))
    assert.strictEqual(access.createAccessPermissionKey, access.createAccessPermissionKey)
    assert.strictEqual(access.AccessDeniedError.name, "AccessDeniedError")
    assert.strictEqual(access.AccessReaderError.name, "AccessReaderError")
    assert.ok(access.accessActionKinds.includes("mutation"))
    assert.strictEqual(access.createAccessReadersLayer, access.createAccessReadersLayer)
    assert.strictEqual(
      access.createAuthorizationAccessReaders,
      access.createAuthorizationAccessReaders
    )
    assert.strictEqual(access.denyAccessReaders, access.denyAccessReaders)
    assert.strictEqual(access.authorizeEffect, access.authorizeEffect)
    assert.strictEqual(
      access.createActionRegistryAccessReader,
      access.createActionRegistryAccessReader
    )
    assert.strictEqual(access.requireAuthorizedEffect, access.requireAuthorizedEffect)
    assert.strictEqual(access.requirePermissionEffect, access.requirePermissionEffect)
  })
})
