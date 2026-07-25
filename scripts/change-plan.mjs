import { spawnSync } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import process from "node:process"
import { pathToFileURL } from "node:url"

const WORKSPACE_PARENTS = ["apps", "packages"]
const TURBO_TASKS = ["typecheck", "test:unit"]
const TURBO_EXECUTABLE = process.platform === "win32" ? "pnpm.cmd" : "pnpm"

const CONFLICT_SURFACES = new Map([
  ["AGENTS.md", "Root agent guidance is edited frequently and affects every contributor."],
  ["README.md", "The root repository shape map is a shared documentation surface."],
  ["actions.manifest.ts", "The root action manifest aggregates capabilities from many packages."],
  ["package.json", "The root command and dependency surface is shared by every workspace."],
  ["packages/api/src/app.ts", "The API composition root is a shared route-registration surface."],
  ["packages/api/src/errors.ts", "The API wire-error mapping is shared by every API domain."],
  [
    "packages/api-client/src/openapi.generated.ts",
    "The generated API client changes whenever the shared OpenAPI contract changes.",
  ],
  [
    "packages/api-client/src/openapi.json",
    "The generated OpenAPI document changes whenever the shared API contract changes.",
  ],
  ["pnpm-lock.yaml", "The workspace lockfile is shared by dependency changes across all packages."],
])

const KNOWN_ROOT_FILES = new Set([
  ".dockerignore",
  ".editorconfig",
  ".gitignore",
  ".node-version",
  ".npmrc",
  ".oxfmtrc.json",
  ".oxlintrc.json",
  "AGENTS.md",
  "Dockerfile",
  "Dockerfile.agent",
  "LICENSE",
  "README.md",
  "actions.manifest.ts",
  "docker-compose.yml",
  "knip.json",
  "lefthook.yml",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "skills-lock.json",
  "tsconfig.json",
  "turbo.json",
  "vercel.json",
])

const KNOWN_TOP_LEVEL_DIRECTORIES = new Set([
  ".changeset",
  ".codex",
  ".github",
  ".openai",
  "apps",
  "docs",
  "packages",
  "scripts",
  "turbo",
])

export function parseCliArguments(argv, environment = process.env) {
  const [candidateCommand, ...optionArguments] = argv
  const command = candidateCommand ?? "plan"

  if (command !== "plan" && command !== "check") {
    throw new Error(`Unknown change command "${command}". Use "plan" or "check".`)
  }

  const values = new Map()
  for (let index = 0; index < optionArguments.length; index += 1) {
    const argument = optionArguments[index]
    if (!argument.startsWith("--")) {
      throw new Error(`Unexpected positional argument "${argument}".`)
    }

    const separatorIndex = argument.indexOf("=")
    const name = separatorIndex === -1 ? argument.slice(2) : argument.slice(2, separatorIndex)
    if (name !== "base" && name !== "head") {
      throw new Error(`Unknown option "--${name}". Use --base or --head.`)
    }

    let value
    if (separatorIndex !== -1) {
      value = argument.slice(separatorIndex + 1)
    } else {
      value = optionArguments[index + 1]
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`Option "--${name}" requires a Git ref.`)
      }
      index += 1
    }

    if (value.length === 0) {
      throw new Error(`Option "--${name}" requires a non-empty Git ref.`)
    }
    values.set(name, value)
  }

  return {
    command,
    baseRef: values.get("base") ?? environment.TURBO_SCM_BASE ?? "origin/main",
    headRef: values.get("head") ?? environment.TURBO_SCM_HEAD ?? "HEAD",
  }
}

export function sortUniqueStrings(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.length > 0))].sort(
    compareStrings
  )
}

export function normalizeRepositoryPath(value) {
  return value
    .replaceAll("\\", "/")
    .replace(/^\.\/+/u, "")
    .replace(/\/+/gu, "/")
}

export function parseNulSeparatedPaths(output) {
  return sortUniqueStrings(output.split("\0").filter(Boolean).map(normalizeRepositoryPath))
}

export function collectGitChangeSet({ repositoryRoot, baseRef, headRef, runGit = runGitCommand }) {
  const git = (args) => runGit(args, repositoryRoot)
  const baseCommit = git(["rev-parse", "--verify", `${baseRef}^{commit}`]).trim()
  const headCommit = git(["rev-parse", "--verify", `${headRef}^{commit}`]).trim()
  const checkedOutHeadCommit = git(["rev-parse", "--verify", "HEAD^{commit}"]).trim()
  const mergeBase = git(["merge-base", baseCommit, headCommit]).trim()
  const workingTreeOverlayIncluded = headCommit === checkedOutHeadCommit

  if (mergeBase.length === 0) {
    throw new Error(`Git could not find a merge base between "${baseRef}" and "${headRef}".`)
  }

  const committed = parseNulSeparatedPaths(
    git(["diff", "--name-only", "-z", "--diff-filter=ACDMRTUXB", mergeBase, headCommit])
  )
  const staged = workingTreeOverlayIncluded
    ? parseNulSeparatedPaths(
        git(["diff", "--cached", "--name-only", "-z", "--diff-filter=ACDMRTUXB"])
      )
    : []
  const unstaged = workingTreeOverlayIncluded
    ? parseNulSeparatedPaths(git(["diff", "--name-only", "-z", "--diff-filter=ACDMRTUXB"]))
    : []
  const untracked = workingTreeOverlayIncluded
    ? parseNulSeparatedPaths(git(["ls-files", "--others", "--exclude-standard", "-z"]))
    : []

  return {
    baseCommit,
    headCommit,
    mergeBase,
    workingTreeOverlayIncluded,
    committed,
    staged,
    unstaged,
    untracked,
    changedFiles: sortUniqueStrings([...committed, ...staged, ...unstaged, ...untracked]),
  }
}

export function discoverWorkspaceOwners(repositoryRoot) {
  const workspaces = []

  for (const parent of WORKSPACE_PARENTS) {
    const parentPath = path.join(repositoryRoot, parent)
    let entries
    try {
      entries = readdirSync(parentPath, { withFileTypes: true })
    } catch (error) {
      if (error?.code === "ENOENT") {
        continue
      }
      throw error
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }

      const directory = `${parent}/${entry.name}`
      const manifestPath = path.join(repositoryRoot, directory, "package.json")
      let manifest
      try {
        manifest = JSON.parse(readFileSync(manifestPath, "utf8"))
      } catch (error) {
        if (error?.code === "ENOENT") {
          continue
        }
        throw new Error(`Could not read workspace manifest "${directory}/package.json".`, {
          cause: error,
        })
      }

      if (typeof manifest.name !== "string" || manifest.name.length === 0) {
        throw new Error(`Workspace manifest "${directory}/package.json" has no package name.`)
      }

      workspaces.push({
        directory,
        name: manifest.name,
      })
    }
  }

  return workspaces.sort(compareWorkspaces)
}

export function findDirectlyChangedWorkspaces(changedFiles, workspaceOwners) {
  const owners = []

  for (const workspace of workspaceOwners) {
    const prefix = `${normalizeRepositoryPath(workspace.directory)}/`
    if (changedFiles.some((file) => normalizeRepositoryPath(file).startsWith(prefix))) {
      owners.push(workspace.name)
    }
  }

  return sortUniqueStrings(owners)
}

export function parseTurboDryRun(output) {
  const document = parseJsonDocument(output, "Turbo dry-run")
  const tasks = Array.isArray(document.tasks) ? document.tasks : []
  const plannedTasks = []

  for (const task of tasks) {
    const workspace =
      typeof task.package === "string"
        ? task.package
        : typeof task.taskId === "string" && task.taskId.includes("#")
          ? task.taskId.slice(0, task.taskId.lastIndexOf("#"))
          : undefined
    const taskName =
      typeof task.task === "string"
        ? task.task
        : typeof task.taskId === "string" && task.taskId.includes("#")
          ? task.taskId.slice(task.taskId.lastIndexOf("#") + 1)
          : undefined

    if (workspace === undefined || taskName === undefined || workspace === "//") {
      continue
    }

    plannedTasks.push({
      workspace,
      task: taskName,
    })
  }

  const declaredPackages = Array.isArray(document.packages)
    ? document.packages.filter((workspace) => typeof workspace === "string" && workspace !== "//")
    : []

  return {
    affectedWorkspaces: sortUniqueStrings([
      ...declaredPackages,
      ...plannedTasks.map((task) => task.workspace),
    ]),
    plannedTasks: deduplicateAndSortTasks(plannedTasks),
  }
}

export function createRecommendations(changedFiles, { baseRef, headRef }) {
  const files = sortUniqueStrings(changedFiles.map(normalizeRepositoryPath))
  const focusedChecks = []
  const escalations = []
  const docsOnly = files.length > 0 && files.every(isDocumentationPath)

  if (files.length === 0) {
    addRecommendation(
      focusedChecks,
      "pnpm change:check",
      "No changed paths were detected; this confirms the affected Turbo graph remains empty."
    )
  } else if (!docsOnly) {
    addRecommendation(
      focusedChecks,
      `pnpm change:check --base ${shellQuote(baseRef)} --head ${shellQuote(headRef)}`,
      "Run dependency-aware typechecks and unit tests for the affected workspace graph."
    )
  }

  if (docsOnly || files.some(isDocumentationPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm docs:check",
      "Documentation or repository shape guidance changed."
    )
  }

  if (files.some(isWorkspaceContractPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm workspace:check",
      "A workspace manifest, shared dependency graph, or Turbo contract changed."
    )
  }

  if (files.some(isGeneratorPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm generators:check",
      "Generator implementation, templates, or snapshot contracts changed."
    )
  }

  if (files.some(isApiContractPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm openapi:check",
      "API routes, schemas, or generated client contracts may have changed."
    )
  }

  if (files.some(isActionContractPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm actions:check",
      "A capability manifest or action-to-journey contract changed."
    )
  }

  if (files.some(isDatabasePath)) {
    addRecommendation(
      focusedChecks,
      "pnpm db:setup",
      "Database schemas or migrations require the isolated worktree database to be current."
    )
    addRecommendation(
      focusedChecks,
      "pnpm test:int",
      "Database changes need integration coverage against the migrated worktree database."
    )
  }

  if (files.some(isArchitecturePath)) {
    addRecommendation(
      focusedChecks,
      "pnpm architecture:check",
      "Package boundaries, transaction layout, or shared TypeScript contracts changed."
    )
  }

  if (files.some(isBrowserPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm test:e2e",
      "Browser-facing behavior changed and needs committed end-to-end proof when load-bearing."
    )
  }

  const unknownRootPaths = files.filter(isUnknownRootPath)
  if (unknownRootPaths.length > 0) {
    addRecommendation(
      escalations,
      "pnpm ci:pr",
      `Conservative full PR validation is required for unclassified repository-root paths: ${unknownRootPaths.join(", ")}.`
    )
  }

  if (files.some(isRepositoryAutomationPath)) {
    addRecommendation(
      escalations,
      "pnpm ci:pr",
      "Repository automation or validation code changed, so the source-owned PR gate must validate itself."
    )
  }

  return {
    focusedChecks: sortRecommendations(focusedChecks),
    escalations: sortRecommendations(escalations),
    conflictSurfaces: findConflictSurfaces(files),
  }
}

export function findConflictSurfaces(changedFiles) {
  const surfaces = []
  for (const file of sortUniqueStrings(changedFiles.map(normalizeRepositoryPath))) {
    const reason = CONFLICT_SURFACES.get(file)
    if (reason !== undefined) {
      surfaces.push({ path: file, reason })
    }
  }
  return surfaces
}

export function buildChangePlan({ baseRef, headRef, gitChangeSet, workspaceOwners, turboPlan }) {
  const changedFiles = sortUniqueStrings(gitChangeSet.changedFiles.map(normalizeRepositoryPath))
  const directlyChangedWorkspaces = findDirectlyChangedWorkspaces(changedFiles, workspaceOwners)
  const recommendations = createRecommendations(changedFiles, { baseRef, headRef })

  return {
    schemaVersion: 1,
    baseRef,
    headRef,
    baseCommit: gitChangeSet.baseCommit,
    headCommit: gitChangeSet.headCommit,
    mergeBase: gitChangeSet.mergeBase,
    workingTreeOverlayIncluded: gitChangeSet.workingTreeOverlayIncluded,
    changedFiles,
    directlyChangedWorkspaces,
    affectedWorkspaces: sortUniqueStrings([
      ...directlyChangedWorkspaces,
      ...turboPlan.affectedWorkspaces,
    ]),
    plannedTasks: deduplicateAndSortTasks(turboPlan.plannedTasks),
    focusedChecks: recommendations.focusedChecks,
    escalations: recommendations.escalations,
    conflictSurfaces: recommendations.conflictSurfaces,
    exactHeadHandoff: {
      expectedHead: gitChangeSet.headCommit,
      commands: [
        {
          command: "git push",
          reason: "Publish the exact commit that will receive signoff evidence.",
        },
        {
          command: "pnpm signoff:ci",
          reason: "Run the full source-owned PR gate and sign the already-pushed exact head.",
        },
      ],
    },
  }
}

export function runTurboDryPlan({ repositoryRoot, mergeBase, headCommit, run = spawnSync }) {
  const result = run(
    TURBO_EXECUTABLE,
    ["exec", "turbo", "run", ...TURBO_TASKS, "--affected", "--dry-run=json", "--ui=stream"],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: turboEnvironment(mergeBase, headCommit),
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  assertSuccessfulChild(result, "Turbo affected-plan discovery")
  if (typeof result.stderr === "string" && result.stderr.length > 0) {
    process.stderr.write(result.stderr)
  }
  return parseTurboDryRun(result.stdout)
}

export function runTurboAffectedChecks({ repositoryRoot, mergeBase, headCommit, run = spawnSync }) {
  const result = run(
    TURBO_EXECUTABLE,
    [
      "exec",
      "turbo",
      "run",
      ...TURBO_TASKS,
      "--affected",
      "--continue=dependencies-successful",
      "--output-logs=errors-only",
      "--ui=stream",
    ],
    {
      cwd: repositoryRoot,
      env: turboEnvironment(mergeBase, headCommit),
      stdio: "inherit",
    }
  )

  if (result.error !== undefined) {
    throw new Error(`Could not start Turbo affected checks: ${result.error.message}`)
  }
  return result.status ?? 1
}

export function resolveRepositoryRoot(cwd = process.cwd()) {
  return runGitCommand(["rev-parse", "--show-toplevel"], cwd).trim()
}

function runGitCommand(args, repositoryRoot) {
  const result = spawnSync("git", args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  })
  assertSuccessfulChild(result, `git ${args[0]}`)
  return result.stdout
}

function runPlan({ repositoryRoot, baseRef, headRef }) {
  const gitChangeSet = collectGitChangeSet({
    repositoryRoot,
    baseRef,
    headRef,
  })
  const workspaceOwners = discoverWorkspaceOwners(repositoryRoot)
  const turboPlan = runTurboDryPlan({
    repositoryRoot,
    mergeBase: gitChangeSet.mergeBase,
    headCommit: gitChangeSet.headCommit,
  })
  const plan = buildChangePlan({
    baseRef,
    headRef,
    gitChangeSet,
    workspaceOwners,
    turboPlan,
  })

  process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`)
}

function runChecks({ repositoryRoot, baseRef, headRef }) {
  const gitChangeSet = collectGitChangeSet({
    repositoryRoot,
    baseRef,
    headRef,
  })
  return runTurboAffectedChecks({
    repositoryRoot,
    mergeBase: gitChangeSet.mergeBase,
    headCommit: gitChangeSet.headCommit,
  })
}

function main() {
  try {
    const options = parseCliArguments(process.argv.slice(2))
    const repositoryRoot = resolveRepositoryRoot()
    if (options.command === "plan") {
      runPlan({ repositoryRoot, ...options })
      return
    }
    process.exitCode = runChecks({ repositoryRoot, ...options })
  } catch (error) {
    process.stderr.write(`change-plan: ${formatError(error)}\n`)
    process.exitCode = 1
  }
}

function turboEnvironment(mergeBase, headCommit) {
  return {
    ...process.env,
    TURBO_SCM_BASE: mergeBase,
    TURBO_SCM_HEAD: headCommit,
  }
}

function assertSuccessfulChild(result, label) {
  if (result.error !== undefined) {
    throw new Error(`${label} could not start: ${result.error.message}`)
  }
  if (result.status !== 0) {
    const detail = [result.stderr, result.stdout]
      .filter((value) => typeof value === "string" && value.trim().length > 0)
      .join("\n")
      .trim()
    throw new Error(
      `${label} exited with status ${result.status ?? "unknown"}${detail ? `: ${detail}` : "."}`
    )
  }
}

function parseJsonDocument(output, label) {
  const trimmed = output.trim()
  try {
    return JSON.parse(trimmed)
  } catch (error) {
    throw new Error(`${label} did not emit valid JSON.`, { cause: error })
  }
}

function deduplicateAndSortTasks(tasks) {
  const uniqueTasks = new Map()
  for (const task of tasks) {
    if (typeof task?.workspace !== "string" || typeof task?.task !== "string") {
      continue
    }
    uniqueTasks.set(`${task.workspace}\0${task.task}`, {
      workspace: task.workspace,
      task: task.task,
    })
  }
  return [...uniqueTasks.values()].sort(
    (left, right) =>
      compareStrings(left.workspace, right.workspace) || compareStrings(left.task, right.task)
  )
}

function addRecommendation(recommendations, command, reason) {
  if (recommendations.some((recommendation) => recommendation.command === command)) {
    return
  }
  recommendations.push({ command, reason })
}

function sortRecommendations(recommendations) {
  return recommendations.sort(
    (left, right) =>
      compareStrings(left.command, right.command) || compareStrings(left.reason, right.reason)
  )
}

function isDocumentationPath(file) {
  return (
    file === "AGENTS.md" ||
    file === "README.md" ||
    file.startsWith("docs/") ||
    file.endsWith("/AGENTS.md") ||
    file.endsWith("/README.md") ||
    file.endsWith(".md")
  )
}

function isWorkspaceContractPath(file) {
  return (
    file === "package.json" ||
    file === "pnpm-lock.yaml" ||
    file === "pnpm-workspace.yaml" ||
    file === "turbo.json" ||
    file.endsWith("/package.json") ||
    file.endsWith("/tsconfig.json")
  )
}

function isGeneratorPath(file) {
  return file.startsWith("turbo/generators/") || file.startsWith("scripts/fixtures/")
}

function isApiContractPath(file) {
  return (
    file.startsWith("packages/api/src/") ||
    file.startsWith("packages/api-client/src/openapi") ||
    file === "actions.manifest.ts"
  )
}

function isActionContractPath(file) {
  return (
    file === "actions.manifest.ts" ||
    file.endsWith("/src/actions.ts") ||
    file.startsWith("packages/journeys/")
  )
}

function isDatabasePath(file) {
  return (
    file.startsWith("packages/db/src/schema/") ||
    file.startsWith("packages/db/src/migrations/") ||
    file.startsWith("packages/db/drizzle/") ||
    file.includes("/migrations/")
  )
}

function isArchitecturePath(file) {
  return (
    file === "pnpm-workspace.yaml" ||
    file === "turbo.json" ||
    file === "tsconfig.json" ||
    file === "actions.manifest.ts" ||
    file.endsWith("/package.json") ||
    file.endsWith("/tsconfig.json") ||
    file.includes("/service/transactions/")
  )
}

function isBrowserPath(file) {
  return (
    file.startsWith("apps/app/") ||
    file.startsWith("apps/web/") ||
    file.includes("/e2e/") ||
    file.endsWith(".e2e.test.ts") ||
    file.endsWith(".e2e.test.tsx")
  )
}

function isRepositoryAutomationPath(file) {
  return (
    file.startsWith("scripts/") ||
    file.startsWith(".github/workflows/") ||
    file === "package.json" ||
    file === "turbo.json"
  )
}

function isUnknownRootPath(file) {
  if (!file.includes("/")) {
    return !KNOWN_ROOT_FILES.has(file)
  }
  return !KNOWN_TOP_LEVEL_DIRECTORIES.has(file.slice(0, file.indexOf("/")))
}

function shellQuote(value) {
  if (/^[A-Za-z0-9_./:@^+-]+$/u.test(value)) {
    return value
  }
  return `'${value.replaceAll("'", "'\\''")}'`
}

function compareStrings(left, right) {
  if (left < right) {
    return -1
  }
  if (left > right) {
    return 1
  }
  return 0
}

function compareWorkspaces(left, right) {
  return compareStrings(left.directory, right.directory) || compareStrings(left.name, right.name)
}

function formatError(error) {
  return error instanceof Error ? error.message : String(error)
}

const entryPath =
  process.argv[1] === undefined ? undefined : pathToFileURL(path.resolve(process.argv[1])).href
if (entryPath === import.meta.url) {
  main()
}
