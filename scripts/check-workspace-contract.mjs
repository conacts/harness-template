import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

/**
 * @typedef {"dependencies" | "devDependencies" | "optionalDependencies" | "peerDependencies"} DependencyField
 * @typedef {{
 *   readonly name: string,
 *   readonly private: unknown,
 *   readonly scripts: Readonly<Record<string, string>>,
 *   readonly dependencies: Readonly<Record<string, string>>,
 *   readonly devDependencies: Readonly<Record<string, string>>,
 *   readonly optionalDependencies: Readonly<Record<string, string>>,
 *   readonly peerDependencies: Readonly<Record<string, string>>,
 *   readonly sherifIgnoreDependency: unknown,
 * }} PackageManifest
 * @typedef {{
 *   readonly failures: string[],
 *   readonly pkg: PackageManifest,
 *   readonly relativeDir: string,
 *   readonly scripts: Readonly<Record<string, string>>,
 * }} WorkspaceCheck
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const workspaceRoots = ["apps", "packages"]
/** @type {readonly DependencyField[]} */
const dependencyFields = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
]
const commonScripts = ["clean", "format", "format:check"]
const rootTypeScriptSpecifier = "5.9.3"
const workspaceTypeScriptSpecifier = "^5.9.3"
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
const requiredTurboGlobalEnv = ["DEPLOYMENT_RUNTIME"]
const requiredTurboGlobalPassThroughEnv = ["HOST"]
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
const portlessServiceScripts = new Map([
  ["apps/api", "api"],
  ["apps/app", "app"],
  ["apps/email", "email"],
  ["apps/studio", "studio"],
  ["apps/web", "web"],
])

/** @param {string} relativePath */
function readJson(relativePath) {
  /** @type {unknown} */
  const document = JSON.parse(readFileSync(path.join(root, relativePath), "utf8"))
  if (!isUnknownRecord(document)) {
    throw new Error(`${relativePath} must contain a JSON object.`)
  }
  return document
}

function listWorkspacePackageFiles() {
  return workspaceRoots.flatMap((workspaceRoot) => {
    const absoluteRoot = path.join(root, workspaceRoot)

    return readdirSync(absoluteRoot)
      .map((name) => path.join(workspaceRoot, name, "package.json"))
      .filter((relativePath) => existsSync(path.join(root, relativePath)))
  })
}

/**
 * @param {string} directory
 * @returns {string[]}
 */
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

/**
 * @param {string} relativeDirectory
 * @param {(relativePath: string) => boolean} predicate
 * @returns {boolean}
 */
function hasAnyFile(relativeDirectory, predicate) {
  return walkFiles(path.join(root, relativeDirectory)).some((absolutePath) =>
    predicate(path.relative(root, absolutePath))
  )
}

/**
 * @param {{
 *   readonly failures: string[],
 *   readonly pkg: PackageManifest,
 *   readonly relativeDir: string,
 *   readonly scripts: Readonly<Record<string, string>>,
 *   readonly reason: string,
 *   readonly requiredScripts: readonly string[],
 * }} options
 */
function requireScripts({ failures, pkg, relativeDir, scripts, reason, requiredScripts }) {
  for (const script of requiredScripts) {
    if (scripts[script] === undefined || scripts[script].length === 0) {
      failures.push(
        `${pkg.name} (${relativeDir}) is missing script "${script}" required by ${reason}.`
      )
    }
  }
}

/** @param {string} relativePackagePath */
function checkWorkspacePackage(relativePackagePath) {
  const relativeDir = path.dirname(relativePackagePath)
  const pkg = readPackageManifest(relativePackagePath)
  const scripts = pkg.scripts
  /** @type {string[]} */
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

  for (const dependencyField of dependencyFields) {
    const typeScriptSpecifier = pkg[dependencyField].typescript

    if (typeScriptSpecifier !== undefined && typeScriptSpecifier !== workspaceTypeScriptSpecifier) {
      failures.push(
        `${pkg.name} (${relativeDir}) ${dependencyField}.typescript must use "${workspaceTypeScriptSpecifier}"; only the root manifest may use the exact "${rootTypeScriptSpecifier}" pin.`
      )
    }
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
  const portlessServiceName = portlessServiceScripts.get(relativeDir)
  if (deployableAppName !== undefined && deployableAppName.length > 0) {
    const dependencies = Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    })
    const hasWorkspaceDependencies = dependencies.some((dependency) =>
      dependency.startsWith("@repo/")
    )
    const expectedDependencyBuild = `pnpm --dir ../.. exec turbo build --filter=${deployableAppName}^... &&`

    if (
      hasWorkspaceDependencies &&
      scripts.build?.trimStart().startsWith(expectedDependencyBuild) !== true
    ) {
      failures.push(
        `${pkg.name} (${relativeDir}) build script must start with "${expectedDependencyBuild}" before its app-local build.`
      )
    }

    if (
      ["app", "web"].includes(deployableAppName) &&
      scripts["dev:next"]?.includes("NEXT_TELEMETRY_DISABLED=1") !== true
    ) {
      failures.push(
        `${pkg.name} (${relativeDir}) dev:next must disable Next.js telemetry so interrupted dev sessions cannot leave detached telemetry flush processes behind.`
      )
    }

    if (
      ["app", "web"].includes(deployableAppName) &&
      scripts["dev:next"]?.includes("next dev --turbopack") !== true
    ) {
      failures.push(
        `${pkg.name} (${relativeDir}) dev:next must explicitly use Turbopack so local development matches the supported Next.js default.`
      )
    }

    if (["app", "web"].includes(deployableAppName)) {
      for (const scriptName of ["dev:next", "start:next"]) {
        if (scripts[scriptName]?.includes("--hostname 127.0.0.1") !== true) {
          failures.push(
            `${pkg.name} (${relativeDir}) ${scriptName} must bind the local Next.js server to 127.0.0.1.`
          )
        }
      }

      const harnessPortVariable = `HARNESS_${deployableAppName.toUpperCase()}_PORT`
      const expectedPortFallback = `PORT="\${PORT:-\${${harnessPortVariable}:-3000}}"`

      for (const scriptName of ["dev", "start"]) {
        if (scripts[scriptName]?.includes(expectedPortFallback) !== true) {
          failures.push(
            `${pkg.name} (${relativeDir}) ${scriptName} must preserve an operator-supplied PORT and use ${harnessPortVariable} only as its local fallback.`
          )
        }
      }
    }
  }

  if (portlessServiceName !== undefined && portlessServiceName.length > 0) {
    const expectedPrefix = `pnpm --dir ../.. harness portless service ${portlessServiceName} -- `

    if (scripts["dev:services"]?.startsWith(expectedPrefix) !== true) {
      failures.push(
        `${pkg.name} (${relativeDir}) dev:services must start with "${expectedPrefix}" so concurrent Portless registration is serialized.`
      )
    }
  }

  return { failures, pkg, relativeDir, scripts }
}

/** @param {readonly WorkspaceCheck[]} workspaces */
function checkTurboTasks(workspaces) {
  const turbo = readJson("turbo.json")
  const turboTasks = isUnknownRecord(turbo.tasks) ? turbo.tasks : {}
  const workspaceScripts = new Set(
    workspaces.flatMap(({ scripts }) =>
      Object.keys(scripts).filter((script) => turboScriptTasks.includes(script))
    )
  )

  const failures = [...workspaceScripts]
    .filter((script) => turboTasks[script] === undefined)
    .map((script) => `turbo.json is missing task "${script}" used by one or more workspaces.`)

  for (const variable of requiredTurboGlobalEnv) {
    if (!readStringArray(turbo.globalEnv).includes(variable)) {
      failures.push(
        `turbo.json globalEnv must include "${variable}" so root tasks receive and hash the deployment runtime contract.`
      )
    }
  }

  for (const variable of requiredTurboGlobalPassThroughEnv) {
    if (!readStringArray(turbo.globalPassThroughEnv).includes(variable)) {
      failures.push(
        `turbo.json globalPassThroughEnv must include "${variable}" so root tasks receive runtime-only process configuration.`
      )
    }
  }

  return failures
}

function checkRootDevScripts() {
  const pkg = readPackageManifest("package.json")
  const scripts = pkg.scripts
  const supervisedScripts = new Map([
    ["dev", "services"],
    ["dev:all", "all"],
  ])
  const lifecycleScripts = [
    ...supervisedScripts.keys(),
    "dev:direct",
    "dev:direct:all",
    "dev:services",
    "dev:services:all",
  ]
  const coreFilters = ["--filter=app", "--filter=web", "--filter=api"]
  const optionalToolFilters = ["--filter=studio", "--filter=email"]

  const failures = [...supervisedScripts].flatMap(([scriptName, expectedMode]) => {
    const script = scripts[scriptName]

    if (typeof script !== "string") {
      return []
    }

    const scriptFailures = []

    if (script !== `node scripts/dev-supervisor.mjs ${expectedMode}`) {
      scriptFailures.push(
        `root package script "${scriptName}" must launch the lifecycle-safe service supervisor in ${expectedMode} mode.`
      )
    }

    return scriptFailures
  })

  const manifestCheckScript = scripts["manifests:check"]
  if (manifestCheckScript !== "sherif --fail-on-warnings") {
    failures.push(
      'root package script "manifests:check" must run "sherif --fail-on-warnings" so manifest warnings cannot bypass the workspace gate.'
    )
  }

  if (pkg.devDependencies.typescript !== rootTypeScriptSpecifier) {
    failures.push(
      `root devDependencies.typescript must stay pinned to "${rootTypeScriptSpecifier}".`
    )
  }

  const bootstrapScript = scripts.bootstrap
  const bootstrapSteps = [
    "pnpm install --frozen-lockfile",
    "pnpm skills:install",
    "pnpm harness bootstrap-env",
    "pnpm runtime:setup",
    "pnpm build",
  ]
  const expectedBootstrapScript = bootstrapSteps.join(" && ")

  if (bootstrapScript !== expectedBootstrapScript) {
    failures.push(
      `root package script "bootstrap" must equal ${JSON.stringify(expectedBootstrapScript)} so clean-checkout setup stays ordered, DB-free, and fail-fast.`
    )
  }

  if (scripts["runtime:setup"] !== "pnpm harness setup") {
    failures.push(
      'root package script "runtime:setup" must equal "pnpm harness setup" so runtime derivation stays DB-free and database provisioning remains behind "pnpm db:setup".'
    )
  }

  const typeScriptSherifIgnore = `typescript@${rootTypeScriptSpecifier}`
  const sherifIgnoreDependencies = pkg.sherifIgnoreDependency
  const typeScriptIgnoreDependencies = Array.isArray(sherifIgnoreDependencies)
    ? sherifIgnoreDependencies.filter(
        (dependency) =>
          typeof dependency === "string" &&
          (dependency === "typescript" || dependency.startsWith("typescript@"))
      )
    : []

  if (
    typeScriptIgnoreDependencies.length !== 1 ||
    typeScriptIgnoreDependencies[0] !== typeScriptSherifIgnore
  ) {
    failures.push(
      `root sherif.ignoreDependency must scope the TypeScript exception to "${typeScriptSherifIgnore}" instead of ignoring TypeScript consistency globally.`
    )
  }

  const lintScript = scripts.lint
  if (
    lintScript !==
    "oxlint . --report-unused-disable-directives-severity=warn --max-warnings=0 && pnpm file-lines:check"
  ) {
    failures.push(
      'root package script "lint" must enforce zero standard Oxlint warnings before the file-line advisory.'
    )
  }

  const typeAwareLintScript = scripts["lint:type-aware"]
  if (
    typeAwareLintScript !==
    "oxlint --type-aware . --report-unused-disable-directives-severity=warn --max-warnings=0"
  ) {
    failures.push(
      'root package script "lint:type-aware" must enforce the combined standard and type-aware Oxlint warning ratchet.'
    )
  }

  const allLintScript = scripts["lint:all"]
  if (allLintScript !== "pnpm lint && pnpm lint:type-aware") {
    failures.push(
      'root package script "lint:all" must run both the standard and type-aware Oxlint warning ratchets.'
    )
  }

  for (const gatingScriptName of ["ci:pr", "verify"]) {
    const gatingScript = scripts[gatingScriptName]
    if (typeof gatingScript !== "string" || !gatingScript.includes("pnpm lint:all")) {
      failures.push(
        `root package script "${gatingScriptName}" must include "pnpm lint:all" so both Oxlint warning ratchets run during full verification.`
      )
    }
  }

  if (typeof scripts["ci:pr"] !== "string" || !scripts["ci:pr"].includes("pnpm typecheck")) {
    failures.push(
      'root package script "ci:pr" must include "pnpm typecheck" so exact-head signoff validates TypeScript contracts.'
    )
  }

  const workspaceCheckScript = scripts["workspace:check"]
  for (const requiredFragment of [
    "node scripts/check-workspace-contract.mjs",
    "pnpm manifests:check",
    "pnpm dedupe --check",
  ]) {
    if (
      typeof workspaceCheckScript !== "string" ||
      !workspaceCheckScript.includes(requiredFragment)
    ) {
      failures.push(
        `root package script "workspace:check" must include ${JSON.stringify(requiredFragment)}.`
      )
    }
  }

  const portlessProxyScript = scripts["portless:proxy:start"]

  if (
    typeof portlessProxyScript !== "string" ||
    !portlessProxyScript.includes('portless proxy start -p "$HARNESS_PORTLESS_PROXY_PORT"') ||
    portlessProxyScript.includes("--https") ||
    portlessProxyScript.includes("--no-tls")
  ) {
    failures.push(
      'root package script "portless:proxy:start" must use the harness-generated HARNESS_PORTLESS_PROXY_PORT and PORTLESS_HTTPS so proxy startup and canonical URLs cannot drift.'
    )
  }

  for (const scriptName of ["dev:services", "dev:direct"]) {
    const script = scripts[scriptName]

    if (typeof script !== "string") {
      failures.push(`root package script "${scriptName}" is required.`)
      continue
    }

    for (const filter of coreFilters) {
      if (!script.includes(filter)) {
        failures.push(`root package script "${scriptName}" must include "${filter}".`)
      }
    }

    for (const filter of optionalToolFilters) {
      if (script.includes(filter)) {
        failures.push(
          `root package script "${scriptName}" must keep optional tooling "${filter}" out of the default dev stack.`
        )
      }
    }
  }

  for (const scriptName of ["dev:services:all", "dev:direct:all"]) {
    const script = scripts[scriptName]

    if (typeof script !== "string") {
      failures.push(`root package script "${scriptName}" is required.`)
      continue
    }

    for (const filter of [...coreFilters, ...optionalToolFilters]) {
      if (!script.includes(filter)) {
        failures.push(`root package script "${scriptName}" must include "${filter}".`)
      }
    }
  }

  const startScript = scripts.start
  if (typeof startScript !== "string") {
    failures.push('root package script "start" is required.')
  } else {
    for (const filter of coreFilters) {
      if (!startScript.includes(filter)) {
        failures.push(`root package script "start" must include "${filter}".`)
      }
    }

    for (const filter of optionalToolFilters) {
      if (startScript.includes(filter)) {
        failures.push(
          `root package script "start" must keep optional tooling "${filter}" out of the production-style local stack.`
        )
      }
    }
  }

  const supervisor = readFileSync(path.join(root, "scripts/dev-supervisor.mjs"), "utf8")
  for (const requiredFragment of [
    'selectedMode === "all" ? "dev:services:all" : "dev:services"',
    'spawn("pnpm", ["harness", "exec", "--", "pnpm", serviceScript]',
    "HARNESS_DEV_MAX_RSS_MB",
    "HARNESS_DEV_MAX_POSTCSS_WORKERS",
    "Dev resource peak:",
    "const preflightCleanupExitCode = await runCleanup()",
    'spawn("pnpm", ["harness", "cleanup-dev"]',
  ]) {
    if (!supervisor.includes(requiredFragment)) {
      failures.push(`scripts/dev-supervisor.mjs must include ${JSON.stringify(requiredFragment)}.`)
    }
  }

  for (const scriptName of lifecycleScripts) {
    const script = scripts[scriptName]

    if (typeof script === "string" && /(^|[;&| ])trap([ ;]|$)/.test(script)) {
      failures.push(
        `root package script "${scriptName}" must not install shell signal traps; the lifecycle supervisor and Turbo own child shutdown.`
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

/** @param {string} relativePath */
function readPackageManifest(relativePath) {
  const document = readJson(relativePath)
  if (typeof document.name !== "string" || document.name.length === 0) {
    throw new Error(`${relativePath} must define a non-empty package name.`)
  }

  const sherif = isUnknownRecord(document.sherif) ? document.sherif : {}
  return {
    name: document.name,
    private: document.private,
    scripts: readStringRecord(document.scripts),
    dependencies: readStringRecord(document.dependencies),
    devDependencies: readStringRecord(document.devDependencies),
    optionalDependencies: readStringRecord(document.optionalDependencies),
    peerDependencies: readStringRecord(document.peerDependencies),
    sherifIgnoreDependency: sherif.ignoreDependency,
  }
}

/**
 * @param {unknown} value
 * @returns {Record<string, string>}
 */
function readStringRecord(value) {
  if (!isUnknownRecord(value)) {
    return {}
  }

  /** @type {Record<string, string>} */
  const strings = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") {
      strings[key] = entry
    }
  }
  return strings
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
function readStringArray(value) {
  if (!Array.isArray(value)) {
    return []
  }
  return value.flatMap((entry) => (typeof entry === "string" ? [entry] : []))
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
