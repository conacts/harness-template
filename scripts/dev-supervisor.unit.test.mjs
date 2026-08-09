import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import {
  closeSync,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import {
  getSupervisorOwnershipRecordName,
  openSupervisorOwnershipRecord,
  parsePositiveInteger,
  superviseServiceGroupChild,
  summarizeProcessTree,
} from "./dev-supervisor-processes.mjs"

void test("maps only supported service scripts to ownership records", () => {
  assert.equal(
    getSupervisorOwnershipRecordName("dev:services"),
    "dev-supervisor-dev-services.owner"
  )
  assert.equal(
    getSupervisorOwnershipRecordName("dev:services:all"),
    "dev-supervisor-dev-services-all.owner"
  )
  assert.equal(getSupervisorOwnershipRecordName("dev:custom"), null)
})

void test("opens a private regular ownership record without following symlinks", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "harness-dev-supervisor-"))

  try {
    const fileDescriptor = openSupervisorOwnershipRecord(fixtureRoot, "dev:services")
    closeSync(fileDescriptor)

    const recordPath = join(fixtureRoot, ".harness", "private", "dev-supervisor-dev-services.owner")
    assert.equal(statSync(recordPath).mode & 0o777, 0o600)
    assert.equal(readFileSync(recordPath, "utf8"), `${String(process.pid)}\n`)

    writeFileSync(recordPath, "999999999999\n")
    closeSync(openSupervisorOwnershipRecord(fixtureRoot, "dev:services"))
    assert.equal(readFileSync(recordPath, "utf8"), `${String(process.pid)}\n`)

    rmSync(recordPath)
    const externalTarget = join(fixtureRoot, "external-target")
    writeFileSync(externalTarget, "unchanged")
    const externalMode = statSync(externalTarget).mode & 0o777
    symlinkSync(externalTarget, recordPath)

    assert.throws(
      () => openSupervisorOwnershipRecord(fixtureRoot, "dev:services"),
      /ELOOP|symbolic link|too many levels/i
    )
    assert.equal(statSync(externalTarget).mode & 0o777, externalMode)
  } finally {
    rmSync(fixtureRoot, { force: true, recursive: true })
  }
})

void test("rejects a symbolic-link private directory", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "harness-dev-supervisor-"))

  try {
    const externalDirectory = join(fixtureRoot, "external")
    mkdirSync(externalDirectory)
    symlinkSync(externalDirectory, join(fixtureRoot, ".harness"))

    assert.throws(
      () => openSupervisorOwnershipRecord(fixtureRoot, "dev:services"),
      /ELOOP|ENOTDIR|symbolic link|too many levels|not a directory/i
    )
  } finally {
    rmSync(fixtureRoot, { force: true, recursive: true })
  }
})

void test("the service-group leader traps termination without duplicating a group signal", async () => {
  const signalSource = new EventEmitter()
  const child = new EventEmitter()
  const forwardedSignals = []
  child.kill = (signal) => {
    forwardedSignals.push(signal)
    return true
  }

  const exit = superviseServiceGroupChild(child, signalSource, false)
  let settled = false
  void exit.finally(() => {
    settled = true
  })

  signalSource.emit("SIGTERM")
  await new Promise((resolve) => {
    setImmediate(resolve)
  })

  assert.deepEqual(forwardedSignals, [])
  assert.equal(settled, false)
  assert.equal(signalSource.listenerCount("SIGTERM"), 1)

  child.emit("close", 0, null)

  assert.equal(await exit, 143)
  assert.equal(signalSource.listenerCount("SIGTERM"), 0)
})

void test("the service-group leader forwards termination when group signals are unavailable", async () => {
  const signalSource = new EventEmitter()
  const child = new EventEmitter()
  const forwardedSignals = []
  child.kill = (signal) => {
    forwardedSignals.push(signal)
    return true
  }

  const exit = superviseServiceGroupChild(child, signalSource, true)
  signalSource.emit("SIGTERM")
  child.emit("close", null, "SIGTERM")

  assert.deepEqual(forwardedSignals, ["SIGTERM"])
  assert.equal(await exit, 143)
})

void test("parsePositiveInteger accepts positive integers and rejects unsafe limits", () => {
  assert.equal(parsePositiveInteger("4096", 8192), 4096)
  assert.equal(parsePositiveInteger("0", 8192), 8192)
  assert.equal(parsePositiveInteger("-1", 8192), 8192)
  assert.equal(parsePositiveInteger("invalid", 8192), 8192)
  assert.equal(parsePositiveInteger(undefined, 8192), 8192)
})

void test("summarizeProcessTree includes nested descendants regardless of process-table order", () => {
  const output = `
    103 102 2048 node .next/dev/build/postcss.js
    999 1 8192 unrelated-service
    101 100 1024 pnpm dev:services
    malformed process row
    100 1 4096 node scripts/dev-supervisor.mjs
    102 101 3072 next dev --turbopack
    104 102 1024 node .next/dev/build/postcss.js
  `

  assert.deepEqual(summarizeProcessTree(output, 100), {
    postcssWorkers: 2,
    rssMb: 11,
  })
})

void test("summarizeProcessTree excludes siblings and their descendants", () => {
  const output = `
    200 1 1024 root
    201 200 2048 child
    300 1 4096 sibling
    301 300 8192 node .next/dev/build/postcss.js
  `

  assert.deepEqual(summarizeProcessTree(output, 200), {
    postcssWorkers: 0,
    rssMb: 3,
  })
})
