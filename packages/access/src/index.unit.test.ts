import { assert, describe, it } from "@effect/vitest"

import * as access from "./index.js"

describe("@repo/access exports", () => {
  it("exports package status, vocabulary, and errors", () => {
    assert.strictEqual(access.accessPackageStatus, "incubator")
    assert.ok(access.accessActorTypes.includes("api_key"))
    assert.ok(access.accessDenialReasonCodes.includes("permission_missing"))
    assert.strictEqual(access.createAccessPermissionKey, access.createAccessPermissionKey)
    assert.strictEqual(access.AccessDeniedError.name, "AccessDeniedError")
  })
})
