import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { makePrivateDirectorySync, repairPrivateFileSync } from "./platform-private-files.js"

const GENERATOR_PROOF_LOG_NAME = "generator-proof-timing.jsonl"
const GENERATOR_PROOF_PLATFORM_ENV = "HARNESS_GENERATOR_PROOF_PLATFORM"
const GENERATOR_PROOF_TASK = "generators:process-check"
const ROOT_GENERATOR_PROOF_TASK = "//#generators:process-check"

export type GeneratorProofTimingRecord = {
  readonly schemaVersion: 1
  readonly kind: "generator-proof-timing"
  readonly recordedAt: string
  readonly commit: string
  readonly taskHash: string
  readonly outcome: "cached" | "executed"
  readonly durationMs: number
}

export function parseGeneratorProofRunSummary(
  value: unknown,
  expectedTask = GENERATOR_PROOF_TASK
): Pick<GeneratorProofTimingRecord, "outcome" | "taskHash"> {
  if (!isUnknownRecord(value) || !Array.isArray(value.tasks) || value.tasks.length !== 1) {
    throw new Error("Expected one generator proof task in the Turbo run summary.")
  }

  const [task] = value.tasks as unknown[]
  if (!isUnknownRecord(task) || task.task !== expectedTask || typeof task.hash !== "string") {
    throw new Error(`Turbo did not summarize the expected ${expectedTask} task.`)
  }

  const cache = task.cache
  if (!isUnknownRecord(cache) || (cache.status !== "HIT" && cache.status !== "MISS")) {
    throw new Error("Turbo did not report a supported generator proof cache outcome.")
  }

  return {
    outcome: cache.status === "HIT" ? "cached" : "executed",
    taskHash: task.hash,
  }
}

export function appendGeneratorProofTimingRecord(
  repositoryRoot: string,
  record: GeneratorProofTimingRecord
): void {
  const stateDirectory = path.join(repositoryRoot, ".harness")
  const logDirectory = path.join(stateDirectory, "logs")
  const logPath = path.join(logDirectory, GENERATOR_PROOF_LOG_NAME)

  makePrivateDirectorySync(stateDirectory, repositoryRoot)
  makePrivateDirectorySync(logDirectory, stateDirectory)
  if (existsSync(logPath)) {
    repairPrivateFileSync(logPath)
  }
  appendFileSync(logPath, `${JSON.stringify(record)}\n`, { encoding: "utf8", mode: 0o600 })
  repairPrivateFileSync(logPath)
}

export function createGeneratorProofEnvironment(
  environment: NodeJS.ProcessEnv,
  platform = process.platform,
  architecture = process.arch
): NodeJS.ProcessEnv {
  return {
    ...environment,
    [GENERATOR_PROOF_PLATFORM_ENV]: `${platform}-${architecture}`,
  }
}

export function createGeneratorProofSpawnOptions(
  repositoryRoot: string,
  environment: NodeJS.ProcessEnv = process.env,
  platform = process.platform
) {
  return {
    cwd: repositoryRoot,
    env: createGeneratorProofEnvironment(environment, platform),
    shell: platform === "win32",
    stdio: "inherit" as const,
  }
}

export function classifyGeneratorProofProcessResult(result: {
  readonly error?: Error
  readonly status: number | null
}): number {
  if (result.error !== undefined) {
    throw result.error
  }

  return result.status ?? 1
}

export function selectGeneratorProofRecordCommit(
  proofCommit: string,
  currentCommit: string
): string {
  if (proofCommit !== currentCommit) {
    throw new Error(
      `Repository HEAD changed during the generator proof from ${proofCommit} to ${currentCommit}.`
    )
  }

  return proofCommit
}

function runGeneratorProofObservation(repositoryRoot: string): number {
  const summariesDirectory = path.join(repositoryRoot, ".turbo", "runs")
  const summariesBefore = listRunSummaries(summariesDirectory)
  const proofCommit = readRepositoryHead(repositoryRoot)
  const startedAt = performance.now()
  const pnpmCommand = process.platform === "win32" ? "pnpm.cmd" : "pnpm"
  const result = spawnSync(
    pnpmCommand,
    ["--silent", "turbo", "run", ROOT_GENERATOR_PROOF_TASK, "--ui=stream", "--summarize"],
    createGeneratorProofSpawnOptions(repositoryRoot)
  )

  const exitCode = classifyGeneratorProofProcessResult(result)
  if (exitCode !== 0) {
    return exitCode
  }

  const summaryPath = findGeneratorProofRunSummary(summariesDirectory, summariesBefore)
  const summary: unknown = JSON.parse(readFileSync(summaryPath, "utf8"))
  const observation = parseGeneratorProofRunSummary(summary)
  const commit = selectGeneratorProofRecordCommit(proofCommit, readRepositoryHead(repositoryRoot))
  const record = {
    schemaVersion: 1,
    kind: "generator-proof-timing",
    recordedAt: new Date().toISOString(),
    commit,
    taskHash: observation.taskHash,
    outcome: observation.outcome,
    durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
  } satisfies GeneratorProofTimingRecord

  appendGeneratorProofTimingRecord(repositoryRoot, record)
  process.stdout.write(`${JSON.stringify(record)}\n`)
  return 0
}

function readRepositoryHead(repositoryRoot: string): string {
  return execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: repositoryRoot,
    encoding: "utf8",
  }).trim()
}

function listRunSummaries(summariesDirectory: string): ReadonlySet<string> {
  if (!existsSync(summariesDirectory)) {
    return new Set()
  }

  return new Set(readdirSync(summariesDirectory).filter((entry) => entry.endsWith(".json")))
}

export function findGeneratorProofRunSummary(
  summariesDirectory: string,
  summariesBefore: ReadonlySet<string>,
  expectedTask = GENERATOR_PROOF_TASK
): string {
  const summariesAfter = [...listRunSummaries(summariesDirectory)]
  const newSummaries = summariesAfter.filter((entry) => !summariesBefore.has(entry))
  const matchingSummaries = newSummaries.filter((entry) => {
    try {
      const summary: unknown = JSON.parse(
        readFileSync(path.join(summariesDirectory, entry), "utf8")
      )
      parseGeneratorProofRunSummary(summary, expectedTask)
      return true
    } catch {
      return false
    }
  })
  const [matchingSummary] = matchingSummaries

  if (matchingSummaries.length !== 1 || matchingSummary === undefined) {
    throw new Error(
      `Expected one new Turbo run summary for ${expectedTask}, received ${matchingSummaries.length} matching of ${newSummaries.length} new summaries.`
    )
  }

  return path.join(summariesDirectory, matchingSummary)
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

const modulePath = fileURLToPath(import.meta.url)
if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === modulePath) {
  const repositoryRoot = path.resolve(path.dirname(modulePath), "../../..")

  try {
    process.exitCode = runGeneratorProofObservation(repositoryRoot)
  } catch (error) {
    process.stderr.write(
      `Could not record the generator proof cache outcome: ${error instanceof Error ? error.message : String(error)}\n`
    )
    process.exitCode = 1
  }
}
