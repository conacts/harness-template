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
      assert.strictEqual(report.customerSourcePolicy.agreementRequired, true)
      assert.deepStrictEqual(
        report.customerSourcePolicy.modes.map((mode) => mode.id),
        ["managed", "customized", "ejected"]
      )
      assert.deepStrictEqual(report.customerSourcePolicy.deliveryRecordFields, [
        "agreementReference",
        "catalogVersion",
        "deliveredAt",
        "deliveryOperator",
        "includedItems",
        "modificationState",
        "ownershipMode",
        "recipientCommit",
        "recipientRepository",
        "releaseTag",
        "sourceCommit",
        "sourceRepository",
      ])
      assert.deepStrictEqual(report.customerSourcePolicy.factoryRetainedAssets, [
        "automation-control-plane",
        "private-source-registry",
        "release-infrastructure",
        "unlisted-customer-source",
      ])
      assert.strictEqual(report.license, "UNLICENSED")
      assert.strictEqual(report.schemaVersion, 2)
      assert.strictEqual(report.support, "latest-minor")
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
          fs.writeFileSync(path.join(root, "LICENSE"), "UNLICENSED\n")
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
            license: "UNLICENSED",
            name: "app",
            private: false,
            version: "0.0.0",
          })
          writeJson(root, "packages/example/package.json", {
            license: "PROPRIETARY",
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
      (root) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("uses the policy declaration instead of a hard-coded license value", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "distribution-policy-"))),
      (root) =>
        Effect.gen(function* () {
          const license = "INTERNAL-ONLY"
          writeJson(root, "distribution.json", policyDocument(license))
          fs.writeFileSync(path.join(root, "LICENSE"), `${license}\n`)
          fs.writeFileSync(
            path.join(root, "SECURITY.md"),
            "Use an issue in the private GitHub repository with the `security` label.\n"
          )
          writeJson(root, "package.json", {
            license,
            name: "fixture",
            private: true,
            version: "0.1.0",
          })
          writeJson(root, "apps/app/package.json", {
            license,
            name: "app",
            private: true,
            version: "0.0.0",
          })
          writeJson(root, "packages/example/package.json", {
            license,
            name: "@repo/example",
            private: true,
            version: "0.0.0",
          })
          writeJson(root, "packages/example/source-provenance.json", provenanceDocument(license))

          const report = yield* createDistributionPolicyReportEffect(root)

          assert.strictEqual(report.license, license)
          assert.deepStrictEqual(report.findings, [])
        }),
      (root) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )
})

function policyDocument(license = "UNLICENSED") {
  return {
    catalogVersion: "0.1.0",
    customerSourcePolicy: {
      agreementRequired: true,
      deliveryRecordFields: [
        "agreementReference",
        "catalogVersion",
        "deliveredAt",
        "deliveryOperator",
        "includedItems",
        "modificationState",
        "ownershipMode",
        "recipientCommit",
        "recipientRepository",
        "releaseTag",
        "sourceCommit",
        "sourceRepository",
      ],
      factoryRetainedAssets: [
        "automation-control-plane",
        "private-source-registry",
        "release-infrastructure",
        "unlisted-customer-source",
      ],
      modes: [
        {
          customerControl: "operate-with-factory-managed-changes",
          exitPath: "customized-or-ejected",
          factoryAccess: "required",
          id: "managed",
          securityResponsibility: "factory-baseline-and-customer-operations",
          support: "supported-release",
          updates: "factory-managed",
        },
        {
          customerControl: "operate-and-modify-with-reviewed-upgrades",
          exitPath: "managed-by-review-or-ejected",
          factoryAccess: "by-agreement",
          id: "customized",
          securityResponsibility: "shared-by-change-ownership",
          support: "factory-baseline-only",
          updates: "reviewed-merges",
        },
        {
          customerControl: "operate-modify-and-maintain-independently",
          exitPath: "new-agreement-required",
          factoryAccess: "none",
          id: "ejected",
          securityResponsibility: "customer",
          support: "none",
          updates: "none",
        },
      ],
    },
    license,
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
    schemaVersion: 2,
    securityReporting: "private-github-issues",
    support: "latest-minor",
    visibility: "private",
  }
}

function provenanceDocument(license = "UNLICENSED") {
  return {
    catalogVersion: "0.1.0",
    itemName: "example",
    license,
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
