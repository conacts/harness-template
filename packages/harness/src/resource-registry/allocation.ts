import { randomUUID } from "node:crypto"
import path from "node:path"

import { Effect } from "effect"

import { HarnessTcpPort } from "../platform.js"
import { stableHashNumber } from "../workspace.js"
import {
  type AcquireHarnessResourceLeaseOptions,
  HARNESS_LEASED_PORT_KEYS,
  type HarnessLeasedPortKey,
  type HarnessResourceLease,
  HarnessResourceLeaseDocument,
  HarnessResourceLeaseError,
  type HarnessResourcePortRange,
  HarnessResourcePortsDocument,
  type HarnessResourcePorts,
  type HarnessWorktreeLeaseDocument,
  RESOURCE_LEASE_SCHEMA_VERSION,
  leaseFailure,
} from "./schema.js"

export function buildDeterministicPortCandidates(
  range: HarnessResourcePortRange,
  seed: string
): readonly number[] {
  validatePortRange(range, "candidate")
  const firstOffset = stableHashNumber(seed) % range.portRange

  return Array.from(
    { length: range.portRange },
    (_, index) => range.basePort + ((firstOffset + index) % range.portRange)
  )
}

export const resolveLeaseEffect = Effect.fn("harness.resources.resolveLease")(function* (input: {
  readonly liveLeases: readonly HarnessResourceLease[]
  readonly localLease: HarnessWorktreeLeaseDocument | null
  readonly options: AcquireHarnessResourceLeaseOptions
  readonly registryLease: HarnessResourceLease | undefined
}) {
  const { liveLeases, localLease, options, registryLease } = input
  const localRecord = localLease?.lease

  if (localRecord !== undefined && registryLease !== undefined) {
    if (!leasesEqual(localRecord, registryLease)) {
      return yield* leaseFailure({
        code: "lease-ownership-conflict",
        filePath: options.localLeasePath,
        message: [
          "The private worktree lease does not match its machine registry owner.",
          `Worktree: ${options.repoRoot}`,
          "Refusing to replace a foreign or concurrently changed lease.",
        ].join("\n"),
      })
    }

    yield* validateLeaseAgainstOptionsEffect(registryLease, options)
    return registryLease
  }

  if (localRecord !== undefined) {
    yield* validateLeaseAgainstOptionsEffect(localRecord, options)
    yield* assertWorkspaceSlugAvailableEffect(options, liveLeases)
    yield* assertPortsAvailableEffect(localRecord, liveLeases, options.registryPath)
    return localRecord
  }

  if (registryLease !== undefined) {
    yield* validateLeaseAgainstOptionsEffect(registryLease, options)
    return registryLease
  }

  return yield* allocateNewLeaseEffect(options, liveLeases)
})

export const allocateNewLeaseEffect = Effect.fn("harness.resources.allocateNewLease")(function* (
  options: AcquireHarnessResourceLeaseOptions,
  liveLeases: readonly HarnessResourceLease[]
) {
  yield* assertWorkspaceSlugAvailableEffect(options, liveLeases)
  const ports = yield* allocatePortsEffect(options, liveLeases)

  return new HarnessResourceLeaseDocument({
    leaseId: randomUUID(),
    ports,
    repoRoot: options.repoRoot,
    schemaVersion: RESOURCE_LEASE_SCHEMA_VERSION,
    workspaceSlug: options.workspaceSlug,
    workspaceSource: options.workspaceSource,
  })
})

export function leaseMatchesAcquisitionOptions(
  lease: HarnessResourceLease,
  options: AcquireHarnessResourceLeaseOptions
): boolean {
  return (
    lease.repoRoot === options.repoRoot &&
    lease.workspaceSlug === options.workspaceSlug &&
    lease.workspaceSource === options.workspaceSource &&
    HARNESS_LEASED_PORT_KEYS.every((key) =>
      portRangeContains(options.portRanges[key], lease.ports[key])
    )
  )
}

export const validateAcquireOptionsEffect = Effect.fn("harness.resources.validateLeaseOptions")(
  function* (options: AcquireHarnessResourceLeaseOptions) {
    if (!path.isAbsolute(options.repoRoot)) {
      return yield* leaseFailure({
        code: "repo-root-invalid",
        filePath: options.repoRoot,
        message: `Harness resource lease repo root must be absolute: ${options.repoRoot}`,
      })
    }

    if (options.workspaceSlug.length === 0) {
      return yield* leaseFailure({
        code: "workspace-slug-invalid",
        filePath: null,
        message: "Harness resource lease workspace slug must not be empty.",
      })
    }

    if (options.localLeasePath === options.registryPath) {
      return yield* leaseFailure({
        code: "lease-path-conflict",
        filePath: options.localLeasePath,
        message: "The worktree lease and machine registry must use different paths.",
      })
    }

    for (const key of HARNESS_LEASED_PORT_KEYS) {
      if (options.portSeeds[key].length === 0) {
        return yield* leaseFailure({
          code: "port-seed-invalid",
          filePath: null,
          message: `Harness resource port seed must not be empty for ${key}.`,
        })
      }

      yield* Effect.try({
        try: () => {
          validatePortRange(options.portRanges[key], key)
        },
        catch: (cause) =>
          new HarnessResourceLeaseError({
            cause,
            code: "port-range-invalid",
            filePath: null,
            message: `Harness resource port range is invalid for ${key}.`,
          }),
      })
    }
  }
)

export const validateLocalLeaseOwnershipEffect = Effect.fn(
  "harness.resources.validateLocalLeaseOwnership"
)(function* (
  localLease: HarnessWorktreeLeaseDocument | null,
  options: AcquireHarnessResourceLeaseOptions,
  validationOptions: {
    readonly allowRegistryMigration?: boolean
    readonly allowRelocatedWorktree?: boolean
  } = {}
) {
  if (localLease === null) {
    return
  }

  if (
    path.resolve(localLease.registryPath) !== options.registryPath &&
    validationOptions.allowRegistryMigration !== true
  ) {
    return yield* leaseFailure({
      code: "local-lease-foreign-registry",
      filePath: options.localLeasePath,
      message: [
        "The private worktree lease belongs to another machine registry.",
        `Expected: ${options.registryPath}`,
        `Found: ${localLease.registryPath}`,
      ].join("\n"),
    })
  }

  if (
    localLease.lease.repoRoot !== options.repoRoot &&
    validationOptions.allowRelocatedWorktree !== true
  ) {
    return yield* leaseFailure({
      code: "local-lease-foreign-worktree",
      filePath: options.localLeasePath,
      message: [
        "The private resource lease belongs to another worktree.",
        `Expected: ${options.repoRoot}`,
        `Found: ${localLease.lease.repoRoot}`,
      ].join("\n"),
    })
  }
})

export const validateLiveRegistryEffect = Effect.fn("harness.resources.validateLiveRegistry")(
  function* (leases: readonly HarnessResourceLease[], registryPath: string) {
    const repoRoots = new Set<string>()
    const leaseIds = new Set<string>()
    const workspaceSlugs = new Set<string>()
    const ports = new Set<number>()

    for (const lease of leases) {
      if (!path.isAbsolute(lease.repoRoot)) {
        return yield* invalidRegistryFailure(
          registryPath,
          `Lease repo root is not absolute: ${lease.repoRoot}`
        )
      }
      if (repoRoots.has(lease.repoRoot)) {
        return yield* invalidRegistryFailure(
          registryPath,
          `Duplicate worktree lease: ${lease.repoRoot}`
        )
      }
      if (leaseIds.has(lease.leaseId)) {
        return yield* invalidRegistryFailure(
          registryPath,
          `Duplicate resource lease id: ${lease.leaseId}`
        )
      }
      if (workspaceSlugs.has(lease.workspaceSlug)) {
        return yield* invalidRegistryFailure(
          registryPath,
          `Duplicate workspace slug lease: ${lease.workspaceSlug}`
        )
      }

      repoRoots.add(lease.repoRoot)
      leaseIds.add(lease.leaseId)
      workspaceSlugs.add(lease.workspaceSlug)

      for (const port of leasedPortValues(lease.ports)) {
        if (ports.has(port)) {
          return yield* invalidRegistryFailure(registryPath, `Duplicate leased TCP port: ${port}`)
        }
        ports.add(port)
      }
    }
  }
)

const validateLeaseAgainstOptionsEffect = Effect.fn(
  "harness.resources.validateLeaseAgainstOptions"
)(function* (lease: HarnessResourceLease, options: AcquireHarnessResourceLeaseOptions) {
  if (!leaseMatchesWorkspaceIdentity(lease, options)) {
    return yield* leaseFailure({
      code: "workspace-identity-changed",
      filePath: options.localLeasePath,
      message: [
        "The requested workspace identity differs from the durable resource lease.",
        `Leased: ${lease.workspaceSlug} (${lease.workspaceSource})`,
        `Requested: ${options.workspaceSlug} (${options.workspaceSource})`,
        "Run `pnpm harness resources migrate` to deliberately replace this worktree lease.",
      ].join("\n"),
    })
  }

  for (const key of HARNESS_LEASED_PORT_KEYS) {
    if (!portRangeContains(options.portRanges[key], lease.ports[key])) {
      return yield* leaseFailure({
        code: "lease-port-range-changed",
        filePath: options.localLeasePath,
        message: [
          `The leased ${key} port ${lease.ports[key]} is outside the current configured range.`,
          "Run `pnpm harness resources migrate` to deliberately replace this worktree lease.",
        ].join("\n"),
      })
    }
  }
})

function leaseMatchesWorkspaceIdentity(
  lease: HarnessResourceLease,
  options: AcquireHarnessResourceLeaseOptions
): boolean {
  return (
    lease.workspaceSlug === options.workspaceSlug &&
    lease.workspaceSource === options.workspaceSource
  )
}

const assertWorkspaceSlugAvailableEffect = Effect.fn(
  "harness.resources.assertWorkspaceSlugAvailable"
)(function* (options: AcquireHarnessResourceLeaseOptions, leases: readonly HarnessResourceLease[]) {
  const owner = leases.find(
    (lease) => lease.workspaceSlug === options.workspaceSlug && lease.repoRoot !== options.repoRoot
  )

  if (owner !== undefined) {
    return yield* leaseFailure({
      code: "workspace-slug-collision",
      filePath: options.registryPath,
      message: [
        `Workspace slug "${options.workspaceSlug}" is already leased by another live worktree.`,
        `Owner: ${owner.repoRoot}`,
        `Requested: ${options.repoRoot}`,
        "Choose a unique HARNESS_WORKSPACE override or retire the prior checkout.",
      ].join("\n"),
    })
  }
})

const allocatePortsEffect = Effect.fn("harness.resources.allocatePorts")(function* (
  options: AcquireHarnessResourceLeaseOptions,
  liveLeases: readonly HarnessResourceLease[]
) {
  const tcpPort = yield* HarnessTcpPort
  const claimedPorts = new Set(liveLeases.flatMap((lease) => leasedPortValues(lease.ports)))
  const allocated = new Map<HarnessLeasedPortKey, number>()

  for (const key of HARNESS_LEASED_PORT_KEYS) {
    const candidates = buildDeterministicPortCandidates(
      options.portRanges[key],
      options.portSeeds[key]
    )
    let selected: number | undefined

    for (const candidate of candidates) {
      if (claimedPorts.has(candidate) || mapHasValue(allocated, candidate)) {
        continue
      }

      const status = yield* tcpPort.check({
        host: "127.0.0.1",
        port: candidate,
        timeoutMs: 100,
      })

      if (status.status === "closed") {
        selected = candidate
        break
      }
    }

    if (selected === undefined) {
      return yield* leaseFailure({
        code: "port-range-exhausted",
        filePath: options.registryPath,
        message: `No unclaimed ${key} port remains in the configured range.`,
      })
    }

    allocated.set(key, selected)
  }

  return new HarnessResourcePortsDocument({
    api: readAllocatedPort(allocated, "api"),
    app: readAllocatedPort(allocated, "app"),
    email: readAllocatedPort(allocated, "email"),
    portlessProxy: readAllocatedPort(allocated, "portlessProxy"),
    studio: readAllocatedPort(allocated, "studio"),
    studioBridge: readAllocatedPort(allocated, "studioBridge"),
    web: readAllocatedPort(allocated, "web"),
  })
})

const assertPortsAvailableEffect = Effect.fn("harness.resources.assertPortsAvailable")(function* (
  lease: HarnessResourceLease,
  liveLeases: readonly HarnessResourceLease[],
  registryPath: string
) {
  const otherPorts = new Set(
    liveLeases
      .filter((candidate) => candidate.repoRoot !== lease.repoRoot)
      .flatMap((candidate) => leasedPortValues(candidate.ports))
  )
  const conflict = leasedPortValues(lease.ports).find((port) => otherPorts.has(port))

  if (conflict !== undefined) {
    return yield* leaseFailure({
      code: "local-lease-port-conflict",
      filePath: registryPath,
      message: `Private worktree lease port ${conflict} is owned by another live worktree.`,
    })
  }
})

function validatePortRange(range: HarnessResourcePortRange, key: string): void {
  if (!Number.isInteger(range.basePort) || range.basePort < 1) {
    throw new Error(`${key} basePort must be a positive integer.`)
  }
  if (!Number.isInteger(range.portRange) || range.portRange < 1) {
    throw new Error(`${key} portRange must be a positive integer.`)
  }
  if (range.basePort + range.portRange - 1 > 65_535) {
    throw new Error(`${key} port range exceeds the maximum TCP port.`)
  }
}

function portRangeContains(range: HarnessResourcePortRange, port: number): boolean {
  return port >= range.basePort && port < range.basePort + range.portRange
}

function leasedPortValues(ports: HarnessResourcePorts): number[] {
  return HARNESS_LEASED_PORT_KEYS.map((key) => ports[key]).filter((port) => port > 0)
}

function mapHasValue<Key, Value>(map: ReadonlyMap<Key, Value>, expected: Value): boolean {
  return [...map.values()].some((value) => value === expected)
}

function readAllocatedPort(
  allocated: ReadonlyMap<HarnessLeasedPortKey, number>,
  key: HarnessLeasedPortKey
): number {
  const port = allocated.get(key)

  if (port === undefined) {
    throw new Error(`Harness resource port was not allocated: ${key}`)
  }

  return port
}

function leasesEqual(left: HarnessResourceLease, right: HarnessResourceLease): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function invalidRegistryFailure(
  filePath: string,
  detail: string
): Effect.Effect<never, HarnessResourceLeaseError> {
  return leaseFailure({
    code: "registry-invalid",
    filePath,
    message: `Machine-local harness resource registry is invalid: ${detail}`,
  })
}
