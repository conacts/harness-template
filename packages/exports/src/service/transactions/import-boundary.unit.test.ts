import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import ts from "typescript"
import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))
const allowedExternalTransactionImports = new Set([
  resolve(transactionDirectory, "../../errors.js"),
  resolve(transactionDirectory, "../../repository/drizzle.js"),
  resolve(transactionDirectory, "../../repository/types.js"),
])
const allowedRuntimeTransactionImports = new Set(["@repo/audit", "@repo/db/transaction", "effect"])
const forbiddenDependencyAccessors = new Set([
  "createExportCompletionStorageObjectEligibilityPredicate",
  "createExportStorageCleanupRequestEffect",
  "deleteStorageObjectEffect",
  "dispatchExportStorageCleanupRequestEffect",
  "getExportStorageCleanupRequestEffect",
  "listReadyExportStorageCleanupRequestsEffect",
  "markExportStorageCleanupRequestCompletedEffect",
  "markExportStorageCleanupRequestRetryableEffect",
  "renderer",
  "renderEffect",
  "require",
  "requestUploadedExportStorageCleanupEffect",
  "reserveStorageObjectEffect",
  "sourceResourceValidator",
  "sourceResources",
  "storage",
  "storageService",
  "uploadReservedStorageObjectEffect",
])
const forbiddenLocalPathSegment =
  /(?:^|\/)(?:cleanup|materialization|providers?|renderers?|source-resources?|storage)(?:\/|\.|$)/
const typescriptSourceExtension = /\.(?:cts|mts|ts|tsx)$/
const typescriptTestSource = /(?:^|\.)(?:spec|test)(?:\.d)?\.(?:cts|mts|ts|tsx)$/
const typescriptOrJavaScriptTestTarget =
  /(?:^|\.)(?:spec|test)(?:(?:\.d)?\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx))?$/

describe("exports service transaction import boundary", () => {
  it("keeps source validation, rendering, Storage, and cleanup outside transaction runners", () => {
    const { forbiddenAccessorUses, forbiddenImports } =
      collectTransactionBoundaryViolations(transactionDirectory)

    expect(forbiddenImports).toEqual([])
    expect(forbiddenAccessorUses).toEqual([])
  })

  it.each(["../../errors.js", "../../repository/drizzle.js", "../../repository/types.js"])(
    "allows the transaction-owned seam %s",
    (specifier) => {
      expect(
        isForbiddenTransactionImport({
          filePath: join(transactionDirectory, "factory.ts"),
          rootDirectory: transactionDirectory,
          specifier,
        })
      ).toBe(false)
    }
  )

  it.each(["@repo/audit", "@repo/db/transaction", "effect"])(
    "allows the transaction runtime import %s",
    (specifier) => {
      expect(
        isForbiddenTransactionImport({
          filePath: join(transactionDirectory, "factory.ts"),
          rootDirectory: transactionDirectory,
          specifier,
        })
      ).toBe(false)
    }
  )

  it.each([
    "../../index.js",
    "../../renderers/index.js",
    "../../repository/default.js",
    "../../repository/index.js",
    "../../testing/storage.js",
    "../dependencies.js",
    "../factory.js",
    "../source-resources.js",
    "./cleanup.js",
    "./providers/mock.js",
  ])("rejects the upward or local orchestration import %s", (specifier) => {
    expect(
      isForbiddenTransactionImport({
        filePath: join(transactionDirectory, "factory.ts"),
        rootDirectory: transactionDirectory,
        specifier,
      })
    ).toBe(true)
  })

  it.each([
    "@repo/audit/testing",
    "@repo/db",
    "@repo/db/client",
    "@repo/db/schema",
    "@repo/exports",
    "@repo/exports/testing",
    "@repo/storage",
    "@repo/storage/providers",
    "@repo/api",
    "@repo/ai",
    "@repo/queues",
    "@repo/workflows",
    "@vercel/blob",
    "unknown-runtime",
  ])("rejects the package or runtime import %s", (specifier) => {
    expect(
      isForbiddenTransactionImport({
        filePath: join(transactionDirectory, "factory.ts"),
        rootDirectory: transactionDirectory,
        specifier,
      })
    ).toBe(true)
  })

  it.each([
    ["static import", 'import { storage } from "@repo/storage"', "@repo/storage"],
    ["side-effect import", 'import "@repo/storage"', "@repo/storage"],
    ["import equals", 'import storage = require("@repo/storage")', "@repo/storage"],
    ["CommonJS require", 'void require("@repo/storage")', "@repo/storage"],
    ["CommonJS template require", "void require(`@repo/storage`)", "@repo/storage"],
    ["re-export", 'export { storage } from "@repo/storage"', "@repo/storage"],
    ["star re-export", 'export * from "@repo/storage"', "@repo/storage"],
    ["dynamic import options", 'void import("@repo/storage", {})', "@repo/storage"],
    ["dynamic no-substitution template", "void import(`@repo/storage`)", "@repo/storage"],
    [
      "import type expression",
      'type Storage = import("@repo/storage").StorageService',
      "@repo/storage",
    ],
  ])("collects the %s module specifier structurally", (_name, source, specifier) => {
    expect(collectImportSpecifiers(source)).toEqual([specifier])
  })

  it.each([
    ["identifier property", "void dependencies.storageService", "storageService"],
    ["identifier binding", "const { sourceResources } = dependencies", "sourceResources"],
    ["string-literal element access", 'void dependencies["renderer"]', "renderer"],
    [
      "template-literal element access",
      "void dependencies[`dispatchExportStorageCleanupRequestEffect`]",
      "dispatchExportStorageCleanupRequestEffect",
    ],
    [
      "Storage eligibility accessor",
      "void dependencies.createExportCompletionStorageObjectEligibilityPredicate",
      "createExportCompletionStorageObjectEligibilityPredicate",
    ],
    ["bare CommonJS require", 'void require("@repo/storage")', "require"],
    ["module CommonJS require", 'void module.require("@repo/storage")', "require"],
    ["element CommonJS require", 'void module["require"]("@repo/storage")', "require"],
    ["aliased CommonJS require", "const load = require\nvoid load", "require"],
  ])("collects the forbidden accessor from %s structurally", (_name, source, accessor) => {
    expect(collectForbiddenAccessorUses(source)).toEqual([accessor])
  })

  it("keeps import-equals structural without treating it as ordinary require syntax", () => {
    const source = 'import loadedModule = require("@repo/storage")'

    expect(collectImportSpecifiers(source)).toEqual(["@repo/storage"])
    expect(collectForbiddenAccessorUses(source)).toEqual([])
  })

  it("recursively scans TypeScript source extensions while ignoring test and spec files", () => {
    const temporaryTransactionDirectory = mkdtempSync(
      join(tmpdir(), "exports-transaction-boundary-")
    )

    try {
      const nestedDirectory = join(temporaryTransactionDirectory, "nested")

      mkdirSync(nestedDirectory)
      writeFileSync(join(temporaryTransactionDirectory, "root.ts"), 'import "./nested/runner.js"\n')
      writeFileSync(
        join(nestedDirectory, "runner.tsx"),
        'import "@repo/storage"\nconst view = <div />\nvoid dependencies.storageService\n'
      )
      writeFileSync(join(nestedDirectory, "runner.mts"), 'import "@repo/storage"\n')
      writeFileSync(join(nestedDirectory, "runner.cts"), "void dependencies.renderer\n")
      writeFileSync(
        join(nestedDirectory, "contracts.d.mts"),
        'import type { StorageService as ManagedStorage } from "@repo/storage"\ndeclare const managedStorage: ManagedStorage\n'
      )
      writeFileSync(
        join(nestedDirectory, "ignored.unit.test.ts"),
        'import "@repo/storage"\nvoid dependencies.renderer\n'
      )
      writeFileSync(
        join(nestedDirectory, "ignored.spec.tsx"),
        'import "@repo/storage"\nvoid dependencies.renderer\n'
      )
      writeFileSync(
        join(nestedDirectory, "ignored.test.mts"),
        'import "@repo/storage"\nvoid dependencies.renderer\n'
      )
      writeFileSync(
        join(nestedDirectory, "ignored.spec.cts"),
        'import "@repo/storage"\nvoid dependencies.renderer\n'
      )
      writeFileSync(
        join(nestedDirectory, "ignored.unit.test.d.mts"),
        'import type { StorageService } from "@repo/storage"\n'
      )

      const violations = collectTransactionBoundaryViolations(temporaryTransactionDirectory)

      expect(violations.forbiddenImports).toEqual([
        "nested/contracts.d.mts: @repo/storage",
        "nested/runner.mts: @repo/storage",
        "nested/runner.tsx: @repo/storage",
      ])
      expect(violations.forbiddenAccessorUses).toEqual([
        "nested/runner.cts: renderer",
        "nested/runner.tsx: storageService",
      ])
    } finally {
      rmSync(temporaryTransactionDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("rejects unresolved dynamic import specifiers with fail-closed diagnostics", () => {
    const temporaryTransactionDirectory = mkdtempSync(
      join(tmpdir(), "exports-transaction-boundary-")
    )

    try {
      const nestedDirectory = join(temporaryTransactionDirectory, "nested")

      mkdirSync(nestedDirectory)
      writeFileSync(
        join(nestedDirectory, "call.cts"),
        "declare function resolveTarget(): string\nvoid import(resolveTarget())\n"
      )
      writeFileSync(
        join(nestedDirectory, "identifier.ts"),
        'const target = "./runtime.js"\nvoid import(target)\n'
      )
      writeFileSync(join(nestedDirectory, "missing.mts"), "void import()\n")
      writeFileSync(
        join(nestedDirectory, "template.tsx"),
        'const target = "runtime"\nvoid import(`./${target}.js`)\n'
      )

      const violations = collectTransactionBoundaryViolations(temporaryTransactionDirectory)

      expect(violations.forbiddenImports).toEqual([
        "nested/call.cts: <unresolved dynamic import: call expression>",
        "nested/identifier.ts: <unresolved dynamic import: identifier expression>",
        "nested/missing.mts: <unresolved dynamic import: missing specifier>",
        "nested/template.tsx: <unresolved dynamic import: template expression>",
      ])
      expect(violations.forbiddenAccessorUses).toEqual([])
    } finally {
      rmSync(temporaryTransactionDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("rejects CommonJS require syntax with fail-closed diagnostics", () => {
    const temporaryTransactionDirectory = mkdtempSync(
      join(tmpdir(), "exports-transaction-boundary-")
    )

    try {
      writeFileSync(
        join(temporaryTransactionDirectory, "alias.cts"),
        "const load = require\nvoid load\n"
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "call.cts"),
        "declare function resolveTarget(): string\nvoid require(resolveTarget())\n"
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "element.cts"),
        'void module["require"]("@repo/storage")\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "identifier.cts"),
        'const target = "./runtime.cjs"\nvoid require(target)\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "literal.cts"),
        'void require("@repo/storage")\n'
      )
      writeFileSync(join(temporaryTransactionDirectory, "missing.cts"), "void require()\n")
      writeFileSync(
        join(temporaryTransactionDirectory, "module.cts"),
        'void module.require("@repo/storage")\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "template.cts"),
        'const target = "runtime"\nvoid require(`./${target}.cjs`)\n'
      )

      const violations = collectTransactionBoundaryViolations(temporaryTransactionDirectory)

      expect(violations.forbiddenImports).toEqual([
        "call.cts: <unresolved require: call expression>",
        "identifier.cts: <unresolved require: identifier expression>",
        "literal.cts: @repo/storage",
        "missing.cts: <unresolved require: missing specifier>",
        "template.cts: <unresolved require: template expression>",
      ])
      expect(violations.forbiddenAccessorUses).toEqual([
        "alias.cts: require",
        "call.cts: require",
        "element.cts: require",
        "identifier.cts: require",
        "literal.cts: require",
        "missing.cts: require",
        "module.cts: require",
        "template.cts: require",
      ])
    } finally {
      rmSync(temporaryTransactionDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("rejects production module loads that target skipped test or spec sources", () => {
    const temporaryTransactionDirectory = mkdtempSync(
      join(tmpdir(), "exports-transaction-boundary-")
    )

    try {
      writeFileSync(
        join(temporaryTransactionDirectory, "factory.ts"),
        'import "./bridge.test.js"\nimport "./extensionless-bridge.spec"\nexport * from "./forwarder.spec.js"\nvoid import("./lazy.unit.test.js")\nvoid import("./extensionless-lazy.test")\nvoid require("./extensionless-common.spec")\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "bridge.test.ts"),
        'import "@repo/storage"\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "forwarder.spec.ts"),
        'import "@repo/storage"\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "lazy.unit.test.ts"),
        'import "@repo/storage"\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "extensionless-bridge.spec.ts"),
        'import "@repo/storage"\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "extensionless-lazy.test.ts"),
        'import "@repo/storage"\n'
      )
      writeFileSync(
        join(temporaryTransactionDirectory, "extensionless-common.spec.cts"),
        'void require("@repo/storage")\n'
      )

      const violations = collectTransactionBoundaryViolations(temporaryTransactionDirectory)

      expect(violations.forbiddenImports).toEqual([
        "factory.ts: ./bridge.test.js",
        "factory.ts: ./extensionless-bridge.spec",
        "factory.ts: ./forwarder.spec.js",
        "factory.ts: ./lazy.unit.test.js",
        "factory.ts: ./extensionless-lazy.test",
        "factory.ts: ./extensionless-common.spec",
      ])
      expect(violations.forbiddenAccessorUses).toEqual(["factory.ts: require"])
    } finally {
      rmSync(temporaryTransactionDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("normalizes Windows path separators in diagnostics", () => {
    expect(normalizeRelativePath("nested\\runner.ts")).toBe("nested/runner.ts")
  })
})

function createSourceFile(source: string, fileName = "transaction-source.ts"): ts.SourceFile {
  return ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
}

function collectImportSpecifiers(source: string, fileName = "transaction-source.ts"): string[] {
  const specifiers: string[] = []
  const sourceFile = createSourceFile(source, fileName)
  const addSpecifier = (node: ts.Node | undefined) => {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      specifiers.push(node.text)
    }
  }
  const addRuntimeModuleSpecifier = (
    moduleLoad: "dynamic import" | "require",
    node: ts.Expression | undefined
  ) => {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      specifiers.push(node.text)
      return
    }

    specifiers.push(describeUnresolvedModuleLoad(moduleLoad, node))
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addSpecifier(node.moduleSpecifier)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addSpecifier(node.moduleReference.expression)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      addRuntimeModuleSpecifier("dynamic import", node.arguments[0])
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require"
    ) {
      addRuntimeModuleSpecifier("require", node.arguments[0])
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      addSpecifier(node.argument.literal)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return specifiers
}

function describeUnresolvedModuleLoad(
  moduleLoad: "dynamic import" | "require",
  node: ts.Expression | undefined
): string {
  if (!node) {
    return `<unresolved ${moduleLoad}: missing specifier>`
  }
  if (ts.isIdentifier(node)) {
    return `<unresolved ${moduleLoad}: identifier expression>`
  }
  if (ts.isTemplateExpression(node)) {
    return `<unresolved ${moduleLoad}: template expression>`
  }
  if (ts.isCallExpression(node)) {
    return `<unresolved ${moduleLoad}: call expression>`
  }

  return `<unresolved ${moduleLoad}: non-literal expression>`
}

function collectForbiddenAccessorUses(
  source: string,
  fileName = "transaction-source.ts"
): string[] {
  const accessors = new Set<string>()
  const sourceFile = createSourceFile(source, fileName)
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && forbiddenDependencyAccessors.has(node.text)) {
      accessors.add(node.text)
    } else if (ts.isElementAccessExpression(node)) {
      const argument = node.argumentExpression

      if (
        (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) &&
        forbiddenDependencyAccessors.has(argument.text)
      ) {
        accessors.add(argument.text)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...accessors].sort()
}

function collectTransactionBoundaryViolations(rootDirectory: string): {
  readonly forbiddenAccessorUses: string[]
  readonly forbiddenImports: string[]
} {
  const transactionSources = collectTransactionSources(rootDirectory)
  const forbiddenImports = transactionSources.flatMap(({ filePath, relativePath, source }) =>
    collectImportSpecifiers(source, filePath)
      .filter((specifier) =>
        isForbiddenTransactionImport({
          filePath,
          rootDirectory,
          specifier,
        })
      )
      .map((specifier) => `${relativePath}: ${specifier}`)
  )
  const forbiddenAccessorUses = transactionSources.flatMap(({ filePath, relativePath, source }) =>
    collectForbiddenAccessorUses(source, filePath).map((accessor) => `${relativePath}: ${accessor}`)
  )

  return {
    forbiddenAccessorUses,
    forbiddenImports,
  }
}

function collectTransactionSources(
  rootDirectory: string,
  directory = rootDirectory
): Array<{
  readonly filePath: string
  readonly relativePath: string
  readonly source: string
}> {
  const sources: Array<{
    readonly filePath: string
    readonly relativePath: string
    readonly source: string
  }> = []

  for (const entry of readdirSync(directory).sort()) {
    const filePath = join(directory, entry)
    const stat = statSync(filePath)

    if (stat.isDirectory()) {
      sources.push(...collectTransactionSources(rootDirectory, filePath))
      continue
    }
    if (!typescriptSourceExtension.test(entry) || typescriptTestSource.test(entry)) {
      continue
    }

    sources.push({
      filePath,
      relativePath: normalizeRelativePath(relative(rootDirectory, filePath)),
      source: readFileSync(filePath, "utf8"),
    })
  }

  return sources
}

function normalizeRelativePath(value: string): string {
  return value.replaceAll("\\", "/")
}

function isForbiddenTransactionImport(input: {
  readonly filePath: string
  readonly rootDirectory: string
  readonly specifier: string
}): boolean {
  if (!input.specifier.startsWith(".")) {
    return !allowedRuntimeTransactionImports.has(input.specifier)
  }

  const importedPath = resolve(dirname(input.filePath), input.specifier)

  if (typescriptOrJavaScriptTestTarget.test(basename(importedPath))) {
    return true
  }

  if (allowedExternalTransactionImports.has(importedPath)) {
    return false
  }

  const importedRelativePath = relative(input.rootDirectory, importedPath)

  if (
    importedRelativePath === ".." ||
    importedRelativePath.startsWith(`..${sep}`) ||
    isAbsolute(importedRelativePath)
  ) {
    return true
  }

  return forbiddenLocalPathSegment.test(normalizeRelativePath(importedRelativePath))
}
