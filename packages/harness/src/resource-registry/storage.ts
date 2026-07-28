import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"

import { Effect, Schema } from "effect"

import { HarnessFileSystem, HarnessTcpPort } from "../platform.js"
import {
  allocateNewLeaseEffect,
  leaseMatchesAcquisitionOptions,
  resolveLeaseEffect,
  validateLiveRegistryEffect,
  validateLocalLeaseOwnershipEffect,
} from "./allocation.js"
import {
  type AcquireHarnessResourceLeaseOptions,
  HARNESS_LEASED_PORT_KEYS,
  type HarnessResourceLease,
  HarnessResourceLeaseError,
  type HarnessResourceLeaseMigration,
  HarnessResourceRegistryDocument,
  HarnessWorktreeLeaseDocument,
  RESOURCE_LEASE_SCHEMA_VERSION,
  stringifyLeaseDocument,
  leaseFailure,
} from "./schema.js"

export const transactResourceLeaseEffect = Effect.fn("harness.resources.transactLease")(function* (
  options: AcquireHarnessResourceLeaseOptions
) {
  const state = yield* readResourceLeaseStateEffect(options, "acquire")
  const resolvedLease = yield* resolveLeaseEffect({
    liveLeases: state.liveLeases,
    localLease: state.localLease,
    options,
    registryLease: state.registryLease,
  })

  yield* writeResourceLeaseStateEffect(options, state.liveLeases, resolvedLease)

  return resolvedLease
})

export const migrateResourceLeaseEffect = Effect.fn("harness.resources.migrateLease")(function* (
  options: AcquireHarnessResourceLeaseOptions
) {
  const state = yield* readResourceLeaseStateEffect(options, "migrate")
  const localRecord = state.localLease?.lease

  if (
    localRecord !== undefined &&
    state.registryLease !== undefined &&
    !leasesEqual(localRecord, state.registryLease)
  ) {
    return yield* leaseFailure({
      code: "lease-ownership-conflict",
      filePath: options.localLeasePath,
      message: [
        "The private worktree lease does not match its machine registry owner.",
        `Worktree: ${options.repoRoot}`,
        "Refusing to migrate foreign or concurrently changed lease state.",
      ].join("\n"),
    })
  }

  const incumbent = state.registryLease ?? localRecord
  const changed = incumbent === undefined || !leaseMatchesAcquisitionOptions(incumbent, options)

  if (changed && incumbent !== undefined) {
    yield* assertLeasePortsClosedForMigrationEffect(incumbent)
  }

  const lease = changed
    ? yield* allocateNewLeaseEffect(
        options,
        state.liveLeases.filter((candidate) => candidate.repoRoot !== options.repoRoot)
      )
    : yield* resolveLeaseEffect({
        liveLeases: state.liveLeases,
        localLease: state.localLease,
        options,
        registryLease: state.registryLease,
      })

  if (changed) {
    yield* writeMigratedResourceLeaseStateEffect(options, state.liveLeases, lease)
  } else {
    yield* writeResourceLeaseStateEffect(options, state.liveLeases, lease)
  }

  return {
    changed,
    lease,
    previousLeaseId: changed ? (incumbent?.leaseId ?? null) : lease.leaseId,
  } satisfies HarnessResourceLeaseMigration
})

const readResourceLeaseStateEffect = Effect.fn("harness.resources.readLeaseState")(function* (
  options: AcquireHarnessResourceLeaseOptions,
  mode: "acquire" | "migrate"
) {
  const registry =
    (yield* readOptionalDocumentEffect({
      code: "registry-invalid",
      filePath: options.registryPath,
      label: "machine-local harness resource registry",
      schema: HarnessResourceRegistryDocument,
      shared: options.registryScope === "host-shared",
    })) ??
    new HarnessResourceRegistryDocument({
      leases: [],
      schemaVersion: RESOURCE_LEASE_SCHEMA_VERSION,
    })
  const localLease = yield* readOptionalDocumentEffect({
    code: "local-lease-invalid",
    filePath: options.localLeasePath,
    label: "private worktree resource lease",
    schema: HarnessWorktreeLeaseDocument,
    secureRootDirectory: options.repoRoot,
  })
  yield* validateLocalLeaseOwnershipEffect(localLease, options, {
    allowRegistryMigration: mode === "migrate" && options.registryScope === "host-shared",
    allowRelocatedWorktree: mode === "migrate",
  })

  if (mode === "migrate") {
    yield* validateRelocatedLocalLeaseEffect(localLease, registry.leases, options)
  }

  const liveLeases = yield* pruneStaleLeasesEffect(registry.leases)
  yield* validateLiveRegistryEffect(liveLeases, options.registryPath)

  return {
    liveLeases,
    localLease,
    registryLease: liveLeases.find((lease) => lease.repoRoot === options.repoRoot),
  }
})

const validateRelocatedLocalLeaseEffect = Effect.fn(
  "harness.resources.validateRelocatedLocalLease"
)(function* (
  localLease: HarnessWorktreeLeaseDocument | null,
  registryLeases: readonly HarnessResourceLease[],
  options: AcquireHarnessResourceLeaseOptions
) {
  const localRecord = localLease?.lease

  if (localRecord === undefined || localRecord.repoRoot === options.repoRoot) {
    return
  }

  const registeredRecords = registryLeases.filter(
    (candidate) => candidate.repoRoot === localRecord.repoRoot
  )
  const registeredRecord = registeredRecords[0]

  if (
    registeredRecords.length !== 1 ||
    registeredRecord === undefined ||
    !leasesEqual(localRecord, registeredRecord)
  ) {
    return yield* leaseFailure({
      code: "lease-ownership-conflict",
      filePath: options.localLeasePath,
      message: [
        "The relocated private worktree lease does not match its machine registry owner.",
        `Recorded worktree: ${localRecord.repoRoot}`,
        `Current worktree: ${options.repoRoot}`,
        "Refusing to migrate foreign or concurrently changed lease state.",
      ].join("\n"),
    })
  }

  const recordedRootExists = yield* Effect.tryPromise({
    try: async () => {
      try {
        await fs.lstat(localRecord.repoRoot)
        return true
      } catch (cause) {
        if (readErrorCode(cause) === "ENOENT") {
          return false
        }

        throw cause
      }
    },
    catch: (cause) =>
      new HarnessResourceLeaseError({
        cause,
        code: "lease-relocation-check-failed",
        filePath: localRecord.repoRoot,
        message: `Could not verify the recorded worktree was relocated: ${localRecord.repoRoot}`,
      }),
  })

  if (recordedRootExists) {
    return yield* leaseFailure({
      code: "local-lease-foreign-worktree",
      filePath: options.localLeasePath,
      message: [
        "The private resource lease belongs to another existing worktree.",
        `Recorded worktree: ${localRecord.repoRoot}`,
        `Current worktree: ${options.repoRoot}`,
        "Relocated lease migration requires the recorded worktree path to be absent.",
      ].join("\n"),
    })
  }

  yield* assertLeasePortsClosedForMigrationEffect(localRecord)
})

const writeResourceLeaseStateEffect = Effect.fn("harness.resources.writeLeaseState")(function* (
  options: AcquireHarnessResourceLeaseOptions,
  liveLeases: readonly HarnessResourceLease[],
  resolvedLease: HarnessResourceLease
) {
  yield* writeResourceRegistryEffect(options, liveLeases, resolvedLease)
  yield* writeLocalLeaseEffect(options, resolvedLease)

  return resolvedLease
})

const writeMigratedResourceLeaseStateEffect = Effect.fn(
  "harness.resources.writeMigratedLeaseState"
)(function* (
  options: AcquireHarnessResourceLeaseOptions,
  liveLeases: readonly HarnessResourceLease[],
  resolvedLease: HarnessResourceLease
) {
  const fileSystem = yield* HarnessFileSystem

  yield* fileSystem.removePrivateFile(options.localLeasePath, {
    operation: "Retiring prior private worktree resource lease",
    secureRootDirectory: options.repoRoot,
  })
  yield* writeResourceRegistryEffect(options, liveLeases, resolvedLease)
  yield* writeLocalLeaseEffect(options, resolvedLease)

  return resolvedLease
})

const writeResourceRegistryEffect = Effect.fn("harness.resources.writeLeaseRegistry")(function* (
  options: AcquireHarnessResourceLeaseOptions,
  liveLeases: readonly HarnessResourceLease[],
  resolvedLease: HarnessResourceLease
) {
  const nextLeases = [
    ...liveLeases.filter((lease) => lease.repoRoot !== options.repoRoot),
    resolvedLease,
  ].sort((left, right) => left.repoRoot.localeCompare(right.repoRoot))

  const contents = stringifyLeaseDocument(
    new HarnessResourceRegistryDocument({
      leases: nextLeases,
      schemaVersion: RESOURCE_LEASE_SCHEMA_VERSION,
    })
  )

  if (options.registryScope === "host-shared") {
    yield* writeHostSharedRegistryEffect(options.registryPath, contents)
    return
  }

  const fileSystem = yield* HarnessFileSystem
  yield* fileSystem.writePrivateTextAtomic(options.registryPath, contents, {
    operation: "Writing machine-local harness resource registry",
  })
})

const writeLocalLeaseEffect = Effect.fn("harness.resources.writeLocalLease")(function* (
  options: AcquireHarnessResourceLeaseOptions,
  resolvedLease: HarnessResourceLease
) {
  const fileSystem = yield* HarnessFileSystem

  yield* fileSystem.writePrivateTextAtomic(
    options.localLeasePath,
    stringifyLeaseDocument(
      new HarnessWorktreeLeaseDocument({
        lease: resolvedLease,
        registryPath: options.registryPath,
        schemaVersion: RESOURCE_LEASE_SCHEMA_VERSION,
      })
    ),
    {
      operation: "Writing private worktree resource lease",
      secureRootDirectory: options.repoRoot,
    }
  )
})

function readOptionalDocumentEffect<S extends Schema.Top>(options: {
  readonly code: string
  readonly filePath: string
  readonly label: string
  readonly schema: S
  readonly secureRootDirectory?: string
  readonly shared?: boolean
}) {
  return Effect.gen(function* () {
    const source =
      options.shared === true
        ? yield* readHostSharedRegistryEffect(options.filePath, options.label)
        : yield* readPrivateDocumentEffect(options)

    if (source === null) {
      return null
    }
    const input = yield* Effect.try({
      try: (): unknown => JSON.parse(source),
      catch: (cause) =>
        new HarnessResourceLeaseError({
          cause,
          code: options.code,
          filePath: options.filePath,
          message: `Could not parse ${options.label}: ${options.filePath}`,
        }),
    })

    return yield* Schema.decodeUnknownEffect(options.schema)(input).pipe(
      Effect.mapError(
        (cause) =>
          new HarnessResourceLeaseError({
            cause,
            code: options.code,
            filePath: options.filePath,
            message: `Invalid ${options.label}: ${options.filePath}: ${cause.message}`,
          })
      )
    )
  })
}

const readPrivateDocumentEffect = Effect.fn("harness.resources.readPrivateLeaseDocument")(
  function* (options: {
    readonly filePath: string
    readonly label: string
    readonly secureRootDirectory?: string
  }) {
    const fileSystem = yield* HarnessFileSystem

    if (!(yield* fileSystem.exists(options.filePath))) {
      return null
    }

    yield* fileSystem.repairPrivateFile(options.filePath, {
      operation: `Validating ${options.label} permissions`,
      secureRootDirectory: options.secureRootDirectory,
    })
    return yield* fileSystem.readText(options.filePath, {
      operation: `Reading ${options.label}`,
    })
  }
)

const readHostSharedRegistryEffect = Effect.fn("harness.resources.readHostSharedRegistry")(
  function* (filePath: string, label: string) {
    return yield* Effect.tryPromise({
      try: async () => {
        let stats: Awaited<ReturnType<typeof fs.lstat>>

        try {
          stats = await fs.lstat(filePath)
        } catch (cause) {
          if (readErrorCode(cause) === "ENOENT") {
            return null
          }

          throw cause
        }

        if (!stats.isFile() || stats.isSymbolicLink() || (stats.mode & 0o006) !== 0o006) {
          throw new Error(
            `Host-shared harness registry is not a writable regular file: ${filePath}`
          )
        }

        return await fs.readFile(filePath, "utf8")
      },
      catch: (cause) =>
        new HarnessResourceLeaseError({
          cause,
          code: "registry-invalid",
          filePath,
          message: `Could not read ${label}: ${filePath}`,
        }),
    })
  }
)

const writeHostSharedRegistryEffect = Effect.fn("harness.resources.writeHostSharedRegistry")(
  function* (filePath: string, contents: string) {
    return yield* Effect.tryPromise({
      try: async () => {
        const temporaryPath = `${filePath}.${randomUUID()}.tmp`

        try {
          await fs.writeFile(temporaryPath, contents, {
            flag: "wx",
            mode: 0o666,
          })
          await fs.chmod(temporaryPath, 0o666)
          await fs.rename(temporaryPath, filePath)
          await fs.chmod(filePath, 0o666)
        } catch (cause) {
          await removeHostSharedTemporaryFile(temporaryPath)
          throw cause
        }

        await removeHostSharedTemporaryFile(temporaryPath)
      },
      catch: (cause) =>
        new HarnessResourceLeaseError({
          cause,
          code: "registry-write-failed",
          filePath,
          message: `Could not write host-shared harness resource registry: ${filePath}`,
        }),
    })
  }
)

const pruneStaleLeasesEffect = Effect.fn("harness.resources.pruneStaleLeases")(function* (
  leases: readonly HarnessResourceLease[]
) {
  const fileSystem = yield* HarnessFileSystem
  const live: HarnessResourceLease[] = []

  for (const lease of leases) {
    const root = yield* Effect.tryPromise({
      try: async () => {
        try {
          return {
            stats: await fs.lstat(lease.repoRoot),
            status: "present" as const,
          }
        } catch (cause) {
          const code = readErrorCode(cause)

          if (code === "ENOENT") {
            return { status: "missing" as const }
          }

          if (code === "EACCES" || code === "EPERM") {
            return { status: "inaccessible" as const }
          }

          throw cause
        }
      },
      catch: (cause) =>
        new HarnessResourceLeaseError({
          cause,
          code: "registry-invalid",
          filePath: lease.repoRoot,
          message: `Could not inspect leased worktree root: ${lease.repoRoot}`,
        }),
    })

    if (root.status === "inaccessible") {
      live.push(lease)
      continue
    }

    if (root.status === "missing") {
      if ((yield* inspectLeasePortsEffect(lease)) !== null) {
        live.push(lease)
      }
      continue
    }

    const { stats } = root

    if (!stats.isDirectory() || stats.isSymbolicLink()) {
      return yield* leaseFailure({
        code: "registry-invalid",
        filePath: lease.repoRoot,
        message: `Leased worktree root is not a directory: ${lease.repoRoot}`,
      })
    }

    const canonicalRoot = yield* fileSystem.realPath(lease.repoRoot, {
      operation: `Validating leased worktree root ${lease.repoRoot}`,
    })

    if (canonicalRoot !== lease.repoRoot) {
      return yield* leaseFailure({
        code: "registry-invalid",
        filePath: lease.repoRoot,
        message: [
          "Machine-local resource registry contains a non-canonical worktree root.",
          `Recorded: ${lease.repoRoot}`,
          `Canonical: ${canonicalRoot}`,
        ].join("\n"),
      })
    }

    live.push(lease)
  }

  return live
})

const inspectLeasePortsEffect = Effect.fn("harness.resources.inspectLeasePorts")(function* (
  lease: HarnessResourceLease
) {
  const tcpPort = yield* HarnessTcpPort

  for (const key of HARNESS_LEASED_PORT_KEYS) {
    const port = lease.ports[key]

    if (port < 1) {
      continue
    }

    const status = yield* tcpPort.check({
      host: "127.0.0.1",
      port,
      timeoutMs: 100,
    })

    if (status.status !== "closed") {
      return {
        key,
        port,
        status: status.status,
      }
    }
  }

  return null
})

const assertLeasePortsClosedForMigrationEffect = Effect.fn(
  "harness.resources.assertLeasePortsClosedForMigration"
)(function* (lease: HarnessResourceLease) {
  const occupied = yield* inspectLeasePortsEffect(lease)

  if (occupied !== null) {
    return yield* leaseFailure({
      code: "lease-port-listening",
      filePath: lease.repoRoot,
      message: [
        `Cannot migrate resource lease while ${occupied.key} port ${occupied.port} is ${occupied.status}.`,
        [
          "Restore the prior HARNESS_WORKSPACE value or port ranges if changed, run `pnpm dev:cleanup`,",
          "stop any remaining process, then retry `pnpm harness resources migrate`.",
        ].join(" "),
      ].join("\n"),
    })
  }
})

function readErrorCode(error: unknown): unknown {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined
  }

  return error.code
}

async function removeHostSharedTemporaryFile(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath)
  } catch (cause) {
    if (readErrorCode(cause) !== "ENOENT") {
      throw cause
    }
  }
}

function leasesEqual(left: HarnessResourceLease, right: HarnessResourceLease): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}
