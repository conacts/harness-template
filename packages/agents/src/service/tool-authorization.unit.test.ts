import { assert, describe, it } from "@effect/vitest"

import {
  buildAgentPermissionSnapshotRecord,
  buildAgentRunRecord,
} from "../testing/factories/agents.js"
import { createAgentRunAuthorization } from "./tool-authorization.js"

describe("agent tool authorization", () => {
  it("preserves structured resource names after verifying the run snapshot", () => {
    const run = buildAgentRunRecord()
    const permissionSnapshot = buildAgentPermissionSnapshotRecord({
      permissionsJson: ["tenant:document:read"],
    })

    const authorization = createAgentRunAuthorization({
      allowedActionIds: ["documents.read"],
      permissionGrants: [{ permissions: ["read"], resource: "tenant:document" }],
      permissionSnapshot,
      run,
    })

    assert.deepStrictEqual(authorization.permissionGrants, [
      { permissions: ["read"], resource: "tenant:document" },
    ])
  })
})
