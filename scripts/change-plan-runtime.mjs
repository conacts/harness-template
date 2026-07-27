import { spawnSync } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import process from "node:process"

import {
  buildChangePlan,
  collectWorkingTreeOverlayPaths,
  mergeTurboPlans,
  parseNulSeparatedNameStatus,
  parseNulSeparatedPaths,
  parseTurboDryRun,
  selectDirtyWorkspaces,
  selectSurvivingWorkspacesForChangedOwners,
  sortUniqueStrings,
} from "./change-plan-core.mjs"

/**
 * @typedef {(args: readonly string[], repositoryRoot: string) => string} GitRunner
 * @typedef {(command: string, args: readonly string[], options: import("node:child_process").SpawnSyncOptionsWithStringEncoding) => import("node:child_process").SpawnSyncReturns<string>} CommandRunner
 * @typedef {{ readonly name: string, readonly directory: string }} WorkspaceOwner
 * @typedef {{
 *   readonly baseCommit: string,
 *   readonly headCommit: string,
 *   readonly checkedOutHeadCommit: string,
 *   readonly mergeBase: string,
 *   readonly workingTreeOverlayIncluded: boolean,
 *   readonly committed: readonly string[],
 *   readonly staged: readonly string[],
 *   readonly unstaged: readonly string[],
 *   readonly untracked: readonly string[],
 *   readonly changedFiles: readonly string[],
 * }} GitChangeSet
 * @typedef {{
 *   readonly repositoryRoot: string,
 *   readonly baseRef: string,
 *   readonly headRef: string,
 *   readonly runGit?: GitRunner,
 * }} ChangeContextOptions
 * @typedef {{
 *   readonly repositoryRoot: string,
 *   readonly mergeBase: string,
 *   readonly headCommit: string,
 *   readonly dirtyWorkspaces: readonly string[],
 *   readonly run?: CommandRunner,
 * }} TurboPassOptions
 * @typedef {{
 *   readonly repositoryRoot: string,
 *   readonly mergeBase: string,
 *   readonly headCommit: string,
 *   readonly run?: CommandRunner,
 * }} TurboInvocationOptions
 * @typedef {{
 *   readonly repositoryRoot: string,
 *   readonly mergeBase: string,
 *   readonly headCommit: string,
 *   readonly selectionArguments: readonly string[],
 *   readonly label: string,
 *   readonly run: CommandRunner,
 * }} TurboCommandOptions
 */

const WORKSPACE_PARENTS = ["apps", "packages"]
const TURBO_TASKS = ["typecheck", "test:unit"]
const TURBO_EXECUTABLE = process.platform === "win32" ? "pnpm.cmd" : "pnpm"

/**
 * @param {ChangeContextOptions} options
 * @returns {GitChangeSet}
 */
export function collectGitChangeSet({ repositoryRoot, baseRef, headRef, runGit = runGitCommand }) {
  /** @param {readonly string[]} args */
  const git = (args) => runGit(args, repositoryRoot)
  const baseCommit = git(["rev-parse", "--verify", `${baseRef}^{commit}`]).trim()
  const headCommit = git(["rev-parse", "--verify", `${headRef}^{commit}`]).trim()
  const checkedOutHeadCommit = git(["rev-parse", "--verify", "HEAD^{commit}"]).trim()
  const mergeBase = git(["merge-base", baseCommit, headCommit]).trim()
  const workingTreeOverlayIncluded = headCommit === checkedOutHeadCommit

  if (mergeBase.length === 0) {
    throw new Error(`Git could not find a merge base between "${baseRef}" and "${headRef}".`)
  }

  const committed = parseNulSeparatedNameStatus(
    git([
      "diff",
      "--name-status",
      "-z",
      "--find-renames",
      "--diff-filter=ACDMRTUXB",
      mergeBase,
      headCommit,
    ])
  )
  const staged = workingTreeOverlayIncluded
    ? parseNulSeparatedNameStatus(
        git([
          "diff",
          "--cached",
          "--name-status",
          "-z",
          "--find-renames",
          "--diff-filter=ACDMRTUXB",
        ])
      )
    : []
  const unstaged = workingTreeOverlayIncluded
    ? parseNulSeparatedNameStatus(
        git(["diff", "--name-status", "-z", "--find-renames", "--diff-filter=ACDMRTUXB"])
      )
    : []
  const untracked = workingTreeOverlayIncluded
    ? parseNulSeparatedPaths(git(["ls-files", "--others", "--exclude-standard", "-z"]))
    : []

  return {
    baseCommit,
    headCommit,
    checkedOutHeadCommit,
    mergeBase,
    workingTreeOverlayIncluded,
    committed,
    staged,
    unstaged,
    untracked,
    changedFiles: sortUniqueStrings([...committed, ...staged, ...unstaged, ...untracked]),
  }
}

/** @param {string} repositoryRoot */
export function discoverWorkspaceOwners(repositoryRoot) {
  return discoverWorkspaceOwnersFromManifests(
    repositoryRoot,
    listWorkspaceManifestPaths(repositoryRoot)
  )
}

/**
 * @param {string} repositoryRoot
 * @param {string} ref
 * @param {GitRunner} runGit
 */
export function discoverWorkspaceOwnersAtRef(repositoryRoot, ref, runGit = runGitCommand) {
  /** @param {readonly string[]} args */
  const git = (args) => runGit(args, repositoryRoot)
  const manifestPaths = parseNulSeparatedPaths(
    git(["ls-tree", "-r", "--name-only", "-z", ref, "--", ...WORKSPACE_PARENTS])
  ).filter(isWorkspaceManifestPath)
  return discoverWorkspaceOwnersFromManifests(repositoryRoot, manifestPaths, (manifestPath) =>
    git(["show", `${ref}:${manifestPath}`])
  )
}

/**
 * @param {string} repositoryRoot
 * @param {readonly string[]} manifestPaths
 * @param {(manifestPath: string) => string} readManifest
 * @returns {WorkspaceOwner[]}
 */
function discoverWorkspaceOwnersFromManifests(
  repositoryRoot,
  manifestPaths,
  readManifest = (manifestPath) => readFileSync(path.join(repositoryRoot, manifestPath), "utf8")
) {
  const workspaces = []
  for (const manifestPath of manifestPaths) {
    const directory = path.posix.dirname(manifestPath)
    /** @type {unknown} */
    let manifest
    try {
      manifest = JSON.parse(readManifest(manifestPath))
    } catch (error) {
      if (isErrorWithCode(error, "ENOENT")) {
        continue
      }
      throw new Error(`Could not read workspace manifest "${manifestPath}".`, {
        cause: error,
      })
    }
    if (
      !isUnknownRecord(manifest) ||
      typeof manifest.name !== "string" ||
      manifest.name.length === 0
    ) {
      throw new Error(`Workspace manifest "${manifestPath}" has no package name.`)
    }
    workspaces.push({ directory, name: manifest.name })
  }
  return workspaces.sort(
    (left, right) =>
      compareStrings(left.directory, right.directory) || compareStrings(left.name, right.name)
  )
}

/** @param {string} repositoryRoot */
function listWorkspaceManifestPaths(repositoryRoot) {
  /** @type {string[]} */
  const manifestPaths = []
  for (const parent of WORKSPACE_PARENTS) {
    const parentPath = path.join(repositoryRoot, parent)
    /** @type {import("node:fs").Dirent[]} */
    let entries
    try {
      entries = readdirSync(parentPath, { withFileTypes: true })
    } catch (error) {
      if (isErrorWithCode(error, "ENOENT")) {
        continue
      }
      throw error
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue
      }
      manifestPaths.push(`${parent}/${entry.name}/package.json`)
    }
  }
  return manifestPaths.sort(compareStrings)
}

/** @param {string} manifestPath */
function isWorkspaceManifestPath(manifestPath) {
  return /^(?:apps|packages)\/[^/]+\/package\.json$/u.test(manifestPath)
}

/**
 * @param {ChangeContextOptions & { readonly runTurbo?: CommandRunner }} options
 */
export function createChangePlan({
  repositoryRoot,
  baseRef,
  headRef,
  runGit = runGitCommand,
  runTurbo = runCommand,
}) {
  const context = resolveChangeContext({ repositoryRoot, baseRef, headRef, runGit })
  const turboPlan = runTurboPlanningPasses({
    repositoryRoot,
    mergeBase: context.gitChangeSet.mergeBase,
    headCommit: context.gitChangeSet.headCommit,
    dirtyWorkspaces: context.dirtyWorkspaces,
    run: runTurbo,
  })
  return buildChangePlan({
    baseRef,
    headRef,
    gitChangeSet: context.gitChangeSet,
    workspaceOwners: context.workspaceOwners,
    dirtyWorkspaces: context.dirtyWorkspaces,
    turboPlan,
  })
}

/**
 * @param {ChangeContextOptions & { readonly runTurbo?: CommandRunner }} options
 */
export function executeChangeChecks({
  repositoryRoot,
  baseRef,
  headRef,
  runGit = runGitCommand,
  runTurbo = runCommand,
}) {
  const context = resolveChangeContext({ repositoryRoot, baseRef, headRef, runGit })
  return runTurboCheckPasses({
    repositoryRoot,
    mergeBase: context.gitChangeSet.mergeBase,
    headCommit: context.gitChangeSet.headCommit,
    dirtyWorkspaces: context.dirtyWorkspaces,
    run: runTurbo,
  })
}

/** @param {TurboPassOptions} options */
export function runTurboPlanningPasses({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = runCommand,
}) {
  const plans = [runTurboDryPlan({ repositoryRoot, mergeBase, headCommit, run })]
  if (dirtyWorkspaces.length > 0) {
    plans.push(
      runTurboDirtyPlan({
        repositoryRoot,
        mergeBase,
        headCommit,
        dirtyWorkspaces,
        run,
      })
    )
  }
  return mergeTurboPlans(plans)
}

/** @param {TurboInvocationOptions} options */
export function runTurboDryPlan({ repositoryRoot, mergeBase, headCommit, run = runCommand }) {
  return runTurboDryInvocation({
    repositoryRoot,
    mergeBase,
    headCommit,
    selectionArguments: ["--affected"],
    label: "Turbo affected-plan discovery",
    run,
  })
}

/** @param {TurboPassOptions} options */
export function runTurboDirtyPlan({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = runCommand,
}) {
  if (dirtyWorkspaces.length === 0) {
    return mergeTurboPlans([])
  }
  return runTurboDryInvocation({
    repositoryRoot,
    mergeBase,
    headCommit,
    selectionArguments: dirtyWorkspaceFilters(dirtyWorkspaces),
    label: "Turbo dirty-workspace plan discovery",
    run,
  })
}

/** @param {TurboPassOptions} options */
export function runTurboCheckPasses({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = runCommand,
}) {
  const statuses = [runTurboAffectedChecks({ repositoryRoot, mergeBase, headCommit, run })]
  if (dirtyWorkspaces.length > 0) {
    statuses.push(
      runTurboDirtyChecks({
        repositoryRoot,
        mergeBase,
        headCommit,
        dirtyWorkspaces,
        run,
      })
    )
  }
  return statuses.every((status) => status === 0) ? 0 : 1
}

/** @param {TurboInvocationOptions} options */
export function runTurboAffectedChecks({
  repositoryRoot,
  mergeBase,
  headCommit,
  run = runCommand,
}) {
  return runTurboCheckInvocation({
    repositoryRoot,
    mergeBase,
    headCommit,
    selectionArguments: ["--affected"],
    label: "Turbo affected checks",
    run,
  })
}

/** @param {TurboPassOptions} options */
export function runTurboDirtyChecks({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = runCommand,
}) {
  if (dirtyWorkspaces.length === 0) {
    return 0
  }
  return runTurboCheckInvocation({
    repositoryRoot,
    mergeBase,
    headCommit,
    selectionArguments: dirtyWorkspaceFilters(dirtyWorkspaces),
    label: "Turbo dirty-workspace checks",
    run,
  })
}

/** @param {string} cwd */
export function resolveRepositoryRoot(cwd = process.cwd()) {
  return runGitCommand(["rev-parse", "--show-toplevel"], cwd).trim()
}

/** @param {Required<ChangeContextOptions>} options */
function resolveChangeContext({ repositoryRoot, baseRef, headRef, runGit }) {
  const gitChangeSet = collectGitChangeSet({ repositoryRoot, baseRef, headRef, runGit })
  assertRequestedHeadIsCheckedOut(gitChangeSet, headRef)
  const workspaceOwners = discoverWorkspaceOwners(repositoryRoot)
  const headWorkspaceOwners = discoverWorkspaceOwnersAtRef(
    repositoryRoot,
    gitChangeSet.headCommit,
    runGit
  )
  const mergeBaseWorkspaceOwners = discoverWorkspaceOwnersAtRef(
    repositoryRoot,
    gitChangeSet.mergeBase,
    runGit
  )
  const overlayPaths = collectWorkingTreeOverlayPaths(gitChangeSet)
  const dirtyWorkspaces = selectDirtyWorkspaces(overlayPaths, workspaceOwners)
  const committedOwnerFallbacks = selectSurvivingWorkspacesForChangedOwners(
    gitChangeSet.committed,
    workspaceOwners,
    mergeBaseWorkspaceOwners,
    headWorkspaceOwners
  )
  const dirtyOwnerFallbacks = selectSurvivingWorkspacesForChangedOwners(
    overlayPaths,
    workspaceOwners,
    headWorkspaceOwners
  )
  return {
    gitChangeSet,
    workspaceOwners,
    dirtyWorkspaces: sortUniqueStrings([
      ...dirtyWorkspaces,
      ...committedOwnerFallbacks,
      ...dirtyOwnerFallbacks,
    ]),
  }
}

/**
 * @param {GitChangeSet} gitChangeSet
 * @param {string} headRef
 */
function assertRequestedHeadIsCheckedOut(gitChangeSet, headRef) {
  if (gitChangeSet.headCommit !== gitChangeSet.checkedOutHeadCommit) {
    throw new Error(
      `Requested head "${headRef}" is not checked out. Switch to or check out that head before running change:plan or change:check.`
    )
  }
}

/** @param {TurboCommandOptions} options */
function runTurboDryInvocation({
  repositoryRoot,
  mergeBase,
  headCommit,
  selectionArguments,
  label,
  run,
}) {
  const result = run(
    TURBO_EXECUTABLE,
    [
      "exec",
      "turbo",
      "run",
      ...TURBO_TASKS,
      ...selectionArguments,
      "--dry-run=json",
      "--ui=stream",
    ],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: turboEnvironment(mergeBase, headCommit),
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
  assertSuccessfulChild(result, label)
  if (typeof result.stderr === "string" && result.stderr.length > 0) {
    process.stderr.write(result.stderr)
  }
  return parseTurboDryRun(result.stdout)
}

/** @param {TurboCommandOptions} options */
function runTurboCheckInvocation({
  repositoryRoot,
  mergeBase,
  headCommit,
  selectionArguments,
  label,
  run,
}) {
  const result = run(
    TURBO_EXECUTABLE,
    [
      "exec",
      "turbo",
      "run",
      ...TURBO_TASKS,
      ...selectionArguments,
      "--continue=dependencies-successful",
      "--output-logs=errors-only",
      "--ui=stream",
    ],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: turboEnvironment(mergeBase, headCommit),
      stdio: "inherit",
    }
  )
  if (result.error !== undefined) {
    throw new Error(`Could not start ${label}: ${result.error.message}`)
  }
  return result.status ?? 1
}

/**
 * @param {readonly string[]} args
 * @param {string} repositoryRoot
 */
function runGitCommand(args, repositoryRoot) {
  const result = spawnSync("git", args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  })
  assertSuccessfulChild(result, `git ${args[0]}`, { includeStderr: true })
  return result.stdout
}

/** @param {readonly string[]} dirtyWorkspaces */
function dirtyWorkspaceFilters(dirtyWorkspaces) {
  return sortUniqueStrings(dirtyWorkspaces).map((workspace) => `--filter=...${workspace}`)
}

/**
 * @param {string} mergeBase
 * @param {string} headCommit
 */
function turboEnvironment(mergeBase, headCommit) {
  return {
    ...process.env,
    TURBO_SCM_BASE: mergeBase,
    TURBO_SCM_HEAD: headCommit,
  }
}

/**
 * @param {import("node:child_process").SpawnSyncReturns<string>} result
 * @param {string} label
 * @param {{ readonly includeStderr?: boolean }} options
 */
function assertSuccessfulChild(result, label, { includeStderr = false } = {}) {
  if (result.error !== undefined) {
    throw new Error(`${label} could not start: ${result.error.message}`)
  }
  if (result.status !== 0) {
    const detail = includeStderr ? boundedDiagnostic(result.stderr) : ""
    throw new Error(
      `${label} exited with status ${result.status ?? "unknown"}${detail ? `: ${detail}` : "."}`
    )
  }
}

/** @param {unknown} value */
function boundedDiagnostic(value) {
  if (typeof value !== "string") {
    return ""
  }
  return value.trim().replace(/\s+/gu, " ").slice(0, 500)
}

/**
 * @param {string} left
 * @param {string} right
 */
function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0
}

/** @type {CommandRunner} */
const runCommand = (command, args, options) => spawnSync(command, [...args], options)

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * @param {unknown} error
 * @param {string} code
 */
function isErrorWithCode(error, code) {
  return error instanceof Error && "code" in error && error.code === code
}
