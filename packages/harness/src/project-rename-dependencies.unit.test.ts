import { assert, describe, it } from "@effect/vitest"

import { requiresProjectRenameDependencyRepair } from "./project-rename-dependencies.js"

describe("project rename dependency preparation", () => {
  it("recognizes a missing offline tarball emitted on stdout as a repairable closure gap", () => {
    assert.isTrue(
      requiresProjectRenameDependencyRepair(
        "ERR_PNPM_NO_OFFLINE_TARBALL A package is missing from the store"
      )
    )
  })

  it("does not retry unrelated pnpm install failures", () => {
    assert.isFalse(
      requiresProjectRenameDependencyRepair("ERR_PNPM_OUTDATED_LOCKFILE The lockfile is stale")
    )
  })
})
