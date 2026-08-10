import { execFileSync } from "node:child_process"
import {
  appendFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import process from "node:process"

const command = process.argv[2] ?? "report"
const options = parseOptions(process.argv.slice(3))
const repositoryRoot = resolveRepositoryRoot()
const healthLogDirectory = options.has("logs-directory")
  ? path.resolve(options.get("logs-directory"))
  : path.join(repositoryRoot, ".harness", "logs")
const setupLogPath = path.join(healthLogDirectory, "worktree-setup.jsonl")
const benchmarkLogPath = path.join(healthLogDirectory, "worktree-benchmark.jsonl")
const signoffTimingLogPath = path.join(healthLogDirectory, "signoff-timing.jsonl")
const generatorProofTimingLogPath = path.join(healthLogDirectory, "generator-proof-timing.jsonl")

switch (command) {
  case "benchmark":
    benchmarkWorktreeCreation()
    break
  case "record-setup":
    recordWorktreeSetup()
    break
  case "report":
    printRepositoryHealth()
    break
  default:
    process.stderr.write(
      `Unknown repository health command: ${command}\n` +
        "Use report, benchmark, or record-setup.\n"
    )
    process.exitCode = 1
}

/** @param {readonly string[]} args */
function parseOptions(args) {
  /** @type {Map<string, string>} */
  const parsed = new Map()

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (!argument.startsWith("--")) {
      continue
    }

    const [name, inlineValue] = argument.slice(2).split("=", 2)
    if (inlineValue !== undefined) {
      parsed.set(name, inlineValue)
      continue
    }

    const nextArgument = args[index + 1]
    if (nextArgument !== undefined && !nextArgument.startsWith("--")) {
      parsed.set(name, nextArgument)
      index += 1
    } else {
      parsed.set(name, "true")
    }
  }

  return parsed
}

function resolveRepositoryRoot() {
  try {
    return runGit(["rev-parse", "--show-toplevel"], process.cwd()).trim()
  } catch {
    return process.cwd()
  }
}

/**
 * @param {readonly string[]} args
 * @param {string} cwd
 */
function runGit(args, cwd = repositoryRoot) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  })
}

function gitMetadata() {
  return {
    branch: safeGitValue(["branch", "--show-current"]) || "detached",
    commit: safeGitValue(["rev-parse", "HEAD"]) || "unknown",
  }
}

/** @param {readonly string[]} args */
function safeGitValue(args) {
  try {
    return runGit(args).trim()
  } catch {
    return ""
  }
}

/**
 * @param {string} logPath
 * @param {Readonly<Record<string, unknown>>} record
 */
function appendRecord(logPath, record) {
  mkdirSync(healthLogDirectory, { recursive: true })
  appendFileSync(logPath, `${JSON.stringify(record)}\n`, "utf8")
}

/**
 * @param {string} logPath
 * @param {(record: Record<string, unknown>) => boolean} [accept]
 */
function readLatestRecord(logPath, accept = () => true) {
  try {
    const lines = readFileSync(logPath, "utf8").trim().split("\n")
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      if (lines[index].trim().length === 0) {
        continue
      }

      try {
        /** @type {unknown} */
        const document = JSON.parse(lines[index])
        if (isUnknownRecord(document) && accept(document)) {
          return document
        }
      } catch {
        // Skip a partial final line left by an interrupted write.
      }
    }
  } catch {
    return undefined
  }

  return undefined
}

/** @param {string} name */
function numberOption(name) {
  const value = options.get(name)
  if (value === undefined || value === "") {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null
}

/** @param {string} name */
function optionalStringOption(name) {
  const value = options.get(name)
  return value === undefined || value === "" ? null : value
}

function recordWorktreeSetup() {
  const git = gitMetadata()
  const record = {
    schemaVersion: 1,
    kind: "worktree-setup",
    recordedAt: new Date().toISOString(),
    branch: git.branch,
    commit: git.commit,
    status: options.get("status") === "success" ? "success" : "failure",
    failedPhase: optionalStringOption("failed-phase"),
    totalMs: numberOption("total-ms"),
    phases: {
      installMs: numberOption("install-ms"),
      skillsInstallMs: numberOption("skills-install-ms"),
      effectSourceMs: numberOption("effect-source-ms"),
      codexSetupMs: numberOption("codex-setup-ms"),
      envBootstrapMs: numberOption("env-bootstrap-ms"),
      runtimeSetupMs: numberOption("runtime-setup-ms"),
      buildMs: numberOption("build-ms"),
    },
  }

  appendRecord(setupLogPath, record)
  process.stdout.write(`${formatSetupSummary(record)}\n`)
}

function benchmarkWorktreeCreation() {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "harness-worktree-benchmark-"))
  const benchmarkWorktree = path.join(temporaryRoot, "checkout")
  const startedAt = process.hrtime.bigint()
  let worktreeAdded = false

  try {
    runGit(["worktree", "add", "--detach", "--quiet", benchmarkWorktree, "HEAD"])
    worktreeAdded = true
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000
    const git = gitMetadata()
    const surface = collectRepositorySurface()
    const record = {
      schemaVersion: 1,
      kind: "worktree-benchmark",
      recordedAt: new Date().toISOString(),
      branch: git.branch,
      commit: git.commit,
      worktreeCreateMs: Math.round(elapsedMs),
      trackedFiles: surface.trackedFiles,
      trackedBytes: surface.trackedBytes,
    }

    appendRecord(benchmarkLogPath, record)
    process.stdout.write(
      `Recorded Git worktree checkout benchmark: ${formatDuration(record.worktreeCreateMs)}.\n`
    )
    process.stdout.write(`Log: ${relativeLogPath(benchmarkLogPath)}\n`)
  } finally {
    if (worktreeAdded) {
      try {
        runGit(["worktree", "remove", "--force", benchmarkWorktree])
      } catch (error) {
        process.stderr.write(`Could not remove benchmark worktree: ${formatError(error)}\n`)
      }
    }
    rmSync(temporaryRoot, { recursive: true, force: true })
  }
}

function collectRepositorySurface() {
  const trackedPaths = runGit(["ls-files", "-z"]).split("\0").filter(Boolean)
  let trackedBytes = 0

  for (const trackedPath of trackedPaths) {
    try {
      trackedBytes += lstatSync(path.join(repositoryRoot, trackedPath)).size
    } catch {
      // Sparse or intentionally missing tracked files still count toward file count.
    }
  }

  const skillsLock = readJson(path.join(repositoryRoot, "skills-lock.json"))
  const skillsDocument =
    isUnknownRecord(skillsLock) && isUnknownRecord(skillsLock.skills) ? skillsLock.skills : {}
  const skills = Object.values(skillsDocument).filter(isUnknownRecord)
  const skillSources = skills.flatMap((skill) =>
    typeof skill.source === "string" ? [skill.source] : []
  )

  return {
    trackedFiles: trackedPaths.length,
    trackedBytes,
    workspaces: countWorkspaces(),
    skills: skills.length,
    skillSources: new Set(skillSources).size,
  }
}

function countWorkspaces() {
  let count = 0

  for (const parent of ["apps", "packages"]) {
    const parentPath = path.join(repositoryRoot, parent)
    try {
      for (const entry of readdirSync(parentPath, { withFileTypes: true })) {
        if (!entry.isDirectory()) {
          continue
        }

        try {
          readFileSync(path.join(parentPath, entry.name, "package.json"))
          count += 1
        } catch {
          // Only package directories are part of the workspace surface.
        }
      }
    } catch {
      // A smaller generated variant may omit one of the workspace parents.
    }
  }

  return count
}

/** @param {string} filePath */
function readJson(filePath) {
  try {
    /** @type {unknown} */
    const document = JSON.parse(readFileSync(filePath, "utf8"))
    return document
  } catch {
    return undefined
  }
}

function printRepositoryHealth() {
  const surface = collectRepositorySurface()
  const latestBenchmark = readLatestRecord(benchmarkLogPath)
  const latestSetup = readLatestRecord(setupLogPath)
  const latestSignoff = readLatestRecord(signoffTimingLogPath, isSignoffTimingRecord)
  const latestGeneratorProof = readLatestRecord(
    generatorProofTimingLogPath,
    isGeneratorProofTimingRecord
  )
  const context = options.get("context") === "push" ? " (push summary)" : ""

  process.stdout.write(`Repository health${context}\n`)
  process.stdout.write(
    `  Surface: ${surface.workspaces} workspaces · ${surface.skills} skills from ${surface.skillSources} sources · ` +
      `${surface.trackedFiles.toLocaleString("en-US")} tracked files · ${formatBytes(surface.trackedBytes)}\n`
  )

  if (latestBenchmark) {
    process.stdout.write(
      `  Git worktree checkout: ${formatDuration(latestBenchmark.worktreeCreateMs)} ` +
        `(${formatRecordAge(latestBenchmark.recordedAt)}, ${shortCommit(latestBenchmark.commit)})\n`
    )
  } else {
    process.stdout.write(
      "  Git worktree checkout: not measured; run `pnpm repo:health:benchmark`.\n"
    )
  }

  if (latestSetup) {
    process.stdout.write(`  ${formatSetupSummary(latestSetup)}\n`)
  } else {
    process.stdout.write("  Worktree setup: no recorded Codex setup run in this worktree yet.\n")
  }

  if (latestSignoff) {
    process.stdout.write(`  ${formatSignoffSummary(latestSignoff)}\n`)
  } else {
    process.stdout.write("  Signoff: no recorded local signoff run in this worktree yet.\n")
  }

  if (latestGeneratorProof) {
    process.stdout.write(`  ${formatGeneratorProofSummary(latestGeneratorProof)}\n`)
  } else {
    process.stdout.write("  Generator proof: no recorded local run in this worktree yet.\n")
  }

  process.stdout.write(`  Local logs: ${relativeLogPath(healthLogDirectory)}/\n`)
}

/** @param {Readonly<Record<string, unknown>>} record */
function formatSetupSummary(record) {
  const phasesRecord = isUnknownRecord(record.phases) ? record.phases : {}
  const failedPhase = typeof record.failedPhase === "string" ? record.failedPhase : "unknown phase"
  const status = record.status === "success" ? "" : ` failed at ${failedPhase}`
  /** @type {Array<readonly [string, unknown]>} */
  const phaseEntries = [
    ["install", phasesRecord.installMs],
    ["skills", phasesRecord.skillsInstallMs],
    ["effect", phasesRecord.effectSourceMs],
    ["codex", phasesRecord.codexSetupMs],
    ["env", phasesRecord.envBootstrapMs],
    ["runtime", phasesRecord.runtimeSetupMs],
    ["build", phasesRecord.buildMs],
  ].filter((entry) => Number.isFinite(entry[1]))
  const phases = phaseEntries
    .map(([name, milliseconds]) => `${name} ${formatDuration(milliseconds)}`)
    .join(" · ")
  const age =
    typeof record.recordedAt === "string" && record.recordedAt.length > 0
      ? `, ${formatRecordAge(record.recordedAt)}`
      : ""

  return `Worktree setup: ${formatDuration(record.totalMs)}${status}${age}${phases ? ` · ${phases}` : ""}`
}

/** @param {Readonly<Record<string, unknown>>} record */
function formatSignoffSummary(record) {
  const phases = Array.isArray(record.phases)
    ? record.phases
        .filter(isUnknownRecord)
        .map((phase) => {
          const name = typeof phase.name === "string" ? phase.name : "unknown"
          return `${name} ${formatDuration(phase.durationMs)}`
        })
        .join(" · ")
    : ""
  const status = record.status === "success" ? "succeeded" : "failed"
  const age = formatRecordAge(record.recordedAt)

  return (
    `Signoff: ${formatDuration(record.totalMs)} ${status} (${age}, ${shortCommit(record.commit)})` +
    (phases ? ` · ${phases}` : "")
  )
}

/** @param {Readonly<Record<string, unknown>>} record */
function formatGeneratorProofSummary(record) {
  const age = formatRecordAge(record.recordedAt)
  const outcome = record.outcome === "cached" ? "cache hit" : "executed"

  return (
    `Generator proof: ${outcome} in ${formatDuration(record.durationMs)} ` +
    `(${age}, ${shortCommit(record.commit)}, task ${shortHash(record.taskHash)})`
  )
}

/** @param {unknown} milliseconds */
function formatDuration(milliseconds) {
  if (typeof milliseconds !== "number" || !Number.isFinite(milliseconds)) {
    return "unknown"
  }
  if (milliseconds < 1_000) {
    return `${Math.round(milliseconds)}ms`
  }
  if (milliseconds < 60_000) {
    return `${(milliseconds / 1_000).toFixed(1)}s`
  }

  const minutes = Math.floor(milliseconds / 60_000)
  const seconds = Math.round((milliseconds % 60_000) / 1_000)
  return `${minutes}m ${seconds}s`
}

/** @param {number} bytes */
function formatBytes(bytes) {
  if (bytes < 1_024 * 1_024) {
    return `${(bytes / 1_024).toFixed(1)} KiB`
  }
  return `${(bytes / (1_024 * 1_024)).toFixed(1)} MiB`
}

/** @param {unknown} recordedAt */
function formatRecordAge(recordedAt) {
  if (typeof recordedAt !== "string") {
    return "date unknown"
  }
  const elapsedMs = Date.now() - Date.parse(recordedAt)
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    return "date unknown"
  }
  if (elapsedMs < 60_000) {
    return "just now"
  }
  if (elapsedMs < 3_600_000) {
    return `${Math.floor(elapsedMs / 60_000)}m ago`
  }
  if (elapsedMs < 86_400_000) {
    return `${Math.floor(elapsedMs / 3_600_000)}h ago`
  }
  return `${Math.floor(elapsedMs / 86_400_000)}d ago`
}

/** @param {unknown} commit */
function shortCommit(commit) {
  return typeof commit === "string" && commit !== "unknown" ? commit.slice(0, 8) : "unknown commit"
}

/** @param {unknown} hash */
function shortHash(hash) {
  return typeof hash === "string" ? hash.slice(0, 8) : "unknown"
}

/** @param {string} logPath */
function relativeLogPath(logPath) {
  return path.relative(repositoryRoot, logPath) || "."
}

/** @param {unknown} error */
function formatError(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** @param {Record<string, unknown>} record */
function isSignoffTimingRecord(record) {
  if (
    record.schemaVersion !== 1 ||
    record.kind !== "signoff-timing" ||
    typeof record.recordedAt !== "string" ||
    typeof record.commit !== "string" ||
    (record.status !== "success" && record.status !== "failure") ||
    !Number.isFinite(record.totalMs) ||
    !Array.isArray(record.phases)
  ) {
    return false
  }

  return record.phases.every(
    (phase) =>
      isUnknownRecord(phase) &&
      typeof phase.name === "string" &&
      (phase.status === "success" || phase.status === "failure") &&
      Number.isFinite(phase.durationMs)
  )
}

/** @param {Record<string, unknown>} record */
function isGeneratorProofTimingRecord(record) {
  return (
    record.schemaVersion === 1 &&
    record.kind === "generator-proof-timing" &&
    typeof record.recordedAt === "string" &&
    typeof record.commit === "string" &&
    typeof record.taskHash === "string" &&
    (record.outcome === "cached" || record.outcome === "executed") &&
    Number.isFinite(record.durationMs)
  )
}
