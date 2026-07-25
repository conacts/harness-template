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

const WORKSPACE_PARENTS = ["apps", "packages"]
const TURBO_TASKS = ["typecheck", "test:unit"]
const TURBO_EXECUTABLE = process.platform === "win32" ? "pnpm.cmd" : "pnpm"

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

export function discoverWorkspaceOwners(repositoryRoot) {
  return discoverWorkspaceOwnersFromManifests(
    repositoryRoot,
    listWorkspaceManifestPaths(repositoryRoot)
  )
}

export function discoverWorkspaceOwnersAtRef(repositoryRoot, ref, runGit = runGitCommand) {
  const git = (args) => runGit(args, repositoryRoot)
  const manifestPaths = parseNulSeparatedPaths(
    git(["ls-tree", "-r", "--name-only", "-z", ref, "--", ...WORKSPACE_PARENTS])
  ).filter(isWorkspaceManifestPath)
  return discoverWorkspaceOwnersFromManifests(repositoryRoot, manifestPaths, (manifestPath) =>
    git(["show", `${ref}:${manifestPath}`])
  )
}

function discoverWorkspaceOwnersFromManifests(
  repositoryRoot,
  manifestPaths,
  readManifest = (manifestPath) => readFileSync(path.join(repositoryRoot, manifestPath), "utf8")
) {
  const workspaces = []
  for (const manifestPath of manifestPaths) {
    const directory = path.posix.dirname(manifestPath)
    let manifest
    try {
      manifest = JSON.parse(readManifest(manifestPath))
    } catch (error) {
      if (error?.code === "ENOENT") {
        continue
      }
      throw new Error(`Could not read workspace manifest "${manifestPath}".`, {
        cause: error,
      })
    }
    if (typeof manifest.name !== "string" || manifest.name.length === 0) {
      throw new Error(`Workspace manifest "${manifestPath}" has no package name.`)
    }
    workspaces.push({ directory, name: manifest.name })
  }
  return workspaces.sort(
    (left, right) =>
      compareStrings(left.directory, right.directory) || compareStrings(left.name, right.name)
  )
}

function listWorkspaceManifestPaths(repositoryRoot) {
  const manifestPaths = []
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
      manifestPaths.push(`${parent}/${entry.name}/package.json`)
    }
  }
  return manifestPaths.sort(compareStrings)
}

function isWorkspaceManifestPath(manifestPath) {
  return /^(?:apps|packages)\/[^/]+\/package\.json$/u.test(manifestPath)
}

export function createChangePlan({
  repositoryRoot,
  baseRef,
  headRef,
  runGit = runGitCommand,
  runTurbo = spawnSync,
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

export function executeChangeChecks({
  repositoryRoot,
  baseRef,
  headRef,
  runGit = runGitCommand,
  runTurbo = spawnSync,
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

export function runTurboPlanningPasses({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = spawnSync,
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

export function runTurboDryPlan({ repositoryRoot, mergeBase, headCommit, run = spawnSync }) {
  return runTurboDryInvocation({
    repositoryRoot,
    mergeBase,
    headCommit,
    selectionArguments: ["--affected"],
    label: "Turbo affected-plan discovery",
    run,
  })
}

export function runTurboDirtyPlan({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = spawnSync,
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

export function runTurboCheckPasses({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = spawnSync,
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

export function runTurboAffectedChecks({ repositoryRoot, mergeBase, headCommit, run = spawnSync }) {
  return runTurboCheckInvocation({
    repositoryRoot,
    mergeBase,
    headCommit,
    selectionArguments: ["--affected"],
    label: "Turbo affected checks",
    run,
  })
}

export function runTurboDirtyChecks({
  repositoryRoot,
  mergeBase,
  headCommit,
  dirtyWorkspaces,
  run = spawnSync,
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

export function resolveRepositoryRoot(cwd = process.cwd()) {
  return runGitCommand(["rev-parse", "--show-toplevel"], cwd).trim()
}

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

function assertRequestedHeadIsCheckedOut(gitChangeSet, headRef) {
  if (gitChangeSet.headCommit !== gitChangeSet.checkedOutHeadCommit) {
    throw new Error(
      `Requested head "${headRef}" is not checked out. Switch to or check out that head before running change:plan or change:check.`
    )
  }
}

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
      env: turboEnvironment(mergeBase, headCommit),
      stdio: "inherit",
    }
  )
  if (result.error !== undefined) {
    throw new Error(`Could not start ${label}: ${result.error.message}`)
  }
  return result.status ?? 1
}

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

function dirtyWorkspaceFilters(dirtyWorkspaces) {
  return sortUniqueStrings(dirtyWorkspaces).map((workspace) => `--filter=...${workspace}`)
}

function turboEnvironment(mergeBase, headCommit) {
  return {
    ...process.env,
    TURBO_SCM_BASE: mergeBase,
    TURBO_SCM_HEAD: headCommit,
  }
}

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

function boundedDiagnostic(value) {
  if (typeof value !== "string") {
    return ""
  }
  return value.trim().replace(/\s+/gu, " ").slice(0, 500)
}

function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0
}
