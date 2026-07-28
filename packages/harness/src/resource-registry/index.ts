import fs from "node:fs"
import path from "node:path"

import { Effect } from "effect"

import { HarnessFileSystem, provideHarnessPlatform } from "../platform.js"
import { validateAcquireOptionsEffect } from "./allocation.js"
import { acquireRegistryLockEffect, releaseRegistryLockEffect } from "./lock.js"
import { type AcquireHarnessResourceLeaseOptions, HarnessResourceLeaseError } from "./schema.js"
import { migrateResourceLeaseEffect, transactResourceLeaseEffect } from "./storage.js"

const DEFAULT_LOCK_TIMEOUT_MS = 15_000

export const acquireHarnessResourceLeaseEffect = Effect.fn("harness.resources.acquireLease")(
  (options: AcquireHarnessResourceLeaseOptions) =>
    provideHarnessPlatform(acquireHarnessResourceLeaseProgram(options))
)

export const migrateHarnessResourceLeaseEffect = Effect.fn("harness.resources.migrateLease")(
  (options: AcquireHarnessResourceLeaseOptions) =>
    provideHarnessPlatform(migrateHarnessResourceLeaseProgram(options))
)

const acquireHarnessResourceLeaseProgram = Effect.fn("harness.resources.acquireLease.program")(
  function* (options: AcquireHarnessResourceLeaseOptions) {
    const normalizedOptions = yield* prepareResourceLeaseOptionsEffect(options)

    return yield* Effect.acquireUseRelease(
      acquireRegistryLockEffect({
        lockPath: `${normalizedOptions.registryPath}.lock`,
        shared: normalizedOptions.registryScope === "host-shared",
        timeoutMs: options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS,
      }),
      () => transactResourceLeaseEffect(normalizedOptions),
      releaseRegistryLockEffect
    )
  }
)

const migrateHarnessResourceLeaseProgram = Effect.fn("harness.resources.migrateLease.program")(
  function* (options: AcquireHarnessResourceLeaseOptions) {
    const normalizedOptions = yield* prepareResourceLeaseOptionsEffect(options)

    return yield* Effect.acquireUseRelease(
      acquireRegistryLockEffect({
        lockPath: `${normalizedOptions.registryPath}.lock`,
        shared: normalizedOptions.registryScope === "host-shared",
        timeoutMs: options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS,
      }),
      () => migrateResourceLeaseEffect(normalizedOptions),
      releaseRegistryLockEffect
    )
  }
)

const prepareResourceLeaseOptionsEffect = Effect.fn("harness.resources.prepareLeaseOptions")(
  function* (options: AcquireHarnessResourceLeaseOptions) {
    const fileSystem = yield* HarnessFileSystem
    const canonicalRepoRoot = yield* fileSystem.realPath(options.repoRoot, {
      operation: "Resolving canonical worktree root for resource leasing",
    })
    const registryPath = path.resolve(options.registryPath)
    const requestedRepoRoot = path.resolve(options.repoRoot)
    const requestedLocalLeasePath = path.resolve(options.localLeasePath)
    const localLeasePath = path.resolve(
      canonicalRepoRoot,
      path.relative(requestedRepoRoot, requestedLocalLeasePath)
    )
    const normalizedOptions = {
      ...options,
      localLeasePath,
      registryPath,
      registryScope: options.registryScope ?? "private",
      repoRoot: canonicalRepoRoot,
    }

    yield* validateAcquireOptionsEffect(normalizedOptions)
    if (normalizedOptions.registryScope === "host-shared") {
      yield* prepareHostSharedRegistryDirectoryEffect(path.dirname(registryPath))
      yield* prepareHostSharedRegistryFileEffect(registryPath)
    } else {
      yield* fileSystem.makePrivateDirectory(path.dirname(registryPath), {
        operation: "Preparing machine-local harness resource registry directory",
      })
    }
    yield* fileSystem.makePrivateDirectory(path.dirname(localLeasePath), {
      operation: "Preparing private worktree resource lease directory",
      secureRootDirectory: canonicalRepoRoot,
    })

    return normalizedOptions
  }
)

const prepareHostSharedRegistryDirectoryEffect = Effect.fn(
  "harness.resources.prepareHostSharedRegistryDirectory"
)(function* (directoryPath: string) {
  return yield* Effect.try({
    try: () => {
      const createdPath = fs.mkdirSync(directoryPath, {
        mode: 0o777,
        recursive: true,
      })

      if (createdPath !== undefined) {
        fs.chmodSync(directoryPath, 0o777)
      }

      let stats = fs.lstatSync(directoryPath)

      if (!stats.isDirectory() || stats.isSymbolicLink()) {
        throw new Error(
          `Host-shared harness registry directory must be a non-symlink mode-0777 directory: ${directoryPath}`
        )
      }

      if ((stats.mode & 0o007) !== 0o007) {
        fs.chmodSync(directoryPath, 0o777)
        stats = fs.lstatSync(directoryPath)
      }

      if ((stats.mode & 0o007) !== 0o007) {
        throw new Error(
          `Host-shared harness registry directory must be a non-symlink mode-0777 directory: ${directoryPath}`
        )
      }
    },
    catch: (cause) =>
      new HarnessResourceLeaseError({
        cause,
        code: "registry-directory-invalid",
        filePath: directoryPath,
        message: `Could not prepare host-shared harness resource registry directory: ${directoryPath}`,
      }),
  })
})

const prepareHostSharedRegistryFileEffect = Effect.fn(
  "harness.resources.prepareHostSharedRegistryFile"
)(function* (filePath: string) {
  return yield* Effect.try({
    try: () => {
      if (!fs.existsSync(filePath)) {
        return
      }

      let stats = fs.lstatSync(filePath)

      if (!stats.isFile() || stats.isSymbolicLink()) {
        throw new Error(`Host-shared harness registry must be a regular file: ${filePath}`)
      }

      if ((stats.mode & 0o006) !== 0o006) {
        fs.chmodSync(filePath, 0o666)
        stats = fs.lstatSync(filePath)
      }

      if ((stats.mode & 0o006) !== 0o006) {
        throw new Error(`Host-shared harness registry must be mode 0666: ${filePath}`)
      }
    },
    catch: (cause) =>
      new HarnessResourceLeaseError({
        cause,
        code: "registry-file-invalid",
        filePath,
        message: `Could not prepare host-shared harness resource registry: ${filePath}`,
      }),
  })
})

export { buildDeterministicPortCandidates } from "./allocation.js"
export {
  HARNESS_LEASED_PORT_KEYS,
  HarnessResourceLeaseError,
  resolveDefaultHarnessResourceRegistryPath,
} from "./schema.js"
export type {
  AcquireHarnessResourceLeaseOptions,
  HarnessLeasedPortKey,
  HarnessResourceLease,
  HarnessResourceLeaseMigration,
  HarnessResourceRegistryScope,
  HarnessResourcePortRange,
  HarnessResourcePortRanges,
  HarnessResourcePortSeeds,
  HarnessResourcePorts,
} from "./schema.js"
