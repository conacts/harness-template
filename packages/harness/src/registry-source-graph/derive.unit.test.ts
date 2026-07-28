import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  deriveRegistrySourceGraph,
  getQualifiedRegistryPacks,
  stringifyRegistrySourceGraph,
} from "./derive.js"
import { extractPackageImports } from "./imports.js"
import {
  isForbiddenRegistryInstallTarget,
  isForbiddenRegistrySourcePath,
  isSafeRegistryRelativePath,
} from "./safety.js"
import type {
  RegistryItemDefinition,
  RegistryManifestInput,
  RegistrySourceInputs,
  RegistryWorkspaceManifestInput,
} from "./schema.js"
import { loadRegistrySourceInputsEffect } from "./source.js"

describe("registry source graph", () => {
  it("derives a qualified transitive pack with stable owner ids and evidence", () => {
    const report = deriveRegistrySourceGraph(fixture())
    const qualified = getQualifiedRegistryPacks(report)

    assert.deepStrictEqual(report.findings, [])
    assert.strictEqual(qualified.length, 1)
    assert.deepStrictEqual(qualified[0]?.transitiveItemIds, [
      "item:capability-a",
      "item:capability-b",
    ])
    assert.deepStrictEqual(qualified[0]?.workspaceIds, ["workspace:@repo/a", "workspace:@repo/b"])
    assert.deepInclude(qualified[0]?.evidence ?? [], {
      evidencePaths: ["packages/a/src/access.ts"],
      name: "authorization",
      status: "present",
    })
  })

  it("preserves the valid graph compatibility contract", () => {
    const report = deriveRegistrySourceGraph(fixture())

    assert.deepStrictEqual(
      {
        catalog: report.catalog,
        edges: report.edges,
        itemStates: report.nodes.items.map((item) => ({
          id: item.id,
          itemKind: item.itemKind,
          qualification: item.qualification,
          qualifiedByPackIds: item.itemKind === "atomic" ? item.qualifiedByPackIds : undefined,
          sourceOwnerId: item.sourceOwnerId,
          support: item.support,
        })),
        packs: report.packs,
        root: report.root,
        schemaVersion: report.schemaVersion,
        summary: report.summary,
        workspaceStates: report.nodes.workspaces.map((workspace) => ({
          id: workspace.id,
          qualification: workspace.qualification,
          qualifiedByPackIds: workspace.qualifiedByPackIds,
          registryItemName: workspace.registryItemName,
          support: workspace.support,
        })),
      },
      {
        catalog: {
          catalogVersion: "1.2.3",
          releaseTag: "v1.2.3",
          repository: "https://github.com/owner/repo",
        },
        edges: [
          {
            address: "owner/repo/capability-b",
            from: "item:capability-a",
            id: "registry-dependency:item:capability-a->item:capability-b",
            kind: "registry-dependency",
            scope: "atomic-runtime",
            to: "item:capability-b",
          },
          {
            address: "owner/repo/capability-a",
            from: "item:pack-test",
            id: "registry-dependency:item:pack-test->item:capability-a",
            kind: "registry-dependency",
            scope: "pack-composition",
            to: "item:capability-a",
          },
          {
            from: "item:capability-a",
            id: "source-owner:item:capability-a->workspace:@repo/a",
            kind: "source-owner",
            to: "workspace:@repo/a",
          },
          {
            from: "item:capability-b",
            id: "source-owner:item:capability-b->workspace:@repo/b",
            kind: "source-owner",
            to: "workspace:@repo/b",
          },
          {
            from: "workspace:@repo/a",
            id: "workspace-dependency:workspace:@repo/a->workspace:@repo/b:runtime",
            kind: "workspace-dependency",
            scope: "runtime",
            specifier: "workspace:*",
            to: "workspace:@repo/b",
          },
        ],
        itemStates: [
          {
            id: "item:capability-a",
            itemKind: "atomic",
            qualification: "qualified",
            qualifiedByPackIds: ["item:pack-test"],
            sourceOwnerId: "workspace:@repo/a",
            support: "supported",
          },
          {
            id: "item:capability-b",
            itemKind: "atomic",
            qualification: "qualified",
            qualifiedByPackIds: ["item:pack-test"],
            sourceOwnerId: "workspace:@repo/b",
            support: "supported",
          },
          {
            id: "item:pack-test",
            itemKind: "pack",
            qualification: "qualified",
            qualifiedByPackIds: undefined,
            sourceOwnerId: null,
            support: "supported",
          },
        ],
        packs: [
          {
            consumerPrerequisiteWorkspaceIds: [],
            directItemIds: ["item:capability-a"],
            evidence: [
              { evidencePaths: [], name: "action", status: "not-applicable" },
              { evidencePaths: [], name: "audit", status: "not-applicable" },
              {
                evidencePaths: ["packages/a/src/access.ts"],
                name: "authorization",
                status: "present",
              },
              { evidencePaths: [], name: "journey", status: "not-applicable" },
              { evidencePaths: [], name: "side-effect", status: "not-applicable" },
            ],
            itemId: "item:pack-test",
            itemName: "pack-test",
            manifestPath: "registry/packs/registry.json",
            npmPackageIds: [],
            qualification: "qualified",
            transitiveItemIds: ["item:capability-a", "item:capability-b"],
            workspaceIds: ["workspace:@repo/a", "workspace:@repo/b"],
          },
        ],
        root: {
          includedManifestPaths: [
            "packages/a/registry.json",
            "packages/b/registry.json",
            "registry/packs/registry.json",
          ],
          manifestPath: "registry.json",
        },
        schemaVersion: 1,
        summary: {
          atomicItems: 2,
          candidates: 0,
          deferred: 0,
          findings: 0,
          npmPackages: 0,
          packs: 1,
          qualifiedPacks: 1,
          workspaces: 2,
        },
        workspaceStates: [
          {
            id: "workspace:@repo/a",
            qualification: "qualified",
            qualifiedByPackIds: ["item:pack-test"],
            registryItemName: "capability-a",
            support: "supported",
          },
          {
            id: "workspace:@repo/b",
            qualification: "qualified",
            qualifiedByPackIds: ["item:pack-test"],
            registryItemName: "capability-b",
            support: "supported",
          },
        ],
      }
    )
  })

  it("rejects missing registry closure and dependency cycles", () => {
    const missing = deriveRegistrySourceGraph(fixture({ missingEdge: true }))
    const cyclic = deriveRegistrySourceGraph(fixture({ cycle: true }))

    assert.include(
      missing.findings.map((finding) => finding.code),
      "REGISTRY_DEPENDENCY_MISSING"
    )
    assert.include(
      missing.findings.map((finding) => finding.code),
      "PACK_CLOSURE_INCOMPLETE"
    )
    assert.include(
      cyclic.findings.map((finding) => finding.code),
      "REGISTRY_DEPENDENCY_CYCLE"
    )
  })

  it("rejects duplicate items, undeclared imports, collisions, traversal, and symlinks", () => {
    const duplicate = deriveRegistrySourceGraph(fixture({ duplicateItem: true }))
    const undeclared = deriveRegistrySourceGraph(fixture({ undeclaredImport: true }))
    const collision = deriveRegistrySourceGraph(fixture({ targetCollision: true }))
    const traversal = deriveRegistrySourceGraph(fixture({ sourceTraversal: true }))
    const symlink = deriveRegistrySourceGraph(fixture({ sourceSymlink: true }))
    const mixedCaseAncestor = deriveRegistrySourceGraph(
      replaceItem(
        replaceItem(fixture(), "capability-a", (item) => ({
          ...item,
          files: item.files.map((file, index) =>
            index === 0 ? { ...file, target: "~/Packages/A" } : file
          ),
        })),
        "capability-b",
        (item) => ({
          ...item,
          files: item.files.map((file, index) =>
            index === 0 ? { ...file, target: "~/packages/a/child.json" } : file
          ),
        })
      )
    )

    assert.include(
      duplicate.findings.map((finding) => finding.code),
      "ITEM_NAME_DUPLICATE"
    )
    assert.include(
      undeclared.findings.map((finding) => finding.code),
      "SOURCE_IMPORT_UNDECLARED"
    )
    assert.strictEqual(
      undeclared.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
    assert.include(
      collision.findings.map((finding) => finding.code),
      "TARGET_PATH_COLLISION"
    )
    assert.include(
      traversal.findings.map((finding) => finding.code),
      "SOURCE_PATH_TRAVERSAL"
    )
    assert.include(
      symlink.findings.map((finding) => finding.code),
      "SOURCE_PATH_SYMLINK"
    )
    assert.include(
      mixedCaseAncestor.findings.map((finding) => finding.code),
      "TARGET_PATH_ANCESTOR_COLLISION"
    )
  })

  it("redacts unsafe registry include paths from findings", () => {
    const input = fixture()
    const credentialBearingInclude =
      "https://registry-user:do-not-print-this-token@example.test/registry.json"
    const report = deriveRegistrySourceGraph({
      ...input,
      manifests: input.manifests.map((registryManifest) =>
        registryManifest.manifestPath === input.rootManifestPath
          ? {
              ...registryManifest,
              includePaths: [...registryManifest.includePaths, credentialBearingInclude],
            }
          : registryManifest
      ),
    })
    const serialized = stringifyRegistrySourceGraph(report)

    assert.deepInclude(report.findings, {
      code: "INCLUDE_PATH_INVALID",
      itemId: null,
      message: "Registry manifest contains an unsafe include path.",
      path: "registry.json",
      relatedId: null,
    })
    assert.notInclude(serialized, credentialBearingInclude)
    assert.notInclude(serialized, "registry-user")
    assert.notInclude(serialized, "do-not-print-this-token")
  })

  it("rejects untested dependency lifecycle scripts before pack qualification", () => {
    const input = fixture()
    const lifecycleScripts = [
      "preinstall",
      "install",
      "postinstall",
      "preprepare",
      "prepare",
      "postprepare",
    ] as const
    const report = deriveRegistrySourceGraph({
      ...input,
      workspaces: input.workspaces.map((workspace) =>
        workspace.packageName === "@repo/a" ? { ...workspace, lifecycleScripts } : workspace
      ),
    })

    assert.deepEqual(
      report.findings
        .filter((candidate) => candidate.code === "WORKSPACE_LIFECYCLE_SCRIPT_UNTESTED")
        .map((finding) => finding.message),
      lifecycleScripts
        .map(
          (scriptName) => `@repo/a declares unsupported dependency lifecycle script ${scriptName}.`
        )
        .sort()
    )
    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
  })

  it("keeps unpublished candidates reference-only and applies explicit deferral", () => {
    const report = deriveRegistrySourceGraph(fixture({ deferredCandidate: true }))
    const candidate = report.nodes.workspaces.find(
      (workspace) => workspace.packageName === "@repo/c"
    )

    assert.strictEqual(candidate?.support, "reference-only")
    assert.strictEqual(candidate?.qualification, "deferred")
    assert.deepEqual(candidate?.candidateDisposition, {
      issue: "[REDACTED]",
      qualification: "deferred",
      reason: "[REDACTED]",
    })
    assert.notInclude(stringifyRegistrySourceGraph(report), "HAR-test")
    assert.notInclude(stringifyRegistrySourceGraph(report), "Intentionally deferred.")
    assert.notInclude(
      report.findings.map((finding) => finding.code),
      "CANDIDATE_DISPOSITION_INVALID"
    )
  })

  it("redacts free-form candidate disposition values from every report node", () => {
    const input = fixture({ deferredCandidate: true })
    const secret = "https://candidate-user:do-not-print-this-candidate-token@example.test/HAR-1"
    const report = deriveRegistrySourceGraph({
      ...input,
      candidates: {
        ...input.candidates,
        candidates: input.candidates.candidates.map((candidate) => ({
          ...candidate,
          issue: secret,
          reason: secret,
        })),
      },
    })
    const serialized = stringifyRegistrySourceGraph(report)
    const dispositions = [
      ...report.nodes.items.map((item) => item.candidateDisposition),
      ...report.nodes.workspaces.map((workspace) => workspace.candidateDisposition),
    ].filter((candidate) => candidate !== null)

    assert.isAbove(dispositions.length, 0)
    assert.isTrue(
      dispositions.every(
        (candidate) => candidate.issue === "[REDACTED]" && candidate.reason === "[REDACTED]"
      )
    )
    assert.notInclude(serialized, secret)
    assert.notInclude(serialized, "candidate-user")
    assert.notInclude(serialized, "do-not-print-this-candidate-token")
  })

  it("lets explicit deferral veto an otherwise qualified published pack member", () => {
    const input = fixture()
    const report = deriveRegistrySourceGraph({
      ...input,
      candidates: {
        ...input.candidates,
        candidates: [
          {
            issue: "HAR-test",
            itemName: "capability-a",
            qualification: "deferred",
            reason: "Published item is intentionally deferred.",
          },
        ],
      },
    })
    const item = report.nodes.items.find((candidate) => candidate.name === "capability-a")

    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
    assert.strictEqual(item?.qualification, "deferred")
    assert.strictEqual(item?.support, "reference-only")
    assert.deepEqual(item?.itemKind === "atomic" ? item.qualifiedByPackIds : null, [])
    assert.include(
      report.findings.map((finding) => finding.code),
      "PACK_CLOSURE_INCOMPLETE"
    )
    assert.notInclude(
      report.findings.map((finding) => finding.code),
      "CANDIDATE_DISPOSITION_INVALID"
    )
  })

  it("rejects duplicate prospective source-owner item names before publication", () => {
    const input = fixture({ deferredCandidate: true })
    const report = deriveRegistrySourceGraph({
      ...input,
      classifications: [...input.classifications, classification("packages/d", "capability-c")],
      workspaces: [
        ...input.workspaces,
        {
          dependencies: [],
          lifecycleScripts: [],
          manifestPath: "packages/d/package.json",
          packageName: "@repo/d",
          sourceEntries: [{ kind: "file", path: "packages/d/package.json" }],
          sourceImports: [],
          surfaces: [],
          workspacePath: "packages/d",
        },
      ],
    })
    const codes = report.findings.map((finding) => finding.code)

    assert.include(codes, "ITEM_SOURCE_OWNER_AMBIGUOUS")
    assert.include(codes, "CANDIDATE_DISPOSITION_INVALID")
    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "qualified"
    )
  })

  it("does not assign ineligible workspaces as registry item owners", () => {
    const input = fixture()
    const report = deriveRegistrySourceGraph({
      ...input,
      classifications: input.classifications.map((entry) =>
        entry.registryItemName === "capability-a" ? { ...entry, registryEligible: false } : entry
      ),
    })
    const item = report.nodes.items.find((candidate) => candidate.name === "capability-a")

    assert.strictEqual(item?.sourceOwnerId, null)
    assert.include(
      report.findings.map((finding) => finding.code),
      "ITEM_SOURCE_OWNER_MISSING"
    )
    assert.isFalse(
      report.edges.some((edge) => edge.kind === "source-owner" && edge.from === "item:capability-a")
    )
  })

  it("redacts forbidden item metadata and rejects non-file or secret-path claims", () => {
    const input = fixture()
    const withMetadata = replaceItem(input, "capability-a", (item) => ({
      ...item,
      css: { body: { color: "do-not-print-this-css-secret" } },
      cssVars: { light: { token: "do-not-print-this-css-vars-secret" } },
      envVars: { API_TOKEN: "do-not-print-this-secret" },
      extends: "other/item",
      files: item.files.map((file, index) =>
        index === 0
          ? {
              ...file,
              content: "do-not-print-this-inline-secret",
              type: "registry:style",
            }
          : file
      ),
      registryDependencies: [...item.registryDependencies, ...item.registryDependencies],
      tailwind: { config: { content: ["do-not-print-this-tailwind-secret"] } },
    }))
    const secretPath = replaceAtomicSourcePath(
      withMetadata,
      "packages/a/src/access.ts",
      "packages/a/id_rsa"
    )
    const report = deriveRegistrySourceGraph(secretPath)
    const serialized = stringifyRegistrySourceGraph(report)
    const codes = report.findings.map((finding) => finding.code)

    assert.include(codes, "REGISTRY_INSTALL_METADATA_FORBIDDEN")
    assert.include(codes, "REGISTRY_FILE_CONTENT_FORBIDDEN")
    assert.include(codes, "REGISTRY_FILE_TYPE_INVALID")
    assert.include(codes, "REGISTRY_DEPENDENCY_DUPLICATE")
    assert.include(codes, "SOURCE_PATH_FORBIDDEN")
    assert.notInclude(serialized, "do-not-print-this-css-secret")
    assert.notInclude(serialized, "do-not-print-this-css-vars-secret")
    assert.notInclude(serialized, "do-not-print-this-secret")
    assert.notInclude(serialized, "do-not-print-this-inline-secret")
    assert.notInclude(serialized, "do-not-print-this-tailwind-secret")
    assert.include(serialized, "[REDACTED]")
  })

  it("distinguishes prefix-only Node built-ins from bare npm package names", () => {
    const extracted = extractPackageImports(
      [
        'import "fs"',
        'import "fs/promises"',
        'import "node:fs"',
        'import "node:sqlite"',
        'import "node:test/reporters"',
        'import "sqlite"',
        'import "test"',
      ].join("\n")
    )

    assert.deepEqual(extracted, ["sqlite", "test"])
  })

  it("ignores import examples in comments and literals and recognizes resolver calls", () => {
    const extracted = extractPackageImports(
      [
        '// import "comment-only"',
        '/* export { example } from "block-comment-only" */',
        "const example = 'require(\"string-literal-only\")'",
        'const template = `import("template-literal-only")`',
        'import "runtime-package/subpath"',
        'export type { RuntimeType } from "@scope/exported/types"',
        'import dependency = require("import-equals-package/subpath")',
        'type ImportedModel = import("import-type-package/subpath").Model',
        'const resolved = require.resolve("@scope/resolved/runtime")',
        'const importMetaResolved = import.meta.resolve("import-meta-resolve-package/subpath")',
        'const dynamic = import("dynamic-package")',
      ].join("\n")
    )

    assert.deepEqual(extracted, [
      "@scope/exported",
      "@scope/resolved",
      "dynamic-package",
      "import-equals-package",
      "import-meta-resolve-package",
      "import-type-package",
      "runtime-package",
    ])
  })

  it("retains relative imports and rejects only workspace escapes", () => {
    const specifiers = ["../shared.js", "../../b/src/index.js"]
    const extracted = extractPackageImports(
      specifiers.map((specifier) => `import ${JSON.stringify(specifier)}`).join("\n")
    )
    const input = fixture()
    const report = deriveRegistrySourceGraph({
      ...input,
      workspaces: input.workspaces.map((workspace) =>
        workspace.packageName === "@repo/a"
          ? {
              ...workspace,
              sourceImports: [
                ...workspace.sourceImports,
                ...specifiers.map((specifier) => ({
                  path: "packages/a/src/index.ts",
                  sourceKind: "runtime" as const,
                  specifier,
                })),
              ],
            }
          : workspace
      ),
    })
    const relativeFindings = report.findings.filter(
      (finding) =>
        finding.code === "SOURCE_IMPORT_UNDECLARED" &&
        finding.message.includes("relative path outside")
    )

    assert.deepEqual(extracted, [...specifiers].sort())
    assert.strictEqual(relativeFindings.length, 1)
    assert.strictEqual(relativeFindings[0]?.path, "packages/a/src/index.ts")
    assert.strictEqual(relativeFindings[0]?.relatedId, "workspace:@repo/a")
    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
  })

  it("does not disclose unsafe dependency specifiers, registry addresses, or metadata", () => {
    const input = fixture()
    const credentialBearingSpecifier =
      "https://registry-user:do-not-print-this-token@example.test/package.tgz"
    const credentialBearingRepository =
      "https://registry-user:do-not-print-this-token@github.com/owner/repo?access_token=do-not-print-this-query#token=do-not-print-this-fragment"
    const malformedCredentialBearingRepository = "https://registry-user:do-not-print-this-token@"
    const credentialBearingDependencyName =
      "https://dependency-user:do-not-print-this-name-token@example.test/package"
    const report = deriveRegistrySourceGraph({
      ...input,
      distribution: {
        ...input.distribution,
        repository: credentialBearingRepository,
      },
      manifests: input.manifests.map((registryManifest) => ({
        ...registryManifest,
        items: registryManifest.items.map((item) =>
          item.name === "capability-a"
            ? {
                ...item,
                author: credentialBearingSpecifier,
                categories: [credentialBearingSpecifier],
                css: { secret: credentialBearingSpecifier },
                cssVars: { light: { secret: credentialBearingSpecifier } },
                dependencies: [...(item.dependencies ?? []), credentialBearingSpecifier],
                description: credentialBearingSpecifier,
                devDependencies: [...(item.devDependencies ?? []), credentialBearingSpecifier],
                docs: credentialBearingSpecifier,
                extends: credentialBearingSpecifier,
                files: [
                  ...item.files,
                  {
                    path: credentialBearingSpecifier,
                    target: `~/${credentialBearingSpecifier}`,
                    type: "registry:file",
                  },
                ],
                meta: { endpoint: credentialBearingSpecifier },
                registryDependencies: [...item.registryDependencies, credentialBearingSpecifier],
                title: credentialBearingSpecifier,
              }
            : item
        ),
      })),
      workspaces: input.workspaces.map((workspace) =>
        workspace.packageName === "@repo/a"
          ? {
              ...workspace,
              dependencies: [
                ...workspace.dependencies,
                {
                  name: "private-package",
                  scope: "runtime",
                  specifier: credentialBearingSpecifier,
                },
                {
                  name: "uppercase-https-package",
                  scope: "runtime",
                  specifier:
                    "HTTPS://registry-user:do-not-print-this-uppercase-token@example.test/package.tgz",
                },
                {
                  name: "uppercase-git-package",
                  scope: "runtime",
                  specifier:
                    "Git+HTTPS://registry-user:do-not-print-this-git-token@example.test/repo.git",
                },
                {
                  name: credentialBearingDependencyName,
                  scope: "runtime",
                  specifier: "1.0.0",
                },
              ],
            }
          : workspace
      ),
    })
    const finding = report.findings.find(
      (candidate) => candidate.code === "WORKSPACE_DEPENDENCY_PROTOCOL_UNSAFE"
    )
    const serializedCheckOutput = JSON.stringify({
      findings: report.findings,
      schemaVersion: report.schemaVersion,
      summary: report.summary,
    })
    const serializedGraph = stringifyRegistrySourceGraph(report)
    const reportedDefinition = report.nodes.items.find(
      (item) => item.name === "capability-a"
    )?.definition
    const malformedRepositoryGraph = stringifyRegistrySourceGraph(
      deriveRegistrySourceGraph({
        ...input,
        distribution: {
          ...input.distribution,
          repository: malformedCredentialBearingRepository,
        },
      })
    )

    assert.strictEqual(
      finding?.message,
      "@repo/a uses an unsafe dependency specifier for private-package."
    )
    assert.include(
      report.findings.map((candidate) => candidate.code),
      "REGISTRY_ITEM_ADDRESS_INVALID"
    )
    assert.include(
      report.findings.map((candidate) => candidate.code),
      "ITEM_NPM_DEPENDENCY_UNDECLARED"
    )
    assert.include(
      report.findings.map((candidate) => candidate.code),
      "WORKSPACE_DEPENDENCY_NAME_INVALID"
    )
    assert.include(
      report.findings.map((candidate) => candidate.code),
      "SOURCE_PATH_TRAVERSAL"
    )
    assert.strictEqual(report.catalog.repository, "https://github.com/owner/repo")
    assert.deepInclude(reportedDefinition ?? {}, {
      author: "[REDACTED]",
      categories: ["[REDACTED]"],
      description: "[REDACTED]",
      docs: "[REDACTED]",
      title: "[REDACTED]",
    })
    assert.notInclude(serializedCheckOutput, credentialBearingSpecifier)
    assert.notInclude(serializedCheckOutput, "registry-user")
    assert.notInclude(serializedCheckOutput, "do-not-print-this-token")
    assert.notInclude(serializedGraph, credentialBearingSpecifier)
    assert.notInclude(serializedGraph, credentialBearingRepository)
    assert.notInclude(serializedGraph, credentialBearingDependencyName)
    assert.notInclude(serializedGraph, "registry-user")
    assert.notInclude(serializedGraph, "do-not-print-this-token")
    assert.notInclude(serializedGraph, "do-not-print-this-query")
    assert.notInclude(serializedGraph, "do-not-print-this-fragment")
    assert.notInclude(serializedGraph, "do-not-print-this-uppercase-token")
    assert.notInclude(serializedGraph, "do-not-print-this-git-token")
    assert.notInclude(serializedGraph, "do-not-print-this-name-token")
    assert.isFalse(
      report.nodes.npmPackages.some(
        (dependency) => dependency.packageName === credentialBearingDependencyName
      )
    )
    assert.deepEqual(
      report.edges.flatMap((edge) =>
        edge.kind === "npm-dependency" &&
        ["npm:uppercase-git-package", "npm:uppercase-https-package"].includes(edge.to)
          ? [edge.specifier]
          : []
      ),
      ["[REDACTED]", "[REDACTED]"]
    )
    assert.include(serializedGraph, "[REDACTED]")
    assert.notInclude(malformedRepositoryGraph, malformedCredentialBearingRepository)
    assert.notInclude(malformedRepositoryGraph, "registry-user")
    assert.notInclude(malformedRepositoryGraph, "do-not-print-this-token")
    assert.include(malformedRepositoryGraph, '"repository":"[REDACTED]"')
  })

  it("rejects relative, tarball, and shorthand non-registry dependency specifiers", () => {
    const localDependencies = [
      { name: "local-folder-package", specifier: "./vendor/package" },
      { name: "local-tarball-package", specifier: "./vendor/package.tgz" },
      { name: "bare-tarball-package", specifier: "vendor.tgz" },
      { name: "nested-tarball-package", specifier: "vendor/package.tar.gz" },
      { name: "shorthand-git-package", specifier: "owner/repository" },
    ]
    const input = replaceItem(fixture(), "capability-a", (item) => ({
      ...item,
      dependencies: localDependencies.map((dependency) => dependency.name),
    }))
    const report = deriveRegistrySourceGraph({
      ...input,
      workspaces: input.workspaces.map((workspace) =>
        workspace.packageName === "@repo/a"
          ? {
              ...workspace,
              dependencies: [
                ...workspace.dependencies,
                ...localDependencies.map((dependency) => ({
                  ...dependency,
                  scope: "runtime" as const,
                })),
              ],
            }
          : workspace
      ),
    })

    assert.deepEqual(
      report.findings
        .filter((finding) => finding.code === "WORKSPACE_DEPENDENCY_PROTOCOL_UNSAFE")
        .map((finding) => finding.message),
      localDependencies
        .map((dependency) => `@repo/a uses an unsafe dependency specifier for ${dependency.name}.`)
        .sort()
    )
    assert.deepEqual(
      report.edges.flatMap((edge) =>
        edge.kind === "npm-dependency" &&
        localDependencies.some((dependency) => edge.to === `npm:${dependency.name}`)
          ? [edge.specifier]
          : []
      ),
      localDependencies.map(() => "[REDACTED]")
    )
    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
  })

  it("blocks pack qualification when a hard repository invariant touches its closure", () => {
    const input = fixture()
    const report = deriveRegistrySourceGraph({
      ...input,
      invariantFindings: [
        {
          code: "INTENTIONALLY_ABSENT_SURFACE_PRESENT",
          workspacePath: "packages/a",
        },
      ],
    })

    assert.deepInclude(report.findings, {
      code: "REPOSITORY_INVARIANT_VIOLATION",
      itemId: null,
      message:
        "Repository invariant INTENTIONALLY_ABSENT_SURFACE_PRESENT blocks registry qualification.",
      path: "packages/a",
      relatedId: null,
    })
    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
  })

  it("retains and rejects absolute or local-file source imports", () => {
    const specifiers = [
      "/Users/example/.codex/worktrees/1234/harness-template/packages/b/src/index.ts",
      "C:/worktrees/1234/harness-template/packages/b/src/index.ts",
      "file:///Users/example/sibling/packages/b/src/index.ts",
    ]
    const extracted = extractPackageImports(
      specifiers.map((specifier) => `import ${JSON.stringify(specifier)}`).join("\n")
    )
    const input = fixture()
    const report = deriveRegistrySourceGraph({
      ...input,
      workspaces: input.workspaces.map((workspace) =>
        workspace.packageName === "@repo/a"
          ? {
              ...workspace,
              sourceImports: specifiers.map((specifier) => ({
                path: "packages/a/src/access.ts",
                sourceKind: "runtime" as const,
                specifier,
              })),
            }
          : workspace
      ),
    })

    assert.deepEqual(extracted, [...specifiers].sort())
    assert.strictEqual(
      report.findings.filter((finding) => finding.code === "SOURCE_IMPORT_UNDECLARED").length,
      specifiers.length
    )
    assert.strictEqual(
      report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
  })

  it("closes compatible-consumer configuration prerequisites transitively", () => {
    const report = deriveRegistrySourceGraph(fixtureWithTransitivePrerequisites())
    const pack = report.packs.find((candidate) => candidate.itemName === "pack-test")
    const prerequisiteById = new Map(
      report.consumerPrerequisites.map((prerequisite) => [prerequisite.workspaceId, prerequisite])
    )

    assert.deepEqual(pack?.consumerPrerequisiteWorkspaceIds, [
      "workspace:@repo/typescript-config",
      "workspace:@repo/vitest-config",
    ])
    assert.deepEqual(
      report.consumerPrerequisites.map((prerequisite) => prerequisite.workspaceId),
      ["workspace:@repo/typescript-config", "workspace:@repo/vitest-config"]
    )
    assert.deepEqual(
      prerequisiteById.get("workspace:@repo/typescript-config")?.requiredByWorkspaceIds,
      ["workspace:@repo/vitest-config"]
    )
    assert.deepEqual(
      prerequisiteById.get("workspace:@repo/vitest-config")?.requiredByWorkspaceIds,
      ["workspace:@repo/a"]
    )
  })

  it("serializes deterministically under input reordering", () => {
    const input = fixture({ deferredCandidate: true })
    const reversed: RegistrySourceInputs = {
      ...input,
      candidates: {
        ...input.candidates,
        candidates: [...input.candidates.candidates].reverse(),
      },
      classifications: [...input.classifications].reverse(),
      distribution: {
        ...input.distribution,
        registryItems: [...input.distribution.registryItems].reverse(),
      },
      manifests: [...input.manifests].reverse(),
      provenances: [...input.provenances].reverse(),
      workspaces: [...input.workspaces].reverse(),
    }

    assert.strictEqual(
      stringifyRegistrySourceGraph(deriveRegistrySourceGraph(input)),
      stringifyRegistrySourceGraph(deriveRegistrySourceGraph(reversed))
    )
  })

  it("rejects raw non-portable paths and allows only exact pack provenance under .harness", () => {
    const input = fixture()
    const unsafeClassification = deriveRegistrySourceGraph({
      ...input,
      classifications: input.classifications.map((entry, index) =>
        index === 0 ? { ...entry, workspacePath: "packages\\a" } : entry
      ),
    })

    for (const unsafePath of [
      "packages\\a\\package.json",
      "packages/./a/package.json",
      "packages/.npmrc.",
      "packages/.codex./state.json",
      "packages/name ",
      "packages/file:stream",
      "packages/CON",
      "packages/con.txt",
    ]) {
      assert.isFalse(isSafeRegistryRelativePath(unsafePath))
    }
    assert.include(
      unsafeClassification.findings.map((finding) => finding.code),
      "SOURCE_PATH_TRAVERSAL"
    )
    assert.strictEqual(
      unsafeClassification.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
      "candidate"
    )
    assert.isTrue(isForbiddenRegistrySourcePath("registry.json"))
    assert.isTrue(isForbiddenRegistryInstallTarget(".npmrc."))
    assert.isTrue(isForbiddenRegistryInstallTarget(".codex./state.json"))
    assert.isTrue(
      isForbiddenRegistryInstallTarget(".harness/registry/evil.json", {
        allowPackProvenance: true,
      })
    )
    assert.isFalse(
      isForbiddenRegistryInstallTarget(".harness/registry/pack-agent-contracts.source.json", {
        allowPackProvenance: true,
      })
    )
  })

  it.effect("fails closed before reading a symlinked registry document", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-root-"))
        const outside = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-outside-"))
        fs.writeFileSync(path.join(outside, "sentinel.json"), "{ definitely-not-json")
        fs.symlinkSync(path.join(outside, "sentinel.json"), path.join(root, "registry.json"))
        return { outside, root }
      }),
      ({ root }) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))

          assert.strictEqual(error._tag, "RegistrySourceGraphError")
          assert.strictEqual(error.code, "REGISTRY_SOURCE_PATH_UNSAFE")
        }),
      ({ outside, root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
          fs.rmSync(outside, { force: true, recursive: true })
        })
    )
  )

  it.effect("bounds schema decode errors without retaining rejected values", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-schema-"))
        const secret = "do-not-print-this-schema-token"
        fs.writeFileSync(
          path.join(root, "registry.json"),
          JSON.stringify({
            include: [{ credential: secret }],
          })
        )
        return { root, secret }
      }),
      ({ root, secret }) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          const serialized = JSON.stringify(error)

          assert.strictEqual(error._tag, "RegistrySourceGraphError")
          assert.strictEqual(error.code, "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED")
          assert.strictEqual(error.message, "Registry source document is invalid: registry.json.")
          assert.notInclude(serialized, secret)
          assert.notInclude(String(error.cause), secret)
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("rejects noncanonical item names before graph or check output", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-item-name-"))
        const credentialBearingName =
          "https://registry-user:do-not-print-this-item-name-token@example.test/package"
        fs.writeFileSync(
          path.join(root, "registry.json"),
          JSON.stringify({
            items: [
              {
                name: credentialBearingName,
                type: "registry:item",
              },
            ],
          })
        )
        return { credentialBearingName, root }
      }),
      ({ credentialBearingName, root }) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          const graphCommandOutput = JSON.stringify(error)
          const checkCommandOutput = error.message

          assert.strictEqual(error._tag, "RegistrySourceGraphError")
          assert.strictEqual(error.code, "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED")
          assert.strictEqual(error.filePath, "registry.json")
          assert.strictEqual(error.message, "Registry source document is invalid: registry.json.")
          assert.notInclude(graphCommandOutput, credentialBearingName)
          assert.notInclude(graphCommandOutput, "registry-user")
          assert.notInclude(graphCommandOutput, "do-not-print-this-item-name-token")
          assert.notInclude(checkCommandOutput, credentialBearingName)
          assert.notInclude(checkCommandOutput, "registry-user")
          assert.notInclude(checkCommandOutput, "do-not-print-this-item-name-token")
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("rejects noncanonical candidate item names before graph or check output", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-candidate-name-"))
        const repositoryRoot = path.resolve(process.cwd(), "../..")
        const credentialBearingName =
          "https://candidate-user:do-not-print-this-candidate-token@example.test/package"
        fs.mkdirSync(path.join(root, "registry"))
        fs.writeFileSync(path.join(root, "registry.json"), JSON.stringify({ items: [] }))
        fs.copyFileSync(
          path.join(repositoryRoot, "repository.classification.json"),
          path.join(root, "repository.classification.json")
        )
        fs.copyFileSync(
          path.join(repositoryRoot, "distribution.json"),
          path.join(root, "distribution.json")
        )
        fs.writeFileSync(
          path.join(root, "registry/candidates.json"),
          JSON.stringify({
            candidates: [
              {
                itemName: credentialBearingName,
                qualification: "reference-only",
                reason: "Not yet distributed.",
              },
            ],
            defaultQualification: "reference-only",
            schemaVersion: 1,
          })
        )
        return { credentialBearingName, root }
      }),
      ({ credentialBearingName, root }) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          const graphCommandOutput = JSON.stringify(error)
          const checkCommandOutput = error.message

          assert.strictEqual(error._tag, "RegistrySourceGraphError")
          assert.strictEqual(error.code, "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED")
          assert.strictEqual(error.filePath, "registry/candidates.json")
          assert.strictEqual(
            error.message,
            "Registry source document is invalid: registry/candidates.json."
          )
          assert.notInclude(graphCommandOutput, credentialBearingName)
          assert.notInclude(graphCommandOutput, "candidate-user")
          assert.notInclude(graphCommandOutput, "do-not-print-this-candidate-token")
          assert.notInclude(checkCommandOutput, credentialBearingName)
          assert.notInclude(checkCommandOutput, "candidate-user")
          assert.notInclude(checkCommandOutput, "do-not-print-this-candidate-token")
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("rejects noncanonical classification and distribution item names before output", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-source-names-"))
        const credentialBearingName =
          "https://source-user:do-not-print-this-source-token@example.test/package"
        const classifiedWorkspace = {
          classificationStatus: "classified" as const,
          distributionRole: "capability",
          implementationKind: "durable-primitive",
          installationStatus: "optional",
          maturity: "durable",
          registry: {
            eligible: true,
            itemName: credentialBearingName,
          },
          workspace: "packages/fixture",
        }
        const classificationDocument = {
          schemaVersion: 1 as const,
          workspaces: [classifiedWorkspace],
        }
        const fixtureDistributionItem = {
          installedPath: "packages/fixture/source-provenance.json",
          itemName: "capability-fixture",
          sourcePath: "packages/fixture/source-provenance.json",
        }
        const distributionDocument = {
          catalogVersion: "1.0.0",
          license: "UNLICENSED",
          registryItems: [fixtureDistributionItem],
          releaseTag: "v1.0.0",
          repository: "owner/repository",
          schemaVersion: 1,
        }
        fs.mkdirSync(path.join(root, "registry"))
        fs.writeFileSync(path.join(root, "registry.json"), JSON.stringify({ items: [] }))
        fs.writeFileSync(
          path.join(root, "registry/candidates.json"),
          JSON.stringify({
            candidates: [],
            defaultQualification: "reference-only",
            schemaVersion: 1,
          })
        )
        return {
          classifiedWorkspace,
          classificationDocument,
          credentialBearingName,
          fixtureDistributionItem,
          distributionDocument,
          root,
        }
      }),
      ({
        classifiedWorkspace,
        classificationDocument,
        credentialBearingName,
        fixtureDistributionItem,
        distributionDocument,
        root,
      }) =>
        Effect.gen(function* () {
          fs.writeFileSync(
            path.join(root, "repository.classification.json"),
            JSON.stringify(classificationDocument)
          )
          fs.writeFileSync(
            path.join(root, "distribution.json"),
            JSON.stringify(distributionDocument)
          )

          const classificationError = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          assertRejectedSourceValue(
            classificationError,
            "repository.classification.json",
            credentialBearingName,
            "source-user",
            "do-not-print-this-source-token"
          )

          classifiedWorkspace.registry.itemName = "capability-fixture"
          fixtureDistributionItem.itemName = credentialBearingName
          fs.writeFileSync(
            path.join(root, "repository.classification.json"),
            JSON.stringify(classificationDocument)
          )
          fs.writeFileSync(
            path.join(root, "distribution.json"),
            JSON.stringify(distributionDocument)
          )

          const distributionError = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          assertRejectedSourceValue(
            distributionError,
            "distribution.json",
            credentialBearingName,
            "source-user",
            "do-not-print-this-source-token"
          )
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("retains nested registry sources and imports hard repository invariant findings", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => createRegistrySourceLoaderFixture({ intentionallyAbsentAccess: true })),
      ({ root }) =>
        Effect.gen(function* () {
          const inputs = yield* loadRegistrySourceInputsEffect({ root })
          const workspace = inputs.workspaces.find(
            (candidate) => candidate.workspacePath === "packages/fixture"
          )

          assert.deepEqual(
            workspace?.sourceEntries.map((entry) => entry.path),
            [
              "packages/fixture/package.json",
              "packages/fixture/src/access.ts",
              "packages/fixture/src/registry.json",
            ]
          )
          assert.deepEqual(inputs.invariantFindings, [
            {
              code: "INTENTIONALLY_ABSENT_SURFACE_PRESENT",
              workspacePath: "packages/fixture",
            },
          ])
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("rejects noncanonical workspace package names before graph output", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const fixtureRoot = createRegistrySourceLoaderFixture()
        const credentialBearingName =
          "https://workspace-user:do-not-print-this-workspace-token@example.test/package"
        fs.writeFileSync(
          path.join(fixtureRoot.root, "packages/fixture/package.json"),
          JSON.stringify({ name: credentialBearingName })
        )
        return { ...fixtureRoot, credentialBearingName }
      }),
      ({ credentialBearingName, root }) =>
        Effect.gen(function* () {
          const error = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))

          assertRejectedSourceValue(
            error,
            "packages/fixture/package.json",
            credentialBearingName,
            "workspace-user",
            "do-not-print-this-workspace-token"
          )
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("rejects noncanonical catalog versions and release tags before graph output", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const fixtureRoot = createRegistrySourceLoaderFixture()
        const credentialBearingCatalog =
          "https://catalog-user:do-not-print-this-catalog-token@example.test/version"
        const credentialBearingRelease =
          "https://release-user:do-not-print-this-release-token@example.test/tag"
        return {
          ...fixtureRoot,
          credentialBearingCatalog,
          credentialBearingRelease,
        }
      }),
      ({ credentialBearingCatalog, credentialBearingRelease, distribution, root }) =>
        Effect.gen(function* () {
          fs.writeFileSync(
            path.join(root, "distribution.json"),
            JSON.stringify({ ...distribution, catalogVersion: credentialBearingCatalog })
          )
          const catalogError = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          assertRejectedSourceValue(
            catalogError,
            "distribution.json",
            credentialBearingCatalog,
            "catalog-user",
            "do-not-print-this-catalog-token"
          )

          fs.writeFileSync(
            path.join(root, "distribution.json"),
            JSON.stringify({ ...distribution, releaseTag: credentialBearingRelease })
          )
          const releaseError = yield* Effect.flip(loadRegistrySourceInputsEffect({ root }))
          assertRejectedSourceValue(
            releaseError,
            "distribution.json",
            credentialBearingRelease,
            "release-user",
            "do-not-print-this-release-token"
          )
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect("discovers every pnpm dependency lifecycle hook before qualification", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const fixtureRoot = createRegistrySourceLoaderFixture()
        const scripts = {
          install: "node install.js",
          postinstall: "node postinstall.js",
          postprepare: "node postprepare.js",
          preinstall: "node preinstall.js",
          prepare: "node prepare.js",
          preprepare: "node preprepare.js",
        }
        fs.writeFileSync(
          path.join(fixtureRoot.root, "packages/fixture/package.json"),
          JSON.stringify({ name: "@repo/fixture", scripts })
        )
        return fixtureRoot
      }),
      ({ root }) =>
        Effect.gen(function* () {
          const inputs = yield* loadRegistrySourceInputsEffect({ root })

          assert.deepEqual(inputs.workspaces[0]?.lifecycleScripts, [
            "preinstall",
            "install",
            "postinstall",
            "preprepare",
            "prepare",
            "postprepare",
          ])
        }),
      ({ root }) =>
        Effect.sync(() => {
          fs.rmSync(root, { force: true, recursive: true })
        })
    )
  )

  it.effect(
    "classifies root and bin source as runtime while reserving configs for development",
    () =>
      Effect.acquireUseRelease(
        Effect.sync(() => {
          const fixtureRoot = createRegistrySourceLoaderFixture()
          fs.mkdirSync(path.join(fixtureRoot.root, "packages/fixture/bin"))
          fs.writeFileSync(
            path.join(fixtureRoot.root, "packages/fixture/package.json"),
            JSON.stringify({
              bin: "./bin/cli.ts",
              devDependencies: {
                "bin-runtime-dependency": "^1.0.0",
                "config-development-dependency": "^1.0.0",
                "root-runtime-dependency": "^1.0.0",
              },
              exports: {
                ".": "./entry.ts",
              },
              name: "@repo/fixture",
            })
          )
          fs.writeFileSync(
            path.join(fixtureRoot.root, "packages/fixture/entry.ts"),
            'import "root-runtime-dependency"\n'
          )
          fs.writeFileSync(
            path.join(fixtureRoot.root, "packages/fixture/bin/cli.ts"),
            'import "bin-runtime-dependency"\n'
          )
          fs.writeFileSync(
            path.join(fixtureRoot.root, "packages/fixture/vitest.config.ts"),
            'import "config-development-dependency"\n'
          )
          return fixtureRoot
        }),
        ({ root }) =>
          Effect.gen(function* () {
            const inputs = yield* loadRegistrySourceInputsEffect({ root })
            const workspace = inputs.workspaces.find(
              (candidate) => candidate.workspacePath === "packages/fixture"
            )
            const importsByPath = new Map(
              workspace?.sourceImports.map((sourceImport) => [sourceImport.path, sourceImport]) ??
                []
            )

            assert.strictEqual(
              importsByPath.get("packages/fixture/entry.ts")?.sourceKind,
              "runtime"
            )
            assert.strictEqual(
              importsByPath.get("packages/fixture/bin/cli.ts")?.sourceKind,
              "runtime"
            )
            assert.strictEqual(
              importsByPath.get("packages/fixture/vitest.config.ts")?.sourceKind,
              "test"
            )

            const input = fixture()
            const report = deriveRegistrySourceGraph({
              ...input,
              workspaces: input.workspaces.map((candidate) =>
                candidate.packageName === "@repo/a" && workspace !== undefined
                  ? {
                      ...candidate,
                      dependencies: [...candidate.dependencies, ...workspace.dependencies],
                      sourceImports: [
                        ...candidate.sourceImports,
                        ...workspace.sourceImports.map((sourceImport) => ({
                          ...sourceImport,
                          path: sourceImport.path.replace("packages/fixture", "packages/a"),
                        })),
                      ],
                    }
                  : candidate
              ),
            })
            const runtimeFindings = report.findings.filter(
              (finding) => finding.code === "SOURCE_IMPORT_UNDECLARED"
            )

            assert.deepEqual(
              runtimeFindings.map((finding) => finding.path),
              ["packages/a/bin/cli.ts", "packages/a/entry.ts"]
            )
            assert.strictEqual(
              report.packs.find((pack) => pack.itemName === "pack-test")?.qualification,
              "candidate"
            )
          }),
        ({ root }) =>
          Effect.sync(() => {
            fs.rmSync(root, { force: true, recursive: true })
          })
      )
  )
})

function assertRejectedSourceValue(
  error: {
    readonly _tag: string
    readonly code: string
    readonly filePath: string | null
    readonly message: string
  },
  filePath: string,
  credentialBearingName: string,
  credentialUser: string,
  credentialToken: string
) {
  const graphCommandOutput = JSON.stringify(error)
  const checkCommandOutput = error.message

  assert.strictEqual(error._tag, "RegistrySourceGraphError")
  assert.strictEqual(error.code, "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED")
  assert.strictEqual(error.filePath, filePath)
  assert.strictEqual(error.message, `Registry source document is invalid: ${filePath}.`)
  assert.notInclude(graphCommandOutput, credentialBearingName)
  assert.notInclude(graphCommandOutput, credentialUser)
  assert.notInclude(graphCommandOutput, credentialToken)
  assert.notInclude(checkCommandOutput, credentialBearingName)
  assert.notInclude(checkCommandOutput, credentialUser)
  assert.notInclude(checkCommandOutput, credentialToken)
}

function createRegistrySourceLoaderFixture(
  options: { readonly intentionallyAbsentAccess?: boolean } = {}
) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "registry-graph-loader-"))
  const distribution = {
    catalogVersion: "1.0.0",
    license: "UNLICENSED",
    registryItems: [],
    releaseTag: "v1.0.0",
    repository: "https://github.com/owner/repo",
    schemaVersion: 2,
  }
  fs.mkdirSync(path.join(root, "apps"), { recursive: true })
  fs.mkdirSync(path.join(root, "registry"), { recursive: true })
  fs.mkdirSync(path.join(root, "packages/fixture/src"), { recursive: true })
  fs.writeFileSync(
    path.join(root, "registry.json"),
    JSON.stringify({ include: ["packages/fixture/registry.json"], items: [] })
  )
  fs.writeFileSync(
    path.join(root, "registry/candidates.json"),
    JSON.stringify({
      candidates: [],
      defaultQualification: "reference-only",
      schemaVersion: 1,
    })
  )
  fs.writeFileSync(
    path.join(root, "repository.classification.json"),
    JSON.stringify({
      schemaVersion: 1,
      workspaces: [
        {
          classificationStatus: "classified",
          distributionRole: "capability",
          implementationKind: "durable-primitive",
          installationStatus: "optional",
          intentionallyAbsentSurfaces: options.intentionallyAbsentAccess === true ? ["access"] : [],
          maturity: "durable",
          registry: { eligible: false },
          workspace: "packages/fixture",
        },
      ],
    })
  )
  fs.writeFileSync(path.join(root, "distribution.json"), JSON.stringify(distribution))
  fs.writeFileSync(
    path.join(root, "packages/fixture/package.json"),
    JSON.stringify({ name: "@repo/fixture" })
  )
  fs.writeFileSync(path.join(root, "packages/fixture/registry.json"), JSON.stringify({ items: [] }))
  fs.writeFileSync(
    path.join(root, "packages/fixture/src/access.ts"),
    "export const access = true\n"
  )
  fs.writeFileSync(
    path.join(root, "packages/fixture/src/registry.json"),
    JSON.stringify({ nested: true })
  )

  return { distribution, root }
}

type FixtureOptions = {
  readonly cycle?: boolean
  readonly deferredCandidate?: boolean
  readonly duplicateItem?: boolean
  readonly missingEdge?: boolean
  readonly sourceSymlink?: boolean
  readonly sourceTraversal?: boolean
  readonly targetCollision?: boolean
  readonly undeclaredImport?: boolean
}

function fixture(options: FixtureOptions = {}): RegistrySourceInputs {
  const aFiles = [
    registryFile("package.json", "packages/a/package.json"),
    registryFile("source-provenance.json", "packages/a/source-provenance.json"),
    options.sourceTraversal === true
      ? registryFile("../outside.txt", "packages/a/outside.txt")
      : registryFile("src/access.ts", "packages/a/src/access.ts"),
  ]
  const bFiles = [
    registryFile(
      "package.json",
      options.targetCollision === true ? "packages/a/package.json" : "packages/b/package.json"
    ),
    registryFile("source-provenance.json", "packages/b/source-provenance.json"),
    registryFile("src/index.ts", "packages/b/src/index.ts"),
  ]
  const aDefinition = itemDefinition(
    "capability-a",
    options.missingEdge === true ? [] : ["owner/repo/capability-b"],
    aFiles
  )
  const bDefinition = itemDefinition(
    "capability-b",
    options.cycle === true ? ["owner/repo/capability-a"] : [],
    bFiles
  )
  const manifests: RegistryManifestInput[] = [
    {
      fileKind: "file",
      includePaths: [
        "packages/a/registry.json",
        "packages/b/registry.json",
        "registry/packs/registry.json",
      ],
      items: [],
      manifestPath: "registry.json",
    },
    manifest("packages/a/registry.json", [aDefinition]),
    manifest("packages/b/registry.json", [bDefinition]),
    manifest("registry/packs/registry.json", [
      itemDefinition(
        "pack-test",
        ["owner/repo/capability-a"],
        [
          registryFile(
            "pack-test-source-provenance.json",
            ".harness/registry/pack-test.source.json"
          ),
        ]
      ),
    ]),
  ]
  if (options.duplicateItem === true) {
    manifests.push(manifest("packages/a-duplicate/registry.json", [aDefinition]))
  }

  const workspaces: RegistryWorkspaceManifestInput[] = [
    {
      dependencies: [{ name: "@repo/b", scope: "runtime", specifier: "workspace:*" }],
      lifecycleScripts: [],
      manifestPath: "packages/a/package.json",
      packageName: "@repo/a",
      sourceEntries: [
        { kind: "file", path: "packages/a/package.json" },
        {
          kind: options.sourceSymlink === true ? "symlink" : "file",
          path: "packages/a/source-provenance.json",
        },
        { kind: "file", path: "packages/a/src/access.ts" },
      ],
      sourceImports: [
        {
          path: "packages/a/src/access.ts",
          sourceKind: "runtime",
          specifier: options.undeclaredImport === true ? "left-pad" : "@repo/b",
        },
      ],
      surfaces: [
        {
          evidencePaths: ["packages/a/src/access.ts"],
          name: "access",
          status: "present",
        },
      ],
      workspacePath: "packages/a",
    },
    {
      dependencies:
        options.cycle === true
          ? [{ name: "@repo/a", scope: "runtime", specifier: "workspace:*" }]
          : [],
      lifecycleScripts: [],
      manifestPath: "packages/b/package.json",
      packageName: "@repo/b",
      sourceEntries: [
        { kind: "file", path: "packages/b/package.json" },
        { kind: "file", path: "packages/b/source-provenance.json" },
        { kind: "file", path: "packages/b/src/index.ts" },
      ],
      sourceImports: [],
      surfaces: [],
      workspacePath: "packages/b",
    },
  ]
  const classifications: RegistrySourceInputs["classifications"][number][] = [
    classification("packages/a", "capability-a", ["access"]),
    classification("packages/b", "capability-b"),
  ]

  if (options.deferredCandidate === true) {
    workspaces.push({
      dependencies: [],
      lifecycleScripts: [],
      manifestPath: "packages/c/package.json",
      packageName: "@repo/c",
      sourceEntries: [{ kind: "file", path: "packages/c/package.json" }],
      sourceImports: [],
      surfaces: [],
      workspacePath: "packages/c",
    })
    classifications.push(classification("packages/c", "capability-c"))
  }

  return {
    candidates: {
      candidates:
        options.deferredCandidate === true
          ? [
              {
                issue: "HAR-test",
                itemName: "capability-c",
                qualification: "deferred",
                reason: "Intentionally deferred.",
              },
            ]
          : [],
      defaultQualification: "reference-only",
      schemaVersion: 1,
    },
    classifications,
    distribution: {
      catalogVersion: "1.2.3",
      license: "UNLICENSED",
      registryItems: [
        distributionItem("capability-a", "packages/a/source-provenance.json"),
        distributionItem("capability-b", "packages/b/source-provenance.json"),
        distributionItem(
          "pack-test",
          "registry/packs/pack-test-source-provenance.json",
          ".harness/registry/pack-test.source.json"
        ),
      ],
      releaseTag: "v1.2.3",
      repository: "https://github.com/owner/repo",
      schemaVersion: 2,
    },
    invariantFindings: [],
    manifests,
    provenances: [
      provenance("capability-a", "packages/a/source-provenance.json"),
      provenance("capability-b", "packages/b/source-provenance.json"),
      provenance("pack-test", "registry/packs/pack-test-source-provenance.json"),
    ],
    rootManifestPath: "registry.json",
    workspaces,
  }
}

function classification(
  workspacePath: string,
  registryItemName: string,
  requiredSurfaces: readonly string[] = []
): RegistrySourceInputs["classifications"][number] {
  return {
    classificationStatus: "classified",
    distributionRole: "capability",
    implementationKind: "durable-primitive",
    installationStatus: "optional",
    intentionallyAbsentSurfaces: [],
    maturity: "durable",
    registryEligible: true,
    registryItemName,
    requiredSurfaces,
    workspacePath,
  }
}

function manifest(
  manifestPath: string,
  items: readonly RegistryItemDefinition[]
): RegistryManifestInput {
  return { fileKind: "file", includePaths: [], items, manifestPath }
}

function itemDefinition(
  name: string,
  registryDependencies: readonly string[],
  files: RegistryItemDefinition["files"]
): RegistryItemDefinition {
  return {
    description: `${name} fixture`,
    docs: "Fixture item.",
    files,
    name,
    registryDependencies,
    title: name,
    type: "registry:item",
  }
}

function registryFile(sourcePath: string, targetPath: string) {
  return {
    path: sourcePath,
    target: `~/${targetPath}`,
    type: "registry:file",
  }
}

function distributionItem(itemName: string, sourcePath: string, installedPath = sourcePath) {
  return { installedPath, itemName, sourcePath }
}

function provenance(itemName: string, sourcePath: string) {
  return {
    catalogVersion: "1.2.3",
    fileKind: "file" as const,
    itemName,
    license: "UNLICENSED",
    releaseTag: "v1.2.3",
    repository: "https://github.com/owner/repo",
    schemaVersion: 1,
    sourcePath,
  }
}

function replaceItem(
  input: RegistrySourceInputs,
  itemName: string,
  update: (item: RegistryItemDefinition) => RegistryItemDefinition
): RegistrySourceInputs {
  return {
    ...input,
    manifests: input.manifests.map((registryManifest) => ({
      ...registryManifest,
      items: registryManifest.items.map((item) => (item.name === itemName ? update(item) : item)),
    })),
  }
}

function replaceAtomicSourcePath(
  input: RegistrySourceInputs,
  from: string,
  to: string
): RegistrySourceInputs {
  const fromRelative = from.slice("packages/a/".length)
  const toRelative = to.slice("packages/a/".length)

  return {
    ...input,
    manifests: input.manifests.map((registryManifest) => ({
      ...registryManifest,
      items: registryManifest.items.map((item) => ({
        ...item,
        files: item.files.map((file) =>
          registryManifest.manifestPath === "packages/a/registry.json" && file.path === fromRelative
            ? { ...file, path: toRelative, target: `~/${to}` }
            : file
        ),
      })),
    })),
    workspaces: input.workspaces.map((workspace) =>
      workspace.packageName === "@repo/a"
        ? {
            ...workspace,
            sourceEntries: workspace.sourceEntries.map((entry) =>
              entry.path === from ? { ...entry, path: to } : entry
            ),
          }
        : workspace
    ),
  }
}

function fixtureWithTransitivePrerequisites(): RegistrySourceInputs {
  const input = fixture()
  const a = input.workspaces.find((workspace) => workspace.packageName === "@repo/a")

  if (a === undefined) {
    throw new Error("Fixture workspace @repo/a is missing.")
  }

  const configurationClassification = (
    workspacePath: string
  ): RegistrySourceInputs["classifications"][number] => ({
    classificationStatus: "classified",
    distributionRole: "kernel",
    implementationKind: "configuration",
    installationStatus: "core",
    intentionallyAbsentSurfaces: [],
    maturity: "production-shaped",
    registryEligible: false,
    requiredSurfaces: [],
    workspacePath,
  })
  const typescriptConfig: RegistryWorkspaceManifestInput = {
    dependencies: [],
    lifecycleScripts: [],
    manifestPath: "packages/typescript-config/package.json",
    packageName: "@repo/typescript-config",
    sourceEntries: [{ kind: "file", path: "packages/typescript-config/package.json" }],
    sourceImports: [],
    surfaces: [],
    workspacePath: "packages/typescript-config",
  }
  const vitestConfig: RegistryWorkspaceManifestInput = {
    dependencies: [
      {
        name: "@repo/typescript-config",
        scope: "runtime",
        specifier: "workspace:*",
      },
    ],
    lifecycleScripts: [],
    manifestPath: "packages/vitest-config/package.json",
    packageName: "@repo/vitest-config",
    sourceEntries: [{ kind: "file", path: "packages/vitest-config/package.json" }],
    sourceImports: [],
    surfaces: [],
    workspacePath: "packages/vitest-config",
  }

  return {
    ...input,
    classifications: [
      ...input.classifications,
      configurationClassification("packages/typescript-config"),
      configurationClassification("packages/vitest-config"),
    ],
    workspaces: [
      ...input.workspaces.filter((workspace) => workspace.packageName !== "@repo/a"),
      {
        ...a,
        dependencies: [
          ...a.dependencies,
          {
            name: "@repo/vitest-config",
            scope: "development-prerequisite",
            specifier: "workspace:*",
          },
        ],
      },
      typescriptConfig,
      vitestConfig,
    ],
  }
}
