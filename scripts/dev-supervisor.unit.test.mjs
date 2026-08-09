import assert from "node:assert/strict"
import test from "node:test"

import {
  getSupervisorOwnershipRecordName,
  parsePositiveInteger,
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
