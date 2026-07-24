import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { defineAction } from "./action.js"
import { createActionAuditProofReportEffect } from "./audit-proof.js"
import { ActionAuditProofError, ActionDefinitionError } from "./errors.js"

const recorderPath = "packages/example/src/audit/recorders.ts"
const servicePath = "packages/example/src/service.ts"
const rollbackTestPath = "packages/example/src/service.int.test.ts"
const unitTestPath = "packages/example/src/service.unit.test.ts"
const availablePaths = [recorderPath, rollbackTestPath, servicePath, unitTestPath]

describe("action audit proof report", () => {
  it.effect("lists every expectation and distinguishes all advisory proof statuses", () =>
    Effect.gen(function* () {
      const report = yield* createActionAuditProofReportEffect({
        actions: [
          defineAction({
            auditExpectations: [
              {
                action: "example.rollback",
                outcomes: ["success"],
                proof: {
                  auditRecorderPaths: [recorderPath],
                  servicePaths: [servicePath],
                  tests: [{ kind: "rollback", path: rollbackTestPath }],
                },
              },
              {
                action: "example.unit",
                outcomes: ["success"],
                proof: {
                  auditRecorderPaths: [recorderPath],
                  servicePaths: [servicePath],
                  tests: [{ kind: "unit", path: unitTestPath }],
                },
              },
              {
                action: "example.missing",
                outcomes: ["failure"],
                proof: {
                  auditRecorderPaths: [recorderPath],
                  servicePaths: [servicePath],
                  tests: [],
                },
              },
              {
                action: "example.exception",
                outcomes: ["success"],
                proof: {
                  auditRecorderPaths: [recorderPath],
                  exceptionReason: "The delegated owner proves this event.",
                  servicePaths: [servicePath],
                  tests: [],
                },
              },
              {
                action: "example.unclassified",
                outcomes: ["success"],
              },
            ],
            id: "example.run",
            kind: "mutation",
            owner: "@repo/example",
            requiredPermissions: [{ permissions: ["create"], resource: "example" }],
            surfaces: ["api"],
          }),
        ],
        availablePaths,
      })

      assert.deepStrictEqual(report.summary, {
        actionsWithExpectations: 1,
        exceptions: 1,
        expectations: 5,
        missingProof: 2,
        rollbackProven: 1,
        unitOnly: 1,
      })
      assert.deepStrictEqual(
        report.entries.map(({ auditAction, status }) => ({ auditAction, status })),
        [
          { auditAction: "example.rollback", status: "rollback-proven" },
          { auditAction: "example.unit", status: "unit-only" },
          { auditAction: "example.missing", status: "missing-proof" },
          { auditAction: "example.exception", status: "exception" },
          { auditAction: "example.unclassified", status: "missing-proof" },
        ]
      )
      assert.deepStrictEqual(report.entries[0], {
        actionId: "example.run",
        auditAction: "example.rollback",
        auditRecorderPaths: [recorderPath],
        exceptionReason: null,
        outcomes: ["success"],
        owner: "@repo/example",
        resourceType: null,
        servicePaths: [servicePath],
        status: "rollback-proven",
        tests: [{ kind: "rollback", path: rollbackTestPath }],
      })
    })
  )

  it.effect("fails when proof metadata points outside the source inventory", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [
          {
            action: "example.created",
            proof: {
              auditRecorderPaths: [recorderPath],
              servicePaths: [servicePath],
              tests: [{ kind: "rollback", path: rollbackTestPath }],
            },
          },
        ],
        id: "example.create",
        kind: "mutation",
        owner: "@repo/example",
        requiredPermissions: [{ permissions: ["create"], resource: "example" }],
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(
        createActionAuditProofReportEffect({
          actions: [action],
          availablePaths: [recorderPath, servicePath],
        })
      )

      assert.instanceOf(error, ActionAuditProofError)
      assert.strictEqual(error.actionId, "example.create")
      assert.strictEqual(error.auditAction, "example.created")
      assert.strictEqual(error.filePath, rollbackTestPath)
    })
  )

  it.effect("rejects contradictory proof exceptions before reporting", () =>
    Effect.gen(function* () {
      const action = defineAction({
        auditExpectations: [
          {
            action: "example.created",
            proof: {
              auditRecorderPaths: [recorderPath],
              exceptionReason: "This should not coexist with test proof.",
              servicePaths: [servicePath],
              tests: [{ kind: "unit", path: unitTestPath }],
            },
          },
        ],
        id: "example.create",
        kind: "mutation",
        owner: "@repo/example",
        requiredPermissions: [{ permissions: ["create"], resource: "example" }],
        surfaces: ["api"],
      })
      const error = yield* Effect.flip(
        createActionAuditProofReportEffect({ actions: [action], availablePaths })
      )

      assert.instanceOf(error, ActionDefinitionError)
      assert.strictEqual(error.actionId, "example.create")
      assert.include(error.reason, "cannot declare both test evidence and an exception")
    })
  )

  it("keeps source inventory failures machine-readable at the operator boundary", () => {
    const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
    const reportScript = fileURLToPath(
      new URL("../../../scripts/report-action-audit-proof.ts", import.meta.url)
    )
    const tsxCli = resolve(repoRoot, "packages/harness/node_modules/tsx/dist/cli.mjs")
    const result = spawnSync(process.execPath, [tsxCli, reportScript], {
      cwd: repoRoot,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: "",
      },
    })

    assert.strictEqual(result.status, 1)
    assert.strictEqual(result.stdout, "")
    assert.deepStrictEqual(JSON.parse(result.stderr), {
      actionId: null,
      auditAction: null,
      code: "ActionAuditProofSourceInventoryError",
      filePath: null,
      message: "Failed to read tracked repository source with `git ls-files`.",
    })
  })
})
