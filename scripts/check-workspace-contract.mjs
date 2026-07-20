import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const workspaceRoots = ["apps", "packages"]
const commonScripts = ["clean", "format", "format:check"]
const ignoredScanDirectories = new Set([
  ".cache",
  ".next",
  ".react-email",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
])
const testScripts = ["test", "test:unit", "test:int", "test:watch"]
const turboScriptTasks = [
  "build",
  "clean",
  "dev",
  "dev:services",
  "format",
  "format:check",
  "start",
  "test",
  "test:e2e",
  "test:int",
  "test:unit",
  "test:watch",
  "typecheck",
]
const deployableAppBuilds = new Map([
  ["apps/api", "api"],
  ["apps/app", "app"],
  ["apps/web", "web"],
])

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(root, relativePath), "utf8"))
}

function listWorkspacePackageFiles() {
  return workspaceRoots.flatMap((workspaceRoot) => {
    const absoluteRoot = path.join(root, workspaceRoot)

    return readdirSync(absoluteRoot)
      .map((name) => path.join(workspaceRoot, name, "package.json"))
      .filter((relativePath) => existsSync(path.join(root, relativePath)))
  })
}

function walkFiles(directory) {
  if (!existsSync(directory)) {
    return []
  }

  return readdirSync(directory).flatMap((entry) => {
    const absolutePath = path.join(directory, entry)
    const stat = statSync(absolutePath)

    if (stat.isDirectory()) {
      if (ignoredScanDirectories.has(entry)) {
        return []
      }

      return walkFiles(absolutePath)
    }

    return absolutePath
  })
}

function hasAnyFile(relativeDirectory, predicate) {
  return walkFiles(path.join(root, relativeDirectory)).some((absolutePath) =>
    predicate(path.relative(root, absolutePath))
  )
}

function requireScripts({ failures, pkg, relativeDir, scripts, reason, requiredScripts }) {
  for (const script of requiredScripts) {
    if (!scripts[script]) {
      failures.push(
        `${pkg.name} (${relativeDir}) is missing script "${script}" required by ${reason}.`
      )
    }
  }
}

function checkWorkspacePackage(relativePackagePath) {
  const relativeDir = path.dirname(relativePackagePath)
  const pkg = readJson(relativePackagePath)
  const scripts = pkg.scripts ?? {}
  const failures = []
  const hasTsConfig = existsSync(path.join(root, relativeDir, "tsconfig.json"))
  const hasBuildConfig = existsSync(path.join(root, relativeDir, "tsconfig.build.json"))
  const hasVitestConfig = hasAnyFile(relativeDir, (relativePath) =>
    /^(.+\/)?vitest(\..+)?\.config\.ts$/.test(path.basename(relativePath))
  )
  const hasTests = hasAnyFile(relativeDir, (relativePath) =>
    /\.(unit|int|e2e)\.test\.tsx?$/.test(relativePath)
  )
  const hasE2eConfig = hasAnyFile(
    relativeDir,
    (relativePath) => path.basename(relativePath) === "vitest.e2e.config.ts"
  )

  if (pkg.private !== true) {
    failures.push(`${pkg.name} (${relativeDir}) must be private.`)
  }

  requireScripts({
    failures,
    pkg,
    relativeDir,
    scripts,
    reason: "the workspace command contract",
    requiredScripts: commonScripts,
  })

  if (hasTsConfig) {
    requireScripts({
      failures,
      pkg,
      relativeDir,
      scripts,
      reason: "tsconfig.json",
      requiredScripts: ["typecheck"],
    })
  }

  if (hasBuildConfig) {
    requireScripts({
      failures,
      pkg,
      relativeDir,
      scripts,
      reason: "tsconfig.build.json",
      requiredScripts: ["build"],
    })
  }

  if (hasVitestConfig || hasTests) {
    requireScripts({
      failures,
      pkg,
      relativeDir,
      scripts,
      reason: hasVitestConfig ? "Vitest config files" : "test files",
      requiredScripts: testScripts,
    })
  }

  if (hasE2eConfig) {
    requireScripts({
      failures,
      pkg,
      relativeDir,
      scripts,
      reason: "vitest.e2e.config.ts",
      requiredScripts: ["test:e2e"],
    })
  }

  const deployableAppName = deployableAppBuilds.get(relativeDir)
  if (deployableAppName) {
    const dependencies = Object.keys({
      ...(pkg.dependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
    })
    const hasWorkspaceDependencies = dependencies.some((dependency) =>
      dependency.startsWith("@repo/")
    )
    const expectedDependencyBuild = `pnpm --dir ../.. exec turbo build --filter=${deployableAppName}^... &&`

    if (
      hasWorkspaceDependencies &&
      !scripts.build?.trimStart().startsWith(expectedDependencyBuild)
    ) {
      failures.push(
        `${pkg.name} (${relativeDir}) build script must start with "${expectedDependencyBuild}" before its app-local build.`
      )
    }
  }

  return { failures, pkg, relativeDir, scripts }
}

function checkTurboTasks(workspaces) {
  const turbo = readJson("turbo.json")
  const turboTasks = turbo.tasks ?? {}
  const workspaceScripts = new Set(
    workspaces.flatMap(({ scripts }) =>
      Object.keys(scripts).filter((script) => turboScriptTasks.includes(script))
    )
  )

  return [...workspaceScripts]
    .filter((script) => !turboTasks[script])
    .map((script) => `turbo.json is missing task "${script}" used by one or more workspaces.`)
}

function checkRootDevScripts() {
  const pkg = readJson("package.json")
  const scripts = pkg.scripts ?? {}
  const d3kScripts = ["dev", "dev:d3k:servers"]
  const lifecycleScripts = [...d3kScripts, "dev:services"]

  const failures = d3kScripts.flatMap((scriptName) => {
    const script = scripts[scriptName]

    if (typeof script !== "string") {
      return []
    }

    const scriptFailures = []

    if (!script.includes("d3k")) {
      scriptFailures.push(`root package script "${scriptName}" must launch d3k.`)
    }

    if (script.includes("--portless")) {
      scriptFailures.push(
        `root package script "${scriptName}" must not pass "--portless" to d3k; package dev:services scripts own canonical portless routes.`
      )
    }

    if (!script.includes("sh -c 'exec d3k")) {
      scriptFailures.push(
        `root package script "${scriptName}" must exec d3k so Ctrl-C reaches the single dev supervisor directly.`
      )
    }

    return scriptFailures
  })

  const portlessProxyScript = scripts["portless:proxy:start"]

  if (
    typeof portlessProxyScript !== "string" ||
    !portlessProxyScript.includes('portless proxy start --https -p "$HARNESS_PORTLESS_PROXY_PORT"')
  ) {
    failures.push(
      'root package script "portless:proxy:start" must use the harness-generated HARNESS_PORTLESS_PROXY_PORT so proxy startup and canonical URLs cannot drift.'
    )
  }

  for (const scriptName of lifecycleScripts) {
    const script = scripts[scriptName]

    if (typeof script === "string" && /(^|[;&| ])trap([ ;]|$)/.test(script)) {
      failures.push(
        `root package script "${scriptName}" must not install shell signal traps; d3k and Turbo own child shutdown.`
      )
    }
  }

  return failures
}

const workspaces = listWorkspacePackageFiles().map(checkWorkspacePackage)
const failures = [
  ...workspaces.flatMap((workspace) => workspace.failures),
  ...checkRootDevScripts(),
  ...checkTurboTasks(workspaces),
]

if (failures.length > 0) {
  console.error("Workspace contract check failed:")

  for (const failure of failures) {
    console.error(`- ${failure}`)
  }

  process.exit(1)
}

console.log(`Workspace contract check passed for ${workspaces.length} workspaces.`)
