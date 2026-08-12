import { spawnSync } from "node:child_process"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { assert, describe, it } from "@effect/vitest"

const storagePackageDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..")

describe("storage repair CLI", () => {
  it("runs through the package-declared Node loader", () => {
    const result = spawnSync(
      "pnpm",
      ["run", "repair", "--owner-type", "unsupported", "--storage-object-id", "obj_test"],
      {
        cwd: storagePackageDirectory,
        encoding: "utf8",
      }
    )

    assert.strictEqual(result.error, undefined)
    assert.strictEqual(result.status, 1)
    assert.match(result.stderr, /"command": "storage:repair"/)
    assert.match(result.stderr, /"tag": "StorageRepairCommandError"/)
    assert.notMatch(result.stderr, /Cannot find package 'tsx'/)
  })
})
