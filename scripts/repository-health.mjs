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
const healthLogDirectory = path.join(repositoryRoot, ".harness", "logs")
const setupLogPath = path.join(healthLogDirectory, "worktree-setup.jsonl")
const benchmarkLogPath = path.join(healthLogDirectory, "worktree-benchmark.jsonl")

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

function parseOptions(args) {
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

function safeGitValue(args) {
  try {
    return runGit(args).trim()
  } catch {
    return ""
  }
}

function appendRecord(logPath, record) {
  mkdirSync(healthLogDirectory, { recursive: true })
  appendFileSync(logPath, `${JSON.stringify(record)}\n`, "utf8")
}

function readLatestRecord(logPath) {
  try {
    const lines = readFileSync(logPath, "utf8").trim().split("\n")
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      if (lines[index].trim().length === 0) {
        continue
      }

      try {
        return JSON.parse(lines[index])
      } catch {
        // Skip a partial final line left by an interrupted write.
      }
    }
  } catch {
    return undefined
  }

  return undefined
}

function numberOption(name) {
  const value = options.get(name)
  if (value === undefined || value === "") {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null
}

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
        process.stderr.write(`Could not remove benchmark worktree: ${error.message}\n`)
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

  const skillsLock = readJson(path.join(repositoryRoot, "skills-lock.json"), { skills: {} })
  const skills = Object.values(skillsLock.skills ?? {})

  return {
    trackedFiles: trackedPaths.length,
    trackedBytes,
    workspaces: countWorkspaces(),
    skills: skills.length,
    skillSources: new Set(skills.map((skill) => skill.source)).size,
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

function readJson(filePath, fallback) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"))
  } catch {
    return fallback
  }
}

function printRepositoryHealth() {
  const surface = collectRepositorySurface()
  const latestBenchmark = readLatestRecord(benchmarkLogPath)
  const latestSetup = readLatestRecord(setupLogPath)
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

  process.stdout.write(`  Local logs: ${relativeLogPath(healthLogDirectory)}/\n`)
}

function formatSetupSummary(record) {
  const status =
    record.status === "success" ? "" : ` failed at ${record.failedPhase ?? "unknown phase"}`
  const phaseEntries = [
    ["install", record.phases?.installMs],
    ["skills", record.phases?.skillsInstallMs],
    ["effect", record.phases?.effectSourceMs],
    ["codex", record.phases?.codexSetupMs],
    ["env", record.phases?.envBootstrapMs],
    ["runtime", record.phases?.runtimeSetupMs],
    ["build", record.phases?.buildMs],
  ].filter((entry) => Number.isFinite(entry[1]))
  const phases = phaseEntries
    .map(([name, milliseconds]) => `${name} ${formatDuration(milliseconds)}`)
    .join(" · ")
  const age = record.recordedAt ? `, ${formatRecordAge(record.recordedAt)}` : ""

  return `Worktree setup: ${formatDuration(record.totalMs)}${status}${age}${phases ? ` · ${phases}` : ""}`
}

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds)) {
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

function formatBytes(bytes) {
  if (bytes < 1_024 * 1_024) {
    return `${(bytes / 1_024).toFixed(1)} KiB`
  }
  return `${(bytes / (1_024 * 1_024)).toFixed(1)} MiB`
}

function formatRecordAge(recordedAt) {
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

function shortCommit(commit) {
  return typeof commit === "string" && commit !== "unknown" ? commit.slice(0, 8) : "unknown commit"
}

function relativeLogPath(logPath) {
  return path.relative(repositoryRoot, logPath) || "."
}
