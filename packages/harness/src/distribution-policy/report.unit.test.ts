import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createDistributionPolicyReportEffect } from "./report.js"

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url))

describe("distribution policy report", () => {
  it.effect("keeps repository, workspace, and registry provenance policy consistent", () =>
    Effect.gen(function* () {
      const report = yield* createDistributionPolicyReportEffect(repoRoot)

      assert.strictEqual(report.catalogVersion, "0.1.0")
      assert.strictEqual(report.license, "MIT")
      assert.strictEqual(report.visibility, "private")
      assert.strictEqual(report.workspaces, 40)
      assert.strictEqual(report.registryItems, 4)
      assert.deepStrictEqual(report.findings, [])
    })
  )

  it.effect("reports package and provenance drift deterministically", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "distribution-policy-"))),
      (root) =>
        Effect.gen(function* () {
          writeJson(root, "distribution.json", policyDocument())
          fs.writeFileSync(path.join(root, "LICENSE"), "MIT License\n")
          fs.writeFileSync(
            path.join(root, "SECURITY.md"),
            "Use an issue in the private GitHub repository with the `security` label.\n"
          )
          writeJson(root, "package.json", {
            license: "PROPRIETARY",
            name: "fixture",
            private: false,
            version: "0.0.0",
          })
          writeJson(root, "apps/app/package.json", {
            name: "app",
            private: false,
            version: "0.0.0",
          })
          writeJson(root, "packages/example/package.json", {
            license: "MIT",
            name: "@repo/example",
            private: true,
            publishConfig: { access: "public" },
            version: "0.0.0",
          })
          writeJson(root, "packages/example/source-provenance.json", {
            ...provenanceDocument(),
            catalogVersion: "0.0.0",
          })

          const report = yield* createDistributionPolicyReportEffect(root)

          assert.deepStrictEqual(
            report.findings
              .map((finding) => finding.code)
              .sort((left, right) => left.localeCompare(right)),
            [
              "ROOT_LICENSE_MISMATCH",
              "ROOT_NOT_PRIVATE",
              "ROOT_VERSION_MISMATCH",
              "WORKSPACE_LICENSE_MISMATCH",
              "WORKSPACE_NOT_PRIVATE",
              "WORKSPACE_PUBLIC_PUBLISH_CONFIG",
              "PROVENANCE_MISMATCH",
            ].sort((left, right) => left.localeCompare(right))
          )
        }),
      (root) => Effect.sync(() => fs.rmSync(root, { force: true, recursive: true }))
    )
  )
})

function policyDocument() {
  return {
    catalogVersion: "0.1.0",
    license: "MIT",
    registryItems: [
      {
        installedPath: "packages/example/source-provenance.json",
        itemName: "example",
        sourcePath: "packages/example/source-provenance.json",
      },
    ],
    releaseOwner: "designated-repository-maintainer",
    releaseTag: "v0.1.0",
    repository: "https://github.com/conacts/harness-template",
    schemaVersion: 1,
    securityReporting: "private-github-issues",
    support: "latest-minor",
    visibility: "private",
  }
}

function provenanceDocument() {
  return {
    catalogVersion: "0.1.0",
    itemName: "example",
    license: "MIT",
    releaseTag: "v0.1.0",
    repository: "https://github.com/conacts/harness-template",
    schemaVersion: 1,
  }
}

function writeJson(root: string, relativePath: string, value: unknown): void {
  const filePath = path.join(root, relativePath)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`)
}
