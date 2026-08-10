import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { HarnessFileSystemError } from "./errors.js"
import { repairPrivateFileSync } from "./platform-private-files.js"
import {
  HarnessFileSystem,
  hasMatchingRegularOpenFile,
  parseNullDelimitedArgv,
  provideHarnessPlatform,
} from "./platform.js"

describe("private path permissions", () => {
  it("uses a verified Windows ACL instead of relying on POSIX chmod", () => {
    const fixture = createPrivateFileFixture()
    const appliedPaths: string[] = []

    repairPrivateFileSync(fixture.filePath, {
      applyWindowsAcl: (filePath) => {
        appliedPaths.push(filePath)
      },
      platform: "win32",
    })

    assert.deepStrictEqual(appliedPaths, [fixture.filePath])
  })

  it("fails closed when Windows ACL enforcement fails", () => {
    const fixture = createPrivateFileFixture()

    assert.throws(() => {
      repairPrivateFileSync(fixture.filePath, {
        applyWindowsAcl: () => {
          throw new Error("ACL command failed")
        },
        platform: "win32",
      })
    }, /ACL command failed/)
  })
})

describe("HarnessFileSystem.removePrivateFile", () => {
  it.effect("removes a private regular file and is idempotent when it is absent", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => createPrivateFileFixture())

      yield* removePrivateFileEffect(fixture.filePath, fixture.repoRoot)
      assert.isFalse(fs.existsSync(fixture.filePath))

      yield* removePrivateFileEffect(fixture.filePath, fixture.repoRoot)
      assert.isFalse(fs.existsSync(fixture.filePath))
    })
  )

  it.effect("rejects a symlinked directory chain without touching the external target", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-platform-symlink-"))
        const repoRoot = path.join(root, "repo")
        const externalTarget = path.join(root, "external")
        const externalFile = path.join(externalTarget, "private", "lease.json")

        fs.mkdirSync(repoRoot)
        fs.mkdirSync(path.dirname(externalFile), { recursive: true })
        fs.writeFileSync(externalFile, "external\n")
        fs.symlinkSync(externalTarget, path.join(repoRoot, ".harness"), "dir")

        return {
          externalFile,
          filePath: path.join(repoRoot, ".harness", "private", "lease.json"),
          repoRoot,
        }
      })
      const error = yield* Effect.flip(removePrivateFileEffect(fixture.filePath, fixture.repoRoot))

      assert.instanceOf(error, HarnessFileSystemError)
      assert.include(error.message, "must not contain a symlink")
      assert.strictEqual(fs.readFileSync(fixture.externalFile, "utf8"), "external\n")
    })
  )

  it.effect("rejects a symlinked private file without touching its target", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-platform-file-symlink-"))
        const repoRoot = path.join(root, "repo")
        const privateDir = path.join(repoRoot, ".harness", "private")
        const externalFile = path.join(root, "external.json")
        const filePath = path.join(privateDir, "lease.json")

        fs.mkdirSync(privateDir, { recursive: true })
        fs.writeFileSync(externalFile, "external\n")
        fs.symlinkSync(externalFile, filePath)

        return {
          externalFile,
          filePath,
          repoRoot,
        }
      })
      const error = yield* Effect.flip(removePrivateFileEffect(fixture.filePath, fixture.repoRoot))

      assert.instanceOf(error, HarnessFileSystemError)
      assert.include(error.message, "not a regular file")
      assert.strictEqual(fs.readFileSync(fixture.externalFile, "utf8"), "external\n")
      assert.isTrue(fs.lstatSync(fixture.filePath).isSymbolicLink())
    })
  )

  it.effect("rejects a non-directory component without replacing it", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-platform-component-"))
        const harnessPath = path.join(repoRoot, ".harness")

        fs.writeFileSync(harnessPath, "not-a-directory\n")

        return {
          filePath: path.join(harnessPath, "private", "lease.json"),
          harnessPath,
          repoRoot,
        }
      })
      const error = yield* Effect.flip(removePrivateFileEffect(fixture.filePath, fixture.repoRoot))

      assert.instanceOf(error, HarnessFileSystemError)
      assert.include(error.message, "path component is not a directory")
      assert.strictEqual(fs.readFileSync(fixture.harnessPath, "utf8"), "not-a-directory\n")
    })
  )
})

describe("parseNullDelimitedArgv", () => {
  it("removes only the procfs terminator and preserves empty arguments", () => {
    assert.deepStrictEqual(
      parseNullDelimitedArgv(
        Buffer.from(
          "/usr/bin/node\0/repo/scripts/dev-supervisor.mjs\0service-group\0dev:services\0\0"
        )
      ),
      ["/usr/bin/node", "/repo/scripts/dev-supervisor.mjs", "service-group", "dev:services", ""]
    )
  })

  it("returns null for an empty procfs command line", () => {
    assert.isNull(parseNullDelimitedArgv(Buffer.alloc(0)))
  })
})

describe("hasMatchingRegularOpenFile", () => {
  it("requires one descriptor to match regular type, device, and inode", () => {
    const output = [
      "p123",
      "f10",
      "tFIFO",
      "D0x100000e",
      "i41",
      "n/repo/.harness/private/marker",
      "f11",
      "tREG",
      "D0x100000e",
      "i42",
      "n/repo/.harness/private/marker",
      "",
    ].join("\n")

    assert.isTrue(hasMatchingRegularOpenFile(output, 0x100000en, 42n))
    assert.isFalse(hasMatchingRegularOpenFile(output, 0x100000en, 41n))
    assert.isFalse(hasMatchingRegularOpenFile(output, 0x100000fn, 42n))
  })

  it("rejects malformed descriptor identity fields", () => {
    assert.isFalse(hasMatchingRegularOpenFile("f11\ntREG\nDnot-a-device\ni42\n", 0x100000en, 42n))
  })

  it("rejects identity fields that are not attached to a descriptor", () => {
    assert.isFalse(hasMatchingRegularOpenFile("tREG\nD0x100000e\ni42\n", 0x100000en, 42n))
    assert.isFalse(hasMatchingRegularOpenFile("f\ntREG\nD0x100000e\ni42\n", 0x100000en, 42n))
  })
})

function createPrivateFileFixture(): { readonly filePath: string; readonly repoRoot: string } {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-platform-private-"))
  const filePath = path.join(repoRoot, ".harness", "private", "lease.json")

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, "private\n", { mode: 0o600 })

  return {
    filePath,
    repoRoot,
  }
}

function removePrivateFileEffect(filePath: string, repoRoot: string) {
  return provideHarnessPlatform(
    Effect.gen(function* () {
      const fileSystem = yield* HarnessFileSystem

      yield* fileSystem.removePrivateFile(filePath, {
        operation: "Removing private test file",
        secureRootDirectory: repoRoot,
      })
    })
  )
}
