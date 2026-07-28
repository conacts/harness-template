import path from "node:path"

import { Effect } from "effect"

import { HarnessFileSystem, provideHarnessPlatform } from "../platform.js"
import { validateAcquireOptionsEffect } from "./allocation.js"
import { acquireRegistryLockEffect, releaseRegistryLockEffect } from "./lock.js"
import type { AcquireHarnessResourceLeaseOptions } from "./schema.js"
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
      repoRoot: canonicalRepoRoot,
    }

    yield* validateAcquireOptionsEffect(normalizedOptions)
    yield* fileSystem.makePrivateDirectory(path.dirname(registryPath), {
      operation: "Preparing machine-local harness resource registry directory",
    })
    yield* fileSystem.makePrivateDirectory(path.dirname(localLeasePath), {
      operation: "Preparing private worktree resource lease directory",
      secureRootDirectory: canonicalRepoRoot,
    })

    return normalizedOptions
  }
)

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
  HarnessResourcePortRange,
  HarnessResourcePortRanges,
  HarnessResourcePortSeeds,
  HarnessResourcePorts,
} from "./schema.js"
