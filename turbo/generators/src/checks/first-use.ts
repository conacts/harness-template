import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

type FirstUseRecipeCheckInput = {
  readonly files: ReadonlyMap<string, string>
  readonly generatorDirectory: string
  readonly packageName: string
}

export function checkRenderedDurableFirstUseRecipe({
  files,
  generatorDirectory,
  packageName,
}: FirstUseRecipeCheckInput): void {
  const generatedPackagePrefix = `packages/${packageName}/`
  const readme = requireGeneratedFile(files, `packages/${packageName}/README.md`)
  const firstUseTest = requireGeneratedFile(
    files,
    `packages/${packageName}/src/first-use.unit.test.ts`
  )
  const readmeRecipe = extractGeneratedFirstUseRecipe(readme)

  if (normalizeGeneratedSource(readmeRecipe) !== normalizeGeneratedSource(firstUseTest)) {
    throw new Error(
      "Generated durable-package README first-use recipe must exactly match " +
        "src/first-use.unit.test.ts."
    )
  }

  assertGeneratedFirstUseDependencies(
    requireGeneratedFile(files, `packages/${packageName}/package.json`)
  )

  const repositoryRoot = path.resolve(generatorDirectory, "../..")
  const harnessPackageRoot = path.join(repositoryRoot, "packages", "harness")
  const fixtureCacheRoot = path.join(harnessPackageRoot, "node_modules", ".cache")

  mkdirSync(fixtureCacheRoot, { recursive: true })
  const fixtureRoot = mkdtempSync(path.join(fixtureCacheRoot, "generator-first-use-"))
  const generatedPackageRoot = path.join(fixtureRoot, packageName)

  try {
    materializeGeneratedPackage({
      files,
      generatedPackagePrefix,
      generatedPackageRoot,
    })
    compileAndRunFirstUseRecipe({ generatedPackageRoot, harnessPackageRoot })
  } finally {
    rmSync(fixtureRoot, { force: true, recursive: true })
  }
}

function materializeGeneratedPackage({
  files,
  generatedPackagePrefix,
  generatedPackageRoot,
}: {
  readonly files: ReadonlyMap<string, string>
  readonly generatedPackagePrefix: string
  readonly generatedPackageRoot: string
}): void {
  for (const [generatedPath, content] of files) {
    if (!generatedPath.startsWith(generatedPackagePrefix)) {
      continue
    }

    const relativePath = generatedPath.slice(generatedPackagePrefix.length)
    const targetPath = path.resolve(generatedPackageRoot, relativePath)
    const requiredPrefix = `${generatedPackageRoot}${path.sep}`

    if (!targetPath.startsWith(requiredPrefix)) {
      throw new Error(`Generated path escaped the first-use fixture: ${generatedPath}`)
    }

    mkdirSync(path.dirname(targetPath), { recursive: true })
    writeFileSync(targetPath, content)
  }
}

function compileAndRunFirstUseRecipe({
  generatedPackageRoot,
  harnessPackageRoot,
}: {
  readonly generatedPackageRoot: string
  readonly harnessPackageRoot: string
}): void {
  const harnessRequire = createRequire(path.join(harnessPackageRoot, "package.json"))
  const typeScriptCli = resolvePackageBin(harnessRequire, "typescript", "tsc")
  const vitestCli = resolvePackageBin(harnessRequire, "vitest", "vitest")

  runNodeCli(
    "generated first-use source typecheck",
    typeScriptCli,
    ["--project", "tsconfig.json", "--noEmit"],
    generatedPackageRoot
  )
  runNodeCli(
    "generated first-use build",
    typeScriptCli,
    ["--project", "tsconfig.build.json"],
    generatedPackageRoot
  )
  runNodeCli(
    "generated first-use production typecheck",
    typeScriptCli,
    ["--project", "tsconfig.json", "--noEmit", "--customConditions", "production"],
    generatedPackageRoot
  )
  runNodeCli(
    "generated first-use test",
    vitestCli,
    ["run", "src/first-use.unit.test.ts", "--config", "vitest.unit.config.ts"],
    generatedPackageRoot
  )
}

function resolvePackageBin(
  packageRequire: ReturnType<typeof createRequire>,
  packageName: string,
  binName: string
): string {
  const packageJsonPath = packageRequire.resolve(`${packageName}/package.json`)
  const parsed = JSON.parse(readFileSync(packageJsonPath, "utf8")) as unknown
  const bin = readProperty(parsed, "bin")
  const relativeBin =
    typeof bin === "string" ? bin : isRecord(bin) ? readProperty(bin, binName) : undefined

  if (typeof relativeBin !== "string") {
    throw new Error(`Package ${packageName} does not declare a ${binName} executable.`)
  }

  const packageRoot = path.dirname(packageJsonPath)
  const resolvedBin = path.resolve(packageRoot, relativeBin)

  if (!resolvedBin.startsWith(`${packageRoot}${path.sep}`) || !existsSync(resolvedBin)) {
    throw new Error(`Package ${packageName} declared an invalid ${binName} executable.`)
  }

  return resolvedBin
}

function requireGeneratedFile(files: ReadonlyMap<string, string>, generatedPath: string): string {
  const content = files.get(generatedPath)

  if (content === undefined) {
    throw new Error(`Expected generator output ${generatedPath}.`)
  }

  return content
}

function extractGeneratedFirstUseRecipe(readme: string): string {
  const fenceStart = "<!-- generated-first-use:start -->\n```ts\n"
  const fenceEnd = "\n```\n<!-- generated-first-use:end -->"
  const startIndex = readme.indexOf(fenceStart)
  const endIndex = readme.indexOf(fenceEnd, startIndex + fenceStart.length)

  if (
    startIndex === -1 ||
    endIndex === -1 ||
    readme.indexOf(fenceStart, startIndex + fenceStart.length) !== -1 ||
    readme.indexOf(fenceEnd, endIndex + fenceEnd.length) !== -1
  ) {
    throw new Error("Generated durable-package README must contain one marked first-use recipe.")
  }

  return readme.slice(startIndex + fenceStart.length, endIndex)
}

function normalizeGeneratedSource(source: string): string {
  return `${source.replace(/\r\n?/g, "\n").trimEnd()}\n`
}

function assertGeneratedFirstUseDependencies(packageJson: string): void {
  const parsed = JSON.parse(packageJson) as unknown

  if (!isRecord(parsed)) {
    throw new Error("Generated durable-package package.json must be an object.")
  }

  const dependencies = readProperty(parsed, "dependencies")
  const devDependencies = readProperty(parsed, "devDependencies")
  const requiredDependencies = ["effect"]
  const requiredDevDependencies = [
    "@effect/vitest",
    "@repo/typescript-config",
    "@repo/vitest-config",
    "typescript",
    "vitest",
  ]
  const missing = [
    ...requiredDependencies.filter(
      (dependency) => !isRecord(dependencies) || typeof dependencies[dependency] !== "string"
    ),
    ...requiredDevDependencies.filter(
      (dependency) => !isRecord(devDependencies) || typeof devDependencies[dependency] !== "string"
    ),
  ]

  if (missing.length > 0) {
    throw new Error(
      `Generated first-use package is missing declared dependencies: ${missing.join(", ")}.`
    )
  }
}

function runNodeCli(label: string, cliPath: string, args: readonly string[], cwd: string): void {
  const result = spawnSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: "utf8",
  })

  if (result.error || result.status !== 0) {
    const detail = [result.stdout, result.stderr].filter(Boolean).join("\n").trim()

    throw new Error(
      `${label} failed${result.error ? `: ${result.error.message}` : ""}` +
        (detail ? `\n${detail}` : "")
    )
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readProperty(value: unknown, property: string): unknown {
  return isRecord(value) ? value[property] : undefined
}
