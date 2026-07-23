import { assert, describe, it } from "@effect/vitest"

import {
  createAccessPermissionGrants,
  normalizeAccessPermissionGrants,
} from "./authorization-readers.js"

describe("authorization readers", () => {
  it("normalizes permission sets into sorted, deduplicated grants", () => {
    assert.deepStrictEqual(
      createAccessPermissionGrants({
        workspace: ["update", "read", "read"],
        organization: ["write", "read", "write"],
      }),
      [
        {
          permissions: ["read", "write"],
          resource: "organization",
        },
        {
          permissions: ["read", "update"],
          resource: "workspace",
        },
      ]
    )
  })

  it("normalizes grants without changing package-owned resource ordering", () => {
    assert.deepStrictEqual(
      normalizeAccessPermissionGrants([
        {
          permissions: ["update", "read", "read"],
          resource: "workspace",
        },
        {
          permissions: ["write", "read"],
          resource: "organization",
        },
      ]),
      [
        {
          permissions: ["read", "update"],
          resource: "workspace",
        },
        {
          permissions: ["read", "write"],
          resource: "organization",
        },
      ]
    )
  })
})
