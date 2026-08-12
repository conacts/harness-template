import fs from "node:fs"
import net from "node:net"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  acquireHarnessResourceLeaseEffect,
  buildDeterministicPortCandidates,
  HARNESS_LEASED_PORT_KEYS,
  HarnessResourceLeaseError,
  migrateHarnessResourceLeaseEffect,
  resolveDefaultHarnessResourceRegistryPath,
  type AcquireHarnessResourceLeaseOptions,
  type HarnessResourcePortRanges,
  type HarnessResourcePortSeeds,
} from "./resource-registry/index.js"
import { acquireRegistryLockEffect, releaseRegistryLockEffect } from "./resource-registry/lock.js"
import { buildStablePort } from "./resources.js"

const TEST_PORT_RANGES: HarnessResourcePortRanges = {
  api: { basePort: 41_000, portRange: 8 },
  app: { basePort: 42_000, portRange: 8 },
  web: { basePort: 43_000, portRange: 8 },
  email: { basePort: 44_000, portRange: 8 },
  portlessProxy: { basePort: 47_000, portRange: 8 },
  studio: { basePort: 45_000, portRange: 8 },
  studioBridge: { basePort: 46_000, portRange: 8 },
}

const TEST_PORT_SEEDS: HarnessResourcePortSeeds = {
  api: "api.test",
  app: "app.test",
  email: "email.test",
  portlessProxy: "portless-proxy.test",
  studio: "studio.test",
  studioBridge: "studio.test:drizzle-bridge",
  web: "web.test",
}

type ResourceRegistryFixture = {
  readonly registryPath: string
  readonly root: string
}

describe("buildDeterministicPortCandidates", () => {
  it("starts with the legacy stable port and probes the complete range deterministically", () => {
    const range = { basePort: 41_000, portRange: 8 }
    const seed = "api.agent-one"
    const candidates = buildDeterministicPortCandidates(range, seed)

    assert.strictEqual(
      candidates[0],
      buildStablePort({
        ...range,
        seed,
      })
    )
    assert.lengthOf(candidates, range.portRange)
    assert.strictEqual(new Set(candidates).size, range.portRange)
    assert.deepStrictEqual(candidates, buildDeterministicPortCandidates(range, seed))
  })
})

describe("resolveDefaultHarnessResourceRegistryPath", () => {
  it("uses a host-shared runtime location instead of an OS-user home directory", () => {
    const registryPath = resolveDefaultHarnessResourceRegistryPath()

    assert.notStrictEqual(path.dirname(registryPath), path.join(os.homedir(), ".harness"))
    assert.include(registryPath, "harness")
  })
})

describe("acquireRegistryLockEffect", () => {
  it.effect("reclaims a stale malformed owner published by an interrupted writer", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const lockPath = `${fixture.registryPath}.lock`
      const ownerPath = path.join(lockPath, "owner.json")
      const oldDate = new Date(Date.now() - 5_000)

      yield* Effect.sync(() => {
        fs.mkdirSync(lockPath, { mode: 0o700, recursive: true })
        fs.writeFileSync(ownerPath, '{"pid":', { mode: 0o600 })
        fs.utimesSync(lockPath, oldDate, oldDate)
      })

      const lock = yield* acquireRegistryLockEffect({
        lockPath,
        timeoutMs: 250,
      })
      const owner: unknown = JSON.parse(fs.readFileSync(lock.ownerPath, "utf8"))

      if (typeof owner !== "object" || owner === null) {
        throw new Error("Expected the acquired lock owner to be an object.")
      }
      assert.strictEqual("pid" in owner ? owner.pid : null, process.pid)
      assert.isString("processInstanceId" in owner ? owner.processInstanceId : null)
      assert.strictEqual("token" in owner ? owner.token : null, lock.token)
      assert.strictEqual(path.basename(lock.ownerPath), `owner.${lock.token}.json`)

      yield* releaseRegistryLockEffect(lock)
      assert.isFalse(fs.existsSync(lockPath))
    })
  )

  it.effect("reclaims a dead token-addressed owner", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const lockPath = `${fixture.registryPath}.lock`
      const abandonedToken = "abandoned-owner"
      const abandonedOwnerPath = path.join(lockPath, `owner.${abandonedToken}.json`)

      yield* Effect.sync(() => {
        fs.mkdirSync(lockPath, { mode: 0o700, recursive: true })
        fs.writeFileSync(
          abandonedOwnerPath,
          `${JSON.stringify({ pid: 999_999, token: abandonedToken })}\n`,
          { mode: 0o600 }
        )
      })

      const lock = yield* acquireRegistryLockEffect({
        lockPath,
        timeoutMs: 250,
      })

      assert.isFalse(fs.existsSync(abandonedOwnerPath))
      assert.isTrue(fs.existsSync(lock.ownerPath))

      yield* releaseRegistryLockEffect(lock)
      assert.isFalse(fs.existsSync(lockPath))
    })
  )

  it.effect("acquires conservatively when process start metadata is unavailable", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const lockPath = `${fixture.registryPath}.lock`
      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(lockPath), { recursive: true })
      })
      const lock = yield* acquireRegistryLockEffect({
        lockPath,
        resolveProcessInstanceId: async () => null,
        timeoutMs: 250,
      })
      const owner: unknown = JSON.parse(fs.readFileSync(lock.ownerPath, "utf8"))

      assert.deepStrictEqual(owner, {
        pid: process.pid,
        processInstanceId: null,
        token: lock.token,
      })

      yield* releaseRegistryLockEffect(lock)
      assert.isFalse(fs.existsSync(lockPath))
    })
  )

  it.effect("reclaims a stale owner after its PID is reused", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const lockPath = `${fixture.registryPath}.lock`
      const staleToken = "stale-process-instance"
      const staleOwnerPath = path.join(lockPath, `owner.${staleToken}.json`)

      yield* Effect.sync(() => {
        fs.mkdirSync(lockPath, { mode: 0o700, recursive: true })
        fs.writeFileSync(
          staleOwnerPath,
          `${JSON.stringify({
            pid: process.pid,
            processInstanceId: "different-process-instance",
            token: staleToken,
          })}\n`,
          { mode: 0o600 }
        )
      })

      const lock = yield* acquireRegistryLockEffect({
        lockPath,
        timeoutMs: 250,
      })

      assert.isFalse(fs.existsSync(staleOwnerPath))
      assert.isTrue(fs.existsSync(lock.ownerPath))

      yield* releaseRegistryLockEffect(lock)
      assert.isFalse(fs.existsSync(lockPath))
    })
  )

  it.effect("preserves a successor lock when dead-owner reclamation is delayed", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const lockPath = `${fixture.registryPath}.lock`
      const abandonedOwnerPath = path.join(lockPath, "owner.json")
      const successorToken = "successor-owner"
      const successorOwnerPath = path.join(lockPath, `owner.${successorToken}.json`)

      yield* Effect.sync(() => {
        fs.mkdirSync(lockPath, { mode: 0o700, recursive: true })
        fs.writeFileSync(
          abandonedOwnerPath,
          `${JSON.stringify({ pid: 999_999, token: "abandoned-owner" })}\n`,
          { mode: 0o600 }
        )
      })

      const error = yield* Effect.flip(
        acquireRegistryLockEffect({
          beforeAbandonedOwnerRemoval: () => {
            fs.unlinkSync(abandonedOwnerPath)
            fs.rmdirSync(lockPath)
            fs.mkdirSync(lockPath, { mode: 0o700 })
            fs.writeFileSync(
              successorOwnerPath,
              `${JSON.stringify({ pid: process.pid, token: successorToken })}\n`,
              { mode: 0o600 }
            )
          },
          lockPath,
          timeoutMs: 100,
        })
      )

      assert.strictEqual(error.code, "registry-lock-timeout")
      assert.isTrue(fs.existsSync(lockPath))
      assert.deepStrictEqual(JSON.parse(fs.readFileSync(successorOwnerPath, "utf8")), {
        pid: process.pid,
        token: successorToken,
      })
    })
  )

  it.effect("preserves a live owner published before stale ownerless removal", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const lockPath = `${fixture.registryPath}.lock`
      const ownerPath = path.join(lockPath, "owner.json")
      const oldDate = new Date(Date.now() - 5_000)
      let ownerPublished = false

      yield* Effect.sync(() => {
        fs.mkdirSync(lockPath, { mode: 0o700, recursive: true })
        fs.utimesSync(lockPath, oldDate, oldDate)
      })

      const error = yield* Effect.flip(
        acquireRegistryLockEffect({
          beforeOwnerlessRemoval: () => {
            if (ownerPublished) {
              return
            }

            fs.writeFileSync(
              ownerPath,
              `${JSON.stringify({ pid: process.pid, token: "live-owner" })}\n`,
              { flag: "wx", mode: 0o600 }
            )
            ownerPublished = true
          },
          lockPath,
          timeoutMs: 100,
        })
      )

      assert.strictEqual(error.code, "registry-lock-timeout")
      assert.isTrue(fs.existsSync(lockPath))
      assert.deepStrictEqual(JSON.parse(fs.readFileSync(ownerPath, "utf8")), {
        pid: process.pid,
        token: "live-owner",
      })
    })
  )
})

describe("acquireHarnessResourceLeaseEffect", () => {
  it.effect("uses configured service names for uncontended preferred ports", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "custom-service/project")
      const apiSeed = "backend.custom-service"
      const lease = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, repoRoot, "custom-service", {
          portSeeds: {
            ...TEST_PORT_SEEDS,
            api: apiSeed,
          },
        })
      )

      assert.strictEqual(
        lease.ports.api,
        buildStablePort({
          ...TEST_PORT_RANGES.api,
          seed: apiSeed,
        })
      )
    })
  )

  it.effect("atomically assigns distinct ports to concurrent live worktrees", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const firstRoot = createWorktree(fixture, "parents/one/project")
      const secondRoot = createWorktree(fixture, "parents/two/project")
      const [first, second] = yield* Effect.all(
        [
          acquireHarnessResourceLeaseEffect(makeAcquireOptions(fixture, firstRoot, "project-one")),
          acquireHarnessResourceLeaseEffect(makeAcquireOptions(fixture, secondRoot, "project-two")),
        ],
        { concurrency: "unbounded" }
      )

      for (const key of HARNESS_LEASED_PORT_KEYS) {
        assert.notStrictEqual(first.ports[key], second.ports[key])
      }
      assert.isTrue(fs.existsSync(localLeasePath(firstRoot)))
      assert.isTrue(fs.existsSync(localLeasePath(secondRoot)))
      assert.strictEqual(fs.statSync(fixture.registryPath).mode & 0o777, 0o600)
      assert.strictEqual(fs.statSync(localLeasePath(firstRoot)).mode & 0o777, 0o600)
    })
  )

  it.effect("uses a host-shared registry transaction for ports across OS accounts", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const firstRoot = createWorktree(fixture, "accounts/alice/project")
      const secondRoot = createWorktree(fixture, "accounts/bob/project")
      const [first, second] = yield* Effect.all(
        [
          acquireHarnessResourceLeaseEffect(
            makeAcquireOptions(fixture, firstRoot, "shared-agent-alice", {
              registryScope: "host-shared",
            })
          ),
          acquireHarnessResourceLeaseEffect(
            makeAcquireOptions(fixture, secondRoot, "shared-agent-bob", {
              registryScope: "host-shared",
            })
          ),
        ],
        { concurrency: "unbounded" }
      )

      for (const key of HARNESS_LEASED_PORT_KEYS) {
        assert.notStrictEqual(first.ports[key], second.ports[key])
      }
      assert.strictEqual(fs.statSync(fixture.registryPath).mode & 0o777, 0o666)
      assert.strictEqual(fs.statSync(path.dirname(fixture.registryPath)).mode & 0o777, 0o777)
    })
  )

  it.effect("retains inaccessible foreign worktree leases in host-shared registries", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const foreignParent = path.join(fixture.root, "foreign-home")
      const foreignRoot = path.join(foreignParent, "project")
      const currentRoot = createWorktree(fixture, "current-project")

      fs.mkdirSync(foreignRoot, { recursive: true })

      const foreignLease = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, foreignRoot, "foreign-project", {
          registryScope: "host-shared",
        })
      )

      const currentLease = yield* Effect.gen(function* () {
        yield* Effect.sync(() => {
          fs.chmodSync(foreignParent, 0o000)
          let error: unknown

          try {
            fs.lstatSync(foreignRoot)
          } catch (cause) {
            error = cause
          }

          assert.isTrue(
            typeof error === "object" && error !== null && "code" in error
              ? error.code === "EACCES"
              : false
          )
        })

        return yield* acquireHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, currentRoot, "current-project", {
            registryScope: "host-shared",
          })
        )
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            fs.chmodSync(foreignParent, 0o700)
          })
        )
      )

      for (const key of HARNESS_LEASED_PORT_KEYS) {
        assert.notStrictEqual(currentLease.ports[key], foreignLease.ports[key])
      }
      assert.deepStrictEqual(
        readRegistryLeases(fixture.registryPath)
          .map((lease) => lease.repoRoot)
          .sort(),
        [fs.realpathSync(foreignRoot), fs.realpathSync(currentRoot)].sort()
      )
    })
  )

  it.effect("migrates a private registry lease into the host-shared registry", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "migration/host-shared-project")
      const privateOptions = makeAcquireOptions(fixture, repoRoot, "host-shared-project")
      const privateLease = yield* acquireHarnessResourceLeaseEffect(privateOptions)
      const hostRegistryPath = path.join(fixture.root, "host", "resource-leases.json")
      const hostOptions = {
        ...privateOptions,
        registryPath: hostRegistryPath,
        registryScope: "host-shared" as const,
      }

      const normalError = yield* Effect.flip(acquireHarnessResourceLeaseEffect(hostOptions))
      const migration = yield* migrateHarnessResourceLeaseEffect(hostOptions)
      const localLeaseSource = fs.readFileSync(localLeasePath(repoRoot), "utf8")

      assert.instanceOf(normalError, HarnessResourceLeaseError)
      assert.strictEqual(normalError.code, "local-lease-foreign-registry")
      assert.isFalse(migration.changed)
      assert.deepStrictEqual(migration.lease, privateLease)
      assert.strictEqual(readRegistryLeases(hostRegistryPath)[0]?.leaseId, privateLease.leaseId)
      assert.strictEqual(fs.statSync(hostRegistryPath).mode & 0o777, 0o666)
      assert.include(localLeaseSource, `"registryPath": "${hostRegistryPath}"`)
      assert.include(localLeaseSource, `"leaseId": "${privateLease.leaseId}"`)
    })
  )

  it.effect("returns one idempotent lease for repeated and concurrent setup", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "idempotent/project")
      const options = makeAcquireOptions(fixture, repoRoot, "idempotent-project")
      const [first, second] = yield* Effect.all(
        [acquireHarnessResourceLeaseEffect(options), acquireHarnessResourceLeaseEffect(options)],
        { concurrency: "unbounded" }
      )
      const third = yield* acquireHarnessResourceLeaseEffect(options)

      assert.deepStrictEqual(second, first)
      assert.deepStrictEqual(third, first)
      assert.lengthOf(readRegistryLeases(fixture.registryPath), 1)
    })
  )

  it.effect(
    "requires deliberate migration for identity changes and makes migration idempotent",
    () =>
      Effect.gen(function* () {
        const fixture = yield* makeResourceRegistryFixture
        const repoRoot = createWorktree(fixture, "migration/project")
        const originalOptions = makeAcquireOptions(fixture, repoRoot, "before", {
          workspaceSource: "explicit",
        })
        const original = yield* acquireHarnessResourceLeaseEffect(originalOptions)
        const migratedOptions = makeAcquireOptions(fixture, repoRoot, "after", {
          workspaceSource: "explicit",
        })
        const normalError = yield* Effect.flip(acquireHarnessResourceLeaseEffect(migratedOptions))
        const migration = yield* migrateHarnessResourceLeaseEffect(migratedOptions)
        const repeated = yield* migrateHarnessResourceLeaseEffect(migratedOptions)
        const acquired = yield* acquireHarnessResourceLeaseEffect(migratedOptions)

        if (!(normalError instanceof HarnessResourceLeaseError)) {
          throw new Error(`Expected HarnessResourceLeaseError, received ${normalError._tag}`)
        }
        assert.strictEqual(normalError.code, "workspace-identity-changed")
        assert.isTrue(migration.changed)
        assert.strictEqual(migration.previousLeaseId, original.leaseId)
        assert.strictEqual(migration.lease.workspaceSlug, "after")
        assert.notStrictEqual(migration.lease.leaseId, original.leaseId)
        assert.isFalse(repeated.changed)
        assert.deepStrictEqual(repeated.lease, migration.lease)
        assert.deepStrictEqual(acquired, migration.lease)
        assert.lengthOf(readRegistryLeases(fixture.registryPath), 1)
      })
  )

  it.effect("migrates a matching private lease after its checkout is relocated", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const originalRoot = createWorktree(fixture, "relocated-original/project")
      const options = makeAcquireOptions(fixture, originalRoot, "relocated-project")
      const original = yield* acquireHarnessResourceLeaseEffect(options)
      const relocatedRoot = path.join(fixture.root, "worktrees", "relocated-destination", "project")

      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(relocatedRoot), { recursive: true })
        fs.renameSync(originalRoot, relocatedRoot)
      })

      const relocatedOptions = makeAcquireOptions(fixture, relocatedRoot, "relocated-project")
      const acquireError = yield* Effect.flip(acquireHarnessResourceLeaseEffect(relocatedOptions))
      const migration = yield* migrateHarnessResourceLeaseEffect(relocatedOptions)
      const acquired = yield* acquireHarnessResourceLeaseEffect(relocatedOptions)

      assert.instanceOf(acquireError, HarnessResourceLeaseError)
      assert.strictEqual(acquireError.code, "local-lease-foreign-worktree")
      assert.isTrue(migration.changed)
      assert.strictEqual(migration.previousLeaseId, original.leaseId)
      assert.strictEqual(migration.lease.repoRoot, fs.realpathSync(relocatedRoot))
      assert.notStrictEqual(migration.lease.leaseId, original.leaseId)
      assert.deepStrictEqual(migration.lease.ports, original.ports)
      assert.deepStrictEqual(acquired, migration.lease)
      assert.deepStrictEqual(
        readRegistryLeases(fixture.registryPath).map((lease) => lease.repoRoot),
        [fs.realpathSync(relocatedRoot)]
      )
    })
  )

  it.effect("refuses relocated migration when the registry owner no longer matches", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const originalRoot = createWorktree(fixture, "relocated-mismatch-original/project")
      const original = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, originalRoot, "relocated-mismatch")
      )
      const relocatedRoot = path.join(
        fixture.root,
        "worktrees",
        "relocated-mismatch-destination",
        "project"
      )

      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(relocatedRoot), { recursive: true })
        fs.renameSync(originalRoot, relocatedRoot)
        const registry = fs.readFileSync(fixture.registryPath, "utf8")
        fs.writeFileSync(
          fixture.registryPath,
          registry.replace(original.leaseId, `${original.leaseId}-changed`),
          { mode: 0o600 }
        )
      })

      const error = yield* Effect.flip(
        migrateHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, relocatedRoot, "relocated-mismatch")
        )
      )

      assert.instanceOf(error, HarnessResourceLeaseError)
      assert.strictEqual(error.code, "lease-ownership-conflict")
    })
  )

  it.effect("refuses relocated migration while an incumbent port is listening", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const originalRoot = createWorktree(fixture, "relocated-listening-original/project")
      const original = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, originalRoot, "relocated-listening")
      )
      yield* listenOnPort(original.ports.api)
      const relocatedRoot = path.join(
        fixture.root,
        "worktrees",
        "relocated-listening-destination",
        "project"
      )

      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(relocatedRoot), { recursive: true })
        fs.renameSync(originalRoot, relocatedRoot)
      })

      const error = yield* Effect.flip(
        migrateHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, relocatedRoot, "relocated-listening")
        )
      )

      assert.instanceOf(error, HarnessResourceLeaseError)
      assert.strictEqual(error.code, "lease-port-listening")
      assert.deepStrictEqual(
        readRegistryLeases(fixture.registryPath).map((lease) => lease.repoRoot),
        [original.repoRoot]
      )
    })
  )

  it.effect("migrates ports only through the explicit lock-protected operator path", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "range-migration/project")
      const originalOptions = makeAcquireOptions(fixture, repoRoot, "range-migration")
      const original = yield* acquireHarnessResourceLeaseEffect(originalOptions)
      const nextRanges: HarnessResourcePortRanges = {
        api: { basePort: 51_000, portRange: 4 },
        app: { basePort: 52_000, portRange: 4 },
        email: { basePort: 53_000, portRange: 4 },
        portlessProxy: { basePort: 57_000, portRange: 4 },
        studio: { basePort: 54_000, portRange: 4 },
        studioBridge: { basePort: 55_000, portRange: 4 },
        web: { basePort: 56_000, portRange: 4 },
      }
      const migratedOptions = makeAcquireOptions(fixture, repoRoot, "range-migration", {
        portRanges: nextRanges,
      })
      const normalError = yield* Effect.flip(acquireHarnessResourceLeaseEffect(migratedOptions))
      const migration = yield* migrateHarnessResourceLeaseEffect(migratedOptions)

      if (!(normalError instanceof HarnessResourceLeaseError)) {
        throw new Error(`Expected HarnessResourceLeaseError, received ${normalError._tag}`)
      }
      assert.strictEqual(normalError.code, "lease-port-range-changed")
      assert.isTrue(migration.changed)
      assert.strictEqual(migration.previousLeaseId, original.leaseId)
      for (const key of HARNESS_LEASED_PORT_KEYS) {
        assert.isAtLeast(migration.lease.ports[key], nextRanges[key].basePort)
        assert.isBelow(
          migration.lease.ports[key],
          nextRanges[key].basePort + nextRanges[key].portRange
        )
      }
    })
  )

  it.effect("migrates a pre-proxy lease instead of sharing a global Portless proxy", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "portless-proxy-migration/project")
      const options = makeAcquireOptions(fixture, repoRoot, "portless-proxy-migration")

      yield* acquireHarnessResourceLeaseEffect(options)
      yield* Effect.sync(() => {
        const registry: unknown = JSON.parse(fs.readFileSync(fixture.registryPath, "utf8"))
        const localLease: unknown = JSON.parse(fs.readFileSync(options.localLeasePath, "utf8"))

        if (!isLegacyRegistryDocument(registry) || !isLegacyLocalLeaseDocument(localLease)) {
          throw new Error("Expected acquired resource lease documents.")
        }

        const registryLease = registry.leases[0]

        if (registryLease === undefined) {
          throw new Error("Expected the resource registry to contain the acquired lease.")
        }

        delete registryLease.ports.portlessProxy
        delete localLease.lease.ports.portlessProxy
        fs.writeFileSync(fixture.registryPath, `${JSON.stringify(registry)}\n`, { mode: 0o600 })
        fs.writeFileSync(options.localLeasePath, `${JSON.stringify(localLease)}\n`, { mode: 0o600 })
      })

      const normalError = yield* Effect.flip(acquireHarnessResourceLeaseEffect(options))
      const migration = yield* migrateHarnessResourceLeaseEffect(options)

      assert.instanceOf(normalError, HarnessResourceLeaseError)
      assert.strictEqual(normalError.code, "lease-port-range-changed")
      assert.isTrue(migration.changed)
      assert.isAtLeast(migration.lease.ports.portlessProxy, TEST_PORT_RANGES.portlessProxy.basePort)
      assert.isBelow(
        migration.lease.ports.portlessProxy,
        TEST_PORT_RANGES.portlessProxy.basePort + TEST_PORT_RANGES.portlessProxy.portRange
      )
    })
  )

  it.effect("refuses migration into another live worktree's explicit identity", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const ownerRoot = createWorktree(fixture, "migration-owner/project")
      const contenderRoot = createWorktree(fixture, "migration-contender/project")

      yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, ownerRoot, "shared", {
          workspaceSource: "explicit",
        })
      )
      const contenderOptions = makeAcquireOptions(fixture, contenderRoot, "contender", {
        workspaceSource: "explicit",
      })
      const contender = yield* acquireHarnessResourceLeaseEffect(contenderOptions)
      const error = yield* Effect.flip(
        migrateHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, contenderRoot, "shared", {
            workspaceSource: "explicit",
          })
        )
      )
      const unchanged = yield* acquireHarnessResourceLeaseEffect(contenderOptions)

      if (!(error instanceof HarnessResourceLeaseError)) {
        throw new Error(`Expected HarnessResourceLeaseError, received ${error._tag}`)
      }
      assert.strictEqual(error.code, "workspace-slug-collision")
      assert.deepStrictEqual(unchanged, contender)
      assert.lengthOf(readRegistryLeases(fixture.registryPath), 2)
    })
  )

  it.effect("re-registers the exact private worktree lease after machine registry loss", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "durable/project")
      const options = makeAcquireOptions(fixture, repoRoot, "durable-project")
      const first = yield* acquireHarnessResourceLeaseEffect(options)

      yield* Effect.sync(() => {
        fs.rmSync(fixture.registryPath)
      })

      const restored = yield* acquireHarnessResourceLeaseEffect(options)

      assert.deepStrictEqual(restored, first)
      assert.lengthOf(readRegistryLeases(fixture.registryPath), 1)
    })
  )

  it.effect(
    "recovers the private pointer after initial acquisition stops after registry write",
    () =>
      Effect.gen(function* () {
        const fixture = yield* makeResourceRegistryFixture
        const repoRoot = createWorktree(fixture, "initial-interruption/project")
        const options = makeAcquireOptions(fixture, repoRoot, "initial-interruption")
        const acquired = yield* acquireHarnessResourceLeaseEffect(options)

        yield* Effect.sync(() => {
          fs.rmSync(localLeasePath(repoRoot))
        })

        const recovered = yield* acquireHarnessResourceLeaseEffect(options)

        assert.deepStrictEqual(recovered, acquired)
        assert.isTrue(fs.existsSync(localLeasePath(repoRoot)))
      })
  )

  it.effect("recovers migration interrupted before registry replacement", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "migration-before-registry/project")

      yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, repoRoot, "before", {
          workspaceSource: "explicit",
        })
      )
      yield* Effect.sync(() => {
        fs.rmSync(localLeasePath(repoRoot))
      })

      const nextOptions = makeAcquireOptions(fixture, repoRoot, "after", {
        workspaceSource: "explicit",
      })
      const migration = yield* migrateHarnessResourceLeaseEffect(nextOptions)
      const recovered = yield* acquireHarnessResourceLeaseEffect(nextOptions)

      assert.isTrue(migration.changed)
      assert.deepStrictEqual(recovered, migration.lease)
      assert.isTrue(fs.existsSync(localLeasePath(repoRoot)))
    })
  )

  it.effect("recovers migration interrupted after registry replacement", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "migration-after-registry/project")

      yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, repoRoot, "before", {
          workspaceSource: "explicit",
        })
      )
      const nextOptions = makeAcquireOptions(fixture, repoRoot, "after", {
        workspaceSource: "explicit",
      })
      const migration = yield* migrateHarnessResourceLeaseEffect(nextOptions)

      yield* Effect.sync(() => {
        fs.rmSync(localLeasePath(repoRoot))
      })

      const recovered = yield* acquireHarnessResourceLeaseEffect(nextOptions)

      assert.deepStrictEqual(recovered, migration.lease)
      assert.isTrue(fs.existsSync(localLeasePath(repoRoot)))
    })
  )

  it.effect("skips a preferred port already occupied by a local process", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "occupied-candidate/project")
      const server = yield* listenOnPort(0)
      const occupiedPort = readServerPort(server)
      const portRanges: HarnessResourcePortRanges = {
        ...TEST_PORT_RANGES,
        api: {
          basePort: occupiedPort,
          portRange: 1,
        },
      }
      const error = yield* Effect.flip(
        acquireHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, repoRoot, "occupied-candidate", {
            portRanges,
          })
        )
      )

      assert.instanceOf(error, HarnessResourceLeaseError)
      assert.strictEqual(error.code, "port-range-exhausted")
      assert.isFalse(fs.existsSync(localLeasePath(repoRoot)))
    })
  )

  it.effect("refuses migration while an incumbent leased port is listening", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const repoRoot = createWorktree(fixture, "listening-migration/project")
      const originalOptions = makeAcquireOptions(fixture, repoRoot, "before", {
        workspaceSource: "explicit",
      })
      const original = yield* acquireHarnessResourceLeaseEffect(originalOptions)
      yield* listenOnPort(original.ports.api)
      const error = yield* Effect.flip(
        migrateHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, repoRoot, "after", {
            workspaceSource: "explicit",
          })
        )
      )
      const unchanged = yield* acquireHarnessResourceLeaseEffect(originalOptions)

      assert.instanceOf(error, HarnessResourceLeaseError)
      assert.strictEqual(error.code, "lease-port-listening")
      assert.include(error.message, "pnpm dev:cleanup")
      assert.deepStrictEqual(unchanged, original)
    })
  )

  it.effect("retains an orphan listener lease while unrelated worktrees continue allocating", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const staleRoot = createWorktree(fixture, "listening-stale/project")
      const stale = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, staleRoot, "listening-stale")
      )
      const canonicalStaleRoot = fs.realpathSync(staleRoot)
      yield* listenOnPort(stale.ports.api)

      yield* Effect.sync(() => {
        fs.rmSync(staleRoot, { force: true, recursive: true })
      })

      const replacementRoot = createWorktree(fixture, "listening-replacement/project")
      const replacement = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, replacementRoot, "listening-replacement")
      )
      const registeredRoots = readRegistryLeases(fixture.registryPath).map(
        (lease) => lease.repoRoot
      )

      assert.notStrictEqual(replacement.ports.api, stale.ports.api)
      assert.include(registeredRoots, fs.realpathSync(replacementRoot))
      assert.include(registeredRoots, canonicalStaleRoot)
    })
  )

  it.effect("reclaims a missing checkout and makes its ports available", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const singlePortRanges: HarnessResourcePortRanges = {
        api: { ...TEST_PORT_RANGES.api, portRange: 1 },
        app: { ...TEST_PORT_RANGES.app, portRange: 1 },
        email: { ...TEST_PORT_RANGES.email, portRange: 1 },
        portlessProxy: { ...TEST_PORT_RANGES.portlessProxy, portRange: 1 },
        studio: { ...TEST_PORT_RANGES.studio, portRange: 1 },
        studioBridge: { ...TEST_PORT_RANGES.studioBridge, portRange: 1 },
        web: { ...TEST_PORT_RANGES.web, portRange: 1 },
      }
      const staleRoot = createWorktree(fixture, "stale/project")
      const stale = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, staleRoot, "stale-project", {
          portRanges: singlePortRanges,
        })
      )

      yield* Effect.sync(() => {
        fs.rmSync(staleRoot, { force: true, recursive: true })
      })

      const replacementRoot = createWorktree(fixture, "replacement/project")
      const replacement = yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, replacementRoot, "replacement-project", {
          portRanges: singlePortRanges,
        })
      )

      assert.deepStrictEqual(replacement.ports, stale.ports)
      assert.deepStrictEqual(
        readRegistryLeases(fixture.registryPath).map((lease) => lease.repoRoot),
        [fs.realpathSync(replacementRoot)]
      )
    })
  )

  it.effect("refuses an explicit workspace override owned by another live checkout", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const ownerRoot = createWorktree(fixture, "override-owner/project")
      const contenderRoot = createWorktree(fixture, "override-contender/project")

      yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, ownerRoot, "shared-override", {
          workspaceSource: "explicit",
        })
      )
      const error = yield* Effect.flip(
        acquireHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, contenderRoot, "shared-override", {
            workspaceSource: "explicit",
          })
        )
      )

      assert.instanceOf(error, HarnessResourceLeaseError)
      assert.strictEqual(error.code, "workspace-slug-collision")
      assert.include(error.message, fs.realpathSync(ownerRoot))
      assert.lengthOf(readRegistryLeases(fixture.registryPath), 1)
    })
  )

  it.effect("fails loudly when the local lease belongs to another existing worktree", () =>
    Effect.gen(function* () {
      const fixture = yield* makeResourceRegistryFixture
      const ownerRoot = createWorktree(fixture, "foreign-owner/project")
      const contenderRoot = createWorktree(fixture, "foreign-contender/project")

      yield* acquireHarnessResourceLeaseEffect(
        makeAcquireOptions(fixture, ownerRoot, "foreign-owner")
      )
      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(localLeasePath(contenderRoot)), {
          mode: 0o700,
          recursive: true,
        })
        fs.copyFileSync(localLeasePath(ownerRoot), localLeasePath(contenderRoot))
      })

      const error = yield* Effect.flip(
        acquireHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, contenderRoot, "foreign-contender")
        )
      )
      const migrationError = yield* Effect.flip(
        migrateHarnessResourceLeaseEffect(
          makeAcquireOptions(fixture, contenderRoot, "foreign-contender")
        )
      )

      assert.instanceOf(error, HarnessResourceLeaseError)
      assert.strictEqual(error.code, "local-lease-foreign-worktree")
      assert.instanceOf(migrationError, HarnessResourceLeaseError)
      assert.strictEqual(migrationError.code, "local-lease-foreign-worktree")
    })
  )

  it.effect("fails loudly for malformed local and machine lease documents", () =>
    Effect.gen(function* () {
      const malformedLocalFixture = yield* makeResourceRegistryFixture
      const localRepoRoot = createWorktree(malformedLocalFixture, "malformed-local/project")

      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(localLeasePath(localRepoRoot)), {
          mode: 0o700,
          recursive: true,
        })
        fs.writeFileSync(localLeasePath(localRepoRoot), "{not-json}\n", { mode: 0o600 })
      })

      const localError = yield* Effect.flip(
        acquireHarnessResourceLeaseEffect(
          makeAcquireOptions(malformedLocalFixture, localRepoRoot, "malformed-local")
        )
      )

      assert.instanceOf(localError, HarnessResourceLeaseError)
      assert.strictEqual(localError.code, "local-lease-invalid")

      const malformedRegistryFixture = yield* makeResourceRegistryFixture
      const registryRepoRoot = createWorktree(
        malformedRegistryFixture,
        "malformed-registry/project"
      )

      yield* Effect.sync(() => {
        fs.mkdirSync(path.dirname(malformedRegistryFixture.registryPath), {
          mode: 0o700,
          recursive: true,
        })
        fs.writeFileSync(malformedRegistryFixture.registryPath, "{}\n", { mode: 0o600 })
      })

      const registryError = yield* Effect.flip(
        acquireHarnessResourceLeaseEffect(
          makeAcquireOptions(malformedRegistryFixture, registryRepoRoot, "malformed-registry")
        )
      )

      assert.instanceOf(registryError, HarnessResourceLeaseError)
      assert.strictEqual(registryError.code, "registry-invalid")
    })
  )
})

const makeResourceRegistryFixture = Effect.acquireRelease(
  Effect.sync(() => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-resource-registry-"))

    return {
      registryPath: path.join(root, "machine", "resource-leases.json"),
      root,
    } satisfies ResourceRegistryFixture
  }),
  (fixture) =>
    Effect.sync(() => {
      fs.rmSync(fixture.root, { force: true, recursive: true })
    })
)

function createWorktree(fixture: ResourceRegistryFixture, relativePath: string): string {
  const repoRoot = path.join(fixture.root, "worktrees", relativePath)
  fs.mkdirSync(repoRoot, { recursive: true })
  return repoRoot
}

function makeAcquireOptions(
  fixture: ResourceRegistryFixture,
  repoRoot: string,
  workspaceSlug: string,
  overrides: {
    readonly portRanges?: HarnessResourcePortRanges
    readonly portSeeds?: HarnessResourcePortSeeds
    readonly registryScope?: "host-shared" | "private"
    readonly workspaceSource?: "explicit" | "implicit"
  } = {}
): AcquireHarnessResourceLeaseOptions {
  return {
    localLeasePath: localLeasePath(repoRoot),
    portRanges: overrides.portRanges ?? TEST_PORT_RANGES,
    portSeeds: overrides.portSeeds ?? TEST_PORT_SEEDS,
    registryPath: fixture.registryPath,
    registryScope: overrides.registryScope ?? "private",
    repoRoot,
    workspaceSlug,
    workspaceSource: overrides.workspaceSource ?? "implicit",
  }
}

function localLeasePath(repoRoot: string): string {
  return path.join(repoRoot, ".harness", "private", "resource-lease.json")
}

function isLegacyRegistryDocument(
  value: unknown
): value is Record<string, unknown> & { leases: Array<LegacyLeaseDocument> } {
  return isUnknownRecord(value) && Array.isArray(value.leases) && value.leases.every(isLegacyLease)
}

function isLegacyLocalLeaseDocument(
  value: unknown
): value is Record<string, unknown> & { lease: LegacyLeaseDocument } {
  return isUnknownRecord(value) && isLegacyLease(value.lease)
}

type LegacyLeaseDocument = Record<string, unknown> & {
  ports: Record<string, unknown>
}

function isLegacyLease(value: unknown): value is LegacyLeaseDocument {
  return isUnknownRecord(value) && isUnknownRecord(value.ports)
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readRegistryLeases(registryPath: string): {
  readonly leaseId: string
  readonly repoRoot: string
}[] {
  const parsed: unknown = JSON.parse(fs.readFileSync(registryPath, "utf8"))

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("leases" in parsed) ||
    !Array.isArray(parsed.leases)
  ) {
    throw new Error(`Invalid test resource registry: ${registryPath}`)
  }

  const leases: readonly unknown[] = parsed.leases

  return leases.flatMap((lease) => {
    if (
      typeof lease !== "object" ||
      lease === null ||
      !("leaseId" in lease) ||
      typeof lease.leaseId !== "string" ||
      !("repoRoot" in lease) ||
      typeof lease.repoRoot !== "string"
    ) {
      throw new Error(`Invalid test lease in resource registry: ${registryPath}`)
    }

    return [
      {
        leaseId: lease.leaseId,
        repoRoot: lease.repoRoot,
      },
    ]
  })
}

function listenOnPort(port: number) {
  return Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        new Promise<net.Server>((resolve, reject) => {
          const server = net.createServer()
          const onError = (error: Error) => {
            server.removeAllListeners()
            reject(error)
          }

          server.once("error", onError)
          server.listen({ host: "127.0.0.1", port }, () => {
            server.removeListener("error", onError)
            resolve(server)
          })
        }),
      catch: (cause) => cause,
    }),
    (server) =>
      Effect.promise(
        () =>
          new Promise<void>((resolve) => {
            server.close(() => {
              resolve()
            })
          })
      )
  )
}

function readServerPort(server: net.Server): number {
  const address = server.address()

  if (address === null || typeof address === "string") {
    throw new Error("Test TCP server did not expose an address.")
  }

  return address.port
}
