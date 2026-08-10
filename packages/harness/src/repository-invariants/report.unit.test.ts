import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"

import {
  createRepositoryInvariantReportEffect,
  repositoryInvariantEvidenceLimit,
} from "./report.js"
import { evaluateRepositoryInvariantPolicy, getRepositoryInvariantGateFailures } from "./policy.js"
import { RepositoryPublicEntrypoints } from "./schema.js"

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url))

describe("repository invariant report", () => {
  it("accepts a single wildcard in classified public export keys", () => {
    const decode = Schema.decodeUnknownSync(RepositoryPublicEntrypoints)

    assert.deepStrictEqual(decode({ runtimeFree: ["./components/*"] }).runtimeFree, [
      "./components/*",
    ])
    assert.throws(() => decode({ runtimeFree: ["./components/*/nested/*"] }))
  })

  it.effect(
    "classifies every current workspace with a clean strict gate",
    () =>
      Effect.gen(function* () {
        const report = yield* createRepositoryInvariantReportEffect({ root: repoRoot })
        const requiredPackageNames = [
          "@repo/agents",
          "@repo/ai",
          "@repo/chat",
          "@repo/connectors",
          "@repo/documents",
          "@repo/evidence",
          "@repo/exports",
          "@repo/payments",
          "@repo/workspaces",
        ]

        assert.strictEqual(report.summary.workspaces, 40)
        assert.strictEqual(report.summary.classifiedWorkspaces, 40)
        assert.strictEqual(report.summary.excludedWorkspaces, 0)
        assert.deepStrictEqual(report.findings, [])

        const evaluation = evaluateRepositoryInvariantPolicy(report.findings)

        assert.deepStrictEqual(evaluation.hardFailures, [])
        assert.deepStrictEqual(evaluation.advisories, [])
        assert.deepStrictEqual(
          getRepositoryInvariantGateFailures(evaluation, { failOnAdvisories: true }),
          []
        )

        for (const workspace of report.workspaces) {
          for (const surface of Object.values(workspace.derived.surfaces)) {
            assert.isAtMost(surface.evidence.length, repositoryInvariantEvidenceLimit)
            assert.isAtLeast(surface.evidenceCount, surface.evidence.length)
          }
        }

        for (const packageName of requiredPackageNames) {
          const workspace = report.workspaces.find((candidate) => candidate.name === packageName)

          assert.isDefined(workspace)
          if (workspace.classification.classificationStatus !== "classified") {
            assert.fail(`${packageName} must be classified.`)
          }

          assert.strictEqual(workspace.classification.distributionRole, "capability")
          assert.strictEqual(workspace.classification.registry.eligible, true)
        }

        const payments = report.workspaces.find(
          (workspace) => workspace.workspace === "packages/payments"
        )

        assert.isDefined(payments)
        assert.strictEqual(payments.derived.surfaces.cli.status, "valid-absence")
        if (payments.classification.classificationStatus !== "classified") {
          assert.fail("Payments must remain classified.")
        }
        assert.strictEqual(payments.classification.exceptions?.length, 1)
        assert.strictEqual(payments.classification.exceptions?.[0]?.code, "allow-cli-absence")
        assert.strictEqual(
          payments.classification.exceptions?.[0]?.reason,
          "Payments remains an optional API-first capability; the kernel and default product CLI do not own billing lifecycle commands."
        )
      }),
    15_000
  )

  it.effect("checker fixture fails transaction drift and preserves advisory findings", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "repository-invariants-"))),
      (root) =>
        Effect.gen(function* () {
          writeWorkspace(root, "packages/kernel", {
            dependencies: { "@repo/optional": "workspace:*" },
            name: "@repo/kernel",
          })
          writeWorkspace(
            root,
            "packages/optional",
            { name: "@repo/optional" },
            {
              "src/service.ts": "export const service = true\n",
              "src/service/transactions/factory.ts": "export const transaction = true\n",
            }
          )
          writeWorkspace(root, "packages/example", { name: "@repo/example" })
          writeWorkspace(root, "apps/reference", {
            dependencies: { "@repo/example": "workspace:*" },
            name: "reference",
          })
          writeClassification(root, [
            classifiedWorkspace("packages/kernel", {
              distributionRole: "kernel",
              installationStatus: "core",
              intentionallyAbsentSurfaces: ["audit"],
              registry: { eligible: false },
              requiredSurfaces: ["transaction"],
            }),
            classifiedWorkspace("packages/optional", {
              registry: { eligible: true },
            }),
            classifiedWorkspace("packages/example", {
              distributionRole: "example",
              installationStatus: "reference-only",
              maturity: "starter",
              registry: { eligible: false },
            }),
            classifiedWorkspace("apps/reference", {
              distributionRole: "full-reference",
              implementationKind: "application-shell",
              installationStatus: "reference-only",
              registry: { eligible: false },
            }),
          ])

          const report = yield* createRepositoryInvariantReportEffect({ root })
          const kernel = report.workspaces.find(
            (workspace) => workspace.workspace === "packages/kernel"
          )

          assert.isDefined(kernel)
          assert.strictEqual(kernel.derived.surfaces.audit.status, "valid-absence")
          assert.strictEqual(kernel.derived.surfaces.transaction.status, "missing")
          assert.deepStrictEqual(report.findings.map((finding) => finding.code).sort(), [
            "KERNEL_DEPENDS_ON_OPTIONAL",
            "REFERENCE_RUNTIME_DEPENDENCY_UNCLASSIFIED",
            "REGISTRY_ITEM_NAME_MISSING",
            "REQUIRED_SURFACE_MISSING",
            "TRANSACTION_MATRIX_MISSING",
          ])

          const evaluation = evaluateRepositoryInvariantPolicy(report.findings)

          assert.deepStrictEqual(evaluation.hardFailures.map((finding) => finding.code).sort(), [
            "REGISTRY_ITEM_NAME_MISSING",
            "REQUIRED_SURFACE_MISSING",
            "TRANSACTION_MATRIX_MISSING",
          ])
          assert.deepStrictEqual(evaluation.advisories.map((finding) => finding.code).sort(), [
            "KERNEL_DEPENDS_ON_OPTIONAL",
            "REFERENCE_RUNTIME_DEPENDENCY_UNCLASSIFIED",
          ])
          assert.deepStrictEqual(
            getRepositoryInvariantGateFailures(evaluation, { failOnAdvisories: false })
              .map((finding) => finding.code)
              .sort(),
            ["REGISTRY_ITEM_NAME_MISSING", "REQUIRED_SURFACE_MISSING", "TRANSACTION_MATRIX_MISSING"]
          )
          assert.deepStrictEqual(
            getRepositoryInvariantGateFailures(evaluation, { failOnAdvisories: true })
              .map((finding) => finding.code)
              .sort(),
            [
              "KERNEL_DEPENDS_ON_OPTIONAL",
              "REFERENCE_RUNTIME_DEPENDENCY_UNCLASSIFIED",
              "REGISTRY_ITEM_NAME_MISSING",
              "REQUIRED_SURFACE_MISSING",
              "TRANSACTION_MATRIX_MISSING",
            ]
          )
        }),
      (root) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )
})

function classifiedWorkspace(
  workspace: string,
  overrides: {
    readonly distributionRole?: string
    readonly implementationKind?: string
    readonly installationStatus?: string
    readonly intentionallyAbsentSurfaces?: readonly string[]
    readonly maturity?: string
    readonly registry: { readonly eligible: boolean }
    readonly requiredSurfaces?: readonly string[]
  }
) {
  return {
    classificationStatus: "classified",
    distributionRole: overrides.distributionRole ?? "capability",
    implementationKind: overrides.implementationKind ?? "durable-primitive",
    installationStatus: overrides.installationStatus ?? "optional",
    intentionallyAbsentSurfaces: overrides.intentionallyAbsentSurfaces,
    maturity: overrides.maturity ?? "durable",
    registry: overrides.registry,
    requiredSurfaces: overrides.requiredSurfaces,
    workspace,
  }
}

function writeWorkspace(
  root: string,
  workspace: string,
  packageJson: { readonly dependencies?: Readonly<Record<string, string>>; readonly name: string },
  files: Readonly<Record<string, string>> = {}
): void {
  const workspacePath = path.join(root, workspace)

  fs.mkdirSync(workspacePath, { recursive: true })
  fs.writeFileSync(path.join(workspacePath, "package.json"), JSON.stringify(packageJson))

  for (const [relativePath, text] of Object.entries(files)) {
    const filePath = path.join(workspacePath, relativePath)
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, text)
  }
}

function writeClassification(root: string, workspaces: readonly unknown[]): void {
  fs.writeFileSync(
    path.join(root, "repository.classification.json"),
    JSON.stringify({ schemaVersion: 1, workspaces })
  )
}
