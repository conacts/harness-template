import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

type CommandResult = {
  readonly command: readonly string[]
  readonly status: number | null
  readonly stderr: string
  readonly stdout: string
}

type FixtureRuntime = {
  readonly environment: NodeJS.ProcessEnv
  readonly pnpmConfigArgs: readonly string[]
}

const repositoryRoot = path.resolve(import.meta.dirname, "../..")
const commandTimeoutMs = 300_000
const generatorFailureDiagnostic = "No success status was recorded."
// oxlint-disable-next-line node/no-process-env -- this process proof is the environment boundary.
const processEnvironment: NodeJS.ProcessEnv = process.env

const fixtureRuntimeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-generator-runtime-"))
const fixtureRuntime = createFixtureRuntime(fixtureRuntimeRoot)
const fixtureRoot = createFixture()

try {
  checkHelpContract(fixtureRoot)
  checkPreflightFailures(fixtureRoot)
  checkNamedGeneratorSuccesses(fixtureRoot)
  prepareGeneratedWorkspace(fixtureRoot)
  installGeneratedWorkspace(fixtureRoot, "--offline")
  checkGeneratedWorkspace(fixtureRoot)
  checkPostActionFailures(fixtureRoot)

  process.stdout.write(
    `${JSON.stringify({
      checks: [
        "help",
        "native-workspace-help",
        "prompt-failure",
        "named-argument-validation",
        "unknown-and-duplicate-arguments",
        "package",
        "product-domain",
        "api-module-defaults",
        "workflow-module",
        "tool-defaults",
        "tool-comma-description",
        "tool-symbol-collision",
        "collision",
        "cold-generated-install",
        "warm-generated-install",
        "generated-package",
        "generated-product-domain",
        "generated-api",
        "generated-workflow",
        "generated-tool",
        "openapi-before-actions",
        "template-failure",
        "function-action-failure",
        "modify-action-failure",
      ],
      ok: true,
    })}\n`
  )
} finally {
  fs.rmSync(fixtureRoot, { force: true, recursive: true })
  fs.rmSync(fixtureRuntimeRoot, { force: true, recursive: true })
}

function createFixtureRuntime(root: string): FixtureRuntime {
  const home = path.join(root, "home")
  const cache = path.join(root, "cache")
  const config = path.join(root, "config")
  const data = path.join(root, "data")
  const store = path.join(root, "store")
  const pnpmHome = path.join(root, "pnpm")
  const userConfig = path.join(config, "user.npmrc")
  const globalConfig = path.join(config, "global.npmrc")

  for (const directory of [home, cache, config, data, store, pnpmHome]) {
    fs.mkdirSync(directory, { recursive: true })
  }
  fs.writeFileSync(userConfig, "")
  fs.writeFileSync(globalConfig, "")

  const environment: NodeJS.ProcessEnv = {}
  for (const name of [
    "ALL_PROXY",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "LANG",
    "LC_ALL",
    "NO_COLOR",
    "NO_PROXY",
    "NODE_EXTRA_CA_CERTS",
    "PATH",
    "SSL_CERT_DIR",
    "SSL_CERT_FILE",
    "TERM",
    "all_proxy",
    "http_proxy",
    "https_proxy",
    "no_proxy",
  ]) {
    if (processEnvironment[name] !== undefined) {
      environment[name] = processEnvironment[name]
    }
  }
  if (environment.PATH === undefined || environment.PATH.length === 0) {
    throw new Error("PATH is required for the generator process proof.")
  }
  environment.PATH = withoutRepositoryBins(environment.PATH)

  return {
    environment: {
      ...environment,
      CI: "1",
      COREPACK_HOME: path.join(cache, "corepack"),
      HOME: home,
      NPM_CONFIG_CACHE: path.join(cache, "npm"),
      NPM_CONFIG_STORE_DIR: store,
      NPM_CONFIG_USERCONFIG: userConfig,
      PNPM_HOME: pnpmHome,
      XDG_CACHE_HOME: cache,
      XDG_CONFIG_HOME: config,
      XDG_DATA_HOME: data,
    },
    pnpmConfigArgs: [
      `--config.globalconfig=${globalConfig}`,
      `--config.store-dir=${store}`,
      `--config.userconfig=${userConfig}`,
    ],
  }
}

function withoutRepositoryBins(value: string): string {
  const repositoryPrefix = `${repositoryRoot}${path.sep}`
  const entries = value.split(path.delimiter).filter((entry) => {
    if (entry.length === 0) {
      return false
    }

    const absoluteEntry = path.resolve(entry)
    const isRepositoryEntry =
      absoluteEntry === repositoryRoot || absoluteEntry.startsWith(repositoryPrefix)
    const isDependencyBin =
      path.basename(absoluteEntry) === ".bin" &&
      path.basename(path.dirname(absoluteEntry)) === "node_modules"

    return !(isRepositoryEntry && isDependencyBin)
  })

  if (entries.length === 0) {
    throw new Error("PATH has no entries outside repository dependency bins.")
  }

  return entries.join(path.delimiter)
}

function checkHelpContract(root: string): void {
  const rootHelp = runPnpm(root, ["--silent", "gen", "--help"])

  assertSuccess(rootHelp)
  assertOutputIncludes(rootHelp, [
    "pnpm gen package --args name=<package-name>",
    "Optional: kind=<kind>.",
    "pnpm gen product-domain --args name=<domain-name>",
    "pnpm gen api-module --args name=<plural-module-name>",
    "Optional: singular=<resource-name>.",
    "pnpm gen workflow-module --args name=<workflow-name>",
    "pnpm gen tool --args packageName=<owner>,toolId=<domain.tool-name>",
    "Default: needsApproval=false.",
  ])

  const toolHelp = runPnpm(root, ["--silent", "gen", "tool", "--help"])

  assertSuccess(toolHelp)
  assertOutputIncludes(toolHelp, [
    "Optional: fileName=<file-name>.",
    "Optional: description=<text>.",
    "Optional: needsApproval=<boolean>.",
  ])

  for (const nativeCommand of ["workspace", "w"]) {
    const nativeHelp = runPnpm(root, ["--silent", "gen", nativeCommand, "--help"])

    assertSuccess(nativeHelp)
    assertOutputIncludes(nativeHelp, ["Add a new package or app to your project"])
  }

  const prefixedNativeHelp = runPnpm(root, [
    "--silent",
    "gen",
    "--no-update-notifier",
    "workspace",
    "--help",
  ])

  assertSuccess(prefixedNativeHelp)
  assertOutputIncludes(prefixedNativeHelp, ["Add a new package or app to your project"])
}

function checkPreflightFailures(root: string): void {
  assertFailureWithoutMutation(root, ["--silent", "gen", "package"], {
    diagnostic: generatorFailureDiagnostic,
  })
  assertFailureWithoutMutation(root, ["--silent", "gen", "package", "--args", "kind=incubator"], {
    diagnostic: "Missing required package argument: name.",
  })
  assertFailureWithoutMutation(
    root,
    ["--silent", "gen", "package", "--args", "name=Generator_Invalid,kind=incubator"],
    {
      diagnostic: generatorFailureDiagnostic,
    }
  )
  assertFailureWithoutMutation(
    root,
    ["--silent", "gen", "package", "--args", "name=process-unknown,unknown=value"],
    {
      diagnostic: "Unknown package argument unknown.",
    }
  )
  assertFailureWithoutMutation(
    root,
    ["--silent", "gen", "package", "--args", "name=process-first,name=process-second"],
    {
      diagnostic: "Named generator argument name was supplied more than once.",
    }
  )
}

function checkNamedGeneratorSuccesses(root: string): void {
  assertSuccess(runPnpm(root, ["--silent", "gen", "package", "--args", "name=process-durable"]))
  assertFileIncludes(root, "packages/process-durable/src/service/factory.ts", [
    "createProcessDurableService",
  ])
  assertFileIncludes(root, "packages/process-durable/README.md", [
    "`durable-primitive` (Durable Primitive)",
  ])

  stageFixture(root)
  assertFailureWithoutMutation(
    root,
    ["--silent", "gen", "package", "--args", "name=process-durable,kind=durable-primitive"],
    {
      diagnostic: generatorFailureDiagnostic,
    }
  )

  assertSuccess(
    runPnpm(root, ["--silent", "gen", "product-domain", "--args", "name=process-product"])
  )
  assertFileIncludes(root, "packages/process-product/src/service.unit.test.ts", [
    "createAuditTestHarness",
  ])
  assertFileIncludes(root, "packages/process-product/src/dependencies.ts", [
    "options.audit ?? createAuditService()",
  ])
  assertFileExcludes(root, "packages/process-product/src/dependencies.ts", [
    'from "@repo/audit/testing"',
  ])
  assertFileIncludes(root, "packages/process-product/tsconfig.build.json", [
    '"include": ["src/**/*.ts"]',
  ])
  assertFileIncludes(root, "scripts/actions/coverage-catalog.ts", [
    'journeyIds: ["process-product.starter-lifecycle"]',
    'owner: "@repo/process-product"',
    '{ owner: "@repo/process-product", tag: "Process Product" }',
  ])
  assertPathExists(root, "packages/api/src/modules/process-product/routes.ts")
  assertPathExists(root, "packages/journeys/src/journeys/process-product.e2e.test.ts")
  assertPathExists(root, "docs/products/process-product/flows.md")

  assertSuccess(runPnpm(root, ["--silent", "gen", "api-module", "--args", "name=process-widgets"]))
  assertFileIncludes(root, "packages/api/src/modules/process-widgets/service.ts", ["ProcessWidget"])

  assertSuccess(
    runPnpm(root, ["--silent", "gen", "workflow-module", "--args", "name=process-cleanup-workflow"])
  )
  assertPathExists(root, "packages/workflows/src/modules/process-cleanup-workflow/workflow.ts")
  assertFileIncludes(root, "packages/workflows/src/index.ts", [
    'export * from "./modules/process-cleanup-workflow/index.js"',
  ])

  assertFailureWithoutMutation(
    root,
    [
      "--silent",
      "gen",
      "tool",
      "--args",
      "packageName=process-product,toolId=process-product.invalid,needsApproval=treu",
    ],
    {
      diagnostic: generatorFailureDiagnostic,
    }
  )

  assertSuccess(
    runPnpm(root, [
      "--silent",
      "gen",
      "tool",
      "--args",
      "packageName=process-product,toolId=process-product.inspect",
    ])
  )
  assertFileIncludes(root, "packages/process-product/src/tools/inspect.ts", [
    'description: "TODO: Describe the Inspect tool."',
    "needsApproval: false",
    "requiredActionIds: []",
  ])
  assertFileIncludes(root, "packages/process-product/src/tools/inspect.unit.test.ts", [
    "context: toolContext",
  ])

  assertSuccess(
    runPnpm(root, [
      "--silent",
      "gen",
      "tool",
      "--args",
      "packageName=process-product,toolId=process-product.describe,description=Parse, validate records,needsApproval=true",
    ])
  )
  assertFileIncludes(root, "packages/process-product/src/tools/describe.ts", [
    'description: "Parse, validate records"',
    "needsApproval: true",
  ])
}

function prepareGeneratedWorkspace(root: string): void {
  removeGeneratorRuntimeLinks(root)
  installGeneratedWorkspace(root, "--prefer-offline")
}

function installGeneratedWorkspace(
  root: string,
  networkMode: "--offline" | "--prefer-offline"
): void {
  assertSuccess(runPnpm(root, ["install", networkMode, "--ignore-scripts", "--no-frozen-lockfile"]))
}

function checkGeneratedWorkspace(root: string): void {
  const checks: readonly (readonly string[])[] = [
    ["--silent", "--filter", "@repo/process-durable", "typecheck"],
    ["--silent", "--filter", "@repo/process-durable", "test:unit"],
    ["--silent", "--filter", "@repo/process-product", "typecheck"],
    ["--silent", "--filter", "@repo/process-product", "build"],
    ["--silent", "--filter", "@repo/process-product", "test:unit"],
    ["--silent", "--filter", "@repo/api", "typecheck"],
    ["--silent", "--filter", "@repo/api", "test:unit"],
    ["--silent", "--filter", "@repo/workflows", "typecheck"],
    ["--silent", "--filter", "@repo/workflows", "test:unit"],
    ["--silent", "--filter", "@repo/journeys", "typecheck"],
    ["--silent", "openapi:generate"],
    ["--silent", "openapi:check"],
    ["--silent", "actions:check"],
  ]

  assertDocumentationOrder(root)

  for (const command of checks) {
    assertSuccess(runPnpm(root, command))
  }
}

function checkPostActionFailures(root: string): void {
  const templatePath = path.join(root, "turbo/generators/templates/package/AGENTS.md.hbs")
  const template = fs.readFileSync(templatePath, "utf8")

  fs.unlinkSync(templatePath)
  try {
    assertFailure(
      runPnpm(root, [
        "--silent",
        "gen",
        "package",
        "--args",
        "name=process-template-failure,kind=incubator",
      ]),
      generatorFailureDiagnostic
    )
  } finally {
    fs.writeFileSync(templatePath, template)
  }

  const knipPath = path.join(root, "knip.json")
  const knipConfig = fs.readFileSync(knipPath, "utf8")

  fs.writeFileSync(knipPath, "{\n")
  try {
    assertFailure(
      runPnpm(root, [
        "--silent",
        "gen",
        "package",
        "--args",
        "name=process-function-failure,kind=incubator",
      ]),
      generatorFailureDiagnostic
    )
    assertPathExists(root, "packages/process-function-failure/README.md")
  } finally {
    fs.writeFileSync(knipPath, knipConfig)
  }

  const apiErrorsPath = path.join(root, "packages/api/src/errors.ts")
  const apiErrors = fs.readFileSync(apiErrorsPath, "utf8")
  const insertionMarker = "// Generator insertion point: API error codes."

  if (!apiErrors.includes(insertionMarker)) {
    throw new Error(`Expected ${apiErrorsPath} to include ${insertionMarker}`)
  }

  fs.writeFileSync(apiErrorsPath, apiErrors.replace(insertionMarker, ""))
  try {
    assertFailure(
      runPnpm(root, ["--silent", "gen", "api-module", "--args", "name=process-late-records"]),
      generatorFailureDiagnostic
    )
    assertPathExists(root, "packages/api/src/modules/process-late-records/routes.ts")
  } finally {
    fs.writeFileSync(apiErrorsPath, apiErrors)
  }
}

function assertDocumentationOrder(root: string): void {
  const document = fs.readFileSync(
    path.join(root, "docs/harness/product-domain-generator.md"),
    "utf8"
  )
  const validationStart = document.indexOf("## Validation")
  const validationEnd = document.indexOf("## Success Criteria", validationStart)

  if (validationStart < 0 || validationEnd < 0) {
    throw new Error("Product-domain generator validation section is missing.")
  }

  const validation = document.slice(validationStart, validationEnd)
  const commands = ["pnpm openapi:generate", "pnpm openapi:check", "pnpm actions:check"]
  let previousIndex = -1

  for (const command of commands) {
    const index = validation.indexOf(command)

    if (index < 0 || index <= previousIndex) {
      throw new Error(`Product-domain validation must run ${commands.join(" -> ")} in that order.`)
    }

    previousIndex = index
  }
}

function assertFailureWithoutMutation(
  root: string,
  command: readonly string[],
  options: { readonly diagnostic: string }
): void {
  const before = readGitStatus(root)
  const result = runPnpm(root, command)

  assertFailure(result, options.diagnostic)

  const after = readGitStatus(root)

  if (after !== before) {
    throw new Error(
      [
        `${formatCommand(result.command)} mutated the fixture before failing.`,
        "Before:",
        before || "<clean>",
        "After:",
        after || "<clean>",
      ].join("\n")
    )
  }
}

function assertSuccess(result: CommandResult): void {
  if (result.status !== 0) {
    throw new Error(formatUnexpectedResult(result, "exit 0"))
  }
}

function assertFailure(result: CommandResult, diagnostic: string): void {
  if (result.status === 0 || result.status === null) {
    throw new Error(formatUnexpectedResult(result, "a nonzero exit"))
  }

  assertOutputIncludes(result, [diagnostic])
}

function assertOutputIncludes(result: CommandResult, snippets: readonly string[]): void {
  const output = `${result.stdout}\n${result.stderr}`

  for (const snippet of snippets) {
    if (!output.includes(snippet)) {
      throw new Error(
        [
          `${formatCommand(result.command)} output did not include ${JSON.stringify(snippet)}.`,
          output,
        ].join("\n")
      )
    }
  }
}

function assertFileIncludes(root: string, relativePath: string, snippets: readonly string[]): void {
  const absolutePath = path.join(root, relativePath)

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Expected generated file ${relativePath}.`)
  }

  const contents = fs.readFileSync(absolutePath, "utf8")

  for (const snippet of snippets) {
    if (!contents.includes(snippet)) {
      throw new Error(
        `Expected generated file ${relativePath} to include ${JSON.stringify(snippet)}.`
      )
    }
  }
}

function assertFileExcludes(root: string, relativePath: string, snippets: readonly string[]): void {
  const absolutePath = path.join(root, relativePath)

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Expected generated file ${relativePath}.`)
  }

  const contents = fs.readFileSync(absolutePath, "utf8")

  for (const snippet of snippets) {
    if (contents.includes(snippet)) {
      throw new Error(
        `Expected generated file ${relativePath} not to include ${JSON.stringify(snippet)}.`
      )
    }
  }
}

function assertPathExists(root: string, relativePath: string): void {
  if (!fs.existsSync(path.join(root, relativePath))) {
    throw new Error(`Expected generated path ${relativePath}.`)
  }
}

function runPnpm(root: string, args: readonly string[]): CommandResult {
  const command = ["pnpm", ...fixtureRuntime.pnpmConfigArgs, ...args]
  const result = spawnSync("pnpm", [...fixtureRuntime.pnpmConfigArgs, ...args], {
    cwd: root,
    encoding: "utf8",
    env: fixtureRuntime.environment,
    maxBuffer: 50 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: commandTimeoutMs,
  })

  if (result.error) {
    throw new Error(
      `${formatCommand(command)} failed to start or timed out: ${result.error.message}`
    )
  }

  return {
    command,
    status: result.status,
    stderr: result.stderr,
    stdout: result.stdout,
  }
}

function formatUnexpectedResult(result: CommandResult, expected: string): string {
  return [
    `${formatCommand(result.command)} expected ${expected}, received ${String(result.status)}.`,
    "stdout:",
    result.stdout || "<empty>",
    "stderr:",
    result.stderr || "<empty>",
  ].join("\n")
}

function formatCommand(command: readonly string[]): string {
  return command.map((part) => JSON.stringify(part)).join(" ")
}

function createFixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-generator-check-"))

  copyWorkingTree(root)
  linkGeneratorRuntime(root)
  execFileSync("git", ["init", "--quiet"], { cwd: root })
  stageFixture(root)

  return root
}

function copyWorkingTree(destinationRoot: string): void {
  const files = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
    .split("\0")
    .filter(Boolean)

  for (const relativePath of files) {
    const sourcePath = path.join(repositoryRoot, relativePath)
    const destinationPath = path.join(destinationRoot, relativePath)

    if (!fs.existsSync(sourcePath)) {
      continue
    }

    const stat = fs.lstatSync(sourcePath)

    fs.mkdirSync(path.dirname(destinationPath), { recursive: true })

    if (stat.isSymbolicLink()) {
      fs.symlinkSync(fs.readlinkSync(sourcePath), destinationPath)
    } else if (stat.isFile()) {
      fs.copyFileSync(sourcePath, destinationPath)
      fs.chmodSync(destinationPath, stat.mode)
    }
  }
}

function linkGeneratorRuntime(root: string): void {
  for (const relativePath of ["node_modules", "packages/harness/node_modules"]) {
    const sourcePath = path.join(repositoryRoot, relativePath)
    const destinationPath = path.join(root, relativePath)

    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Generator fixture requires installed dependencies at ${sourcePath}.`)
    }

    fs.mkdirSync(path.dirname(destinationPath), { recursive: true })
    fs.symlinkSync(sourcePath, destinationPath, process.platform === "win32" ? "junction" : "dir")
  }
}

function removeGeneratorRuntimeLinks(root: string): void {
  for (const relativePath of ["packages/harness/node_modules", "node_modules"]) {
    const linkPath = path.join(root, relativePath)

    if (fs.lstatSync(linkPath).isSymbolicLink()) {
      fs.unlinkSync(linkPath)
    } else {
      throw new Error(`Refusing to remove non-link generator runtime at ${linkPath}.`)
    }
  }
}

function stageFixture(root: string): void {
  execFileSync("git", ["add", "--all"], {
    cwd: root,
    stdio: ["ignore", "ignore", "pipe"],
  })
}

function readGitStatus(root: string): string {
  return execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
}
