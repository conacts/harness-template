#!/usr/bin/env node

import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, isAbsolute, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const MAX_CHANGED_SKILL_ENTRIES = 6
export const REVIEW_CHUNK_TOKEN_BUDGET = 1_000
export const PAYLOAD_HASH_ALGORITHM = "sha256-length-prefixed-v1"
const SAFE_SKILL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"))
}

function invalidSkillNameError(name) {
  return `${name}: skill names must be single safe directory names`
}

function isSafeSkillName(name) {
  return SAFE_SKILL_NAME_PATTERN.test(name)
}

export function assertSafeSkillLockNames(lock) {
  for (const name of Object.keys(lock.skills ?? {})) {
    if (!isSafeSkillName(name)) throw new Error(invalidSkillNameError(name))
  }
}

function collectPayloadFiles(payloadRoot, currentDirectory = payloadRoot, files = []) {
  for (const entry of readdirSync(currentDirectory, { withFileTypes: true })) {
    const fullPath = join(currentDirectory, entry.name)
    if ((entry.name === ".git" || entry.name === "node_modules") && entry.isDirectory()) {
      const relativePath = relative(payloadRoot, fullPath).split("\\").join("/")
      throw new Error(
        `VCS and dependency directories are not allowed in reviewed skill payloads: ${relativePath}`
      )
    }

    if (entry.isDirectory()) collectPayloadFiles(payloadRoot, fullPath, files)
    else if (entry.isFile()) files.push(fullPath)
    else if (entry.isSymbolicLink()) {
      const relativePath = relative(payloadRoot, fullPath).split("\\").join("/")
      throw new Error(`symbolic links are not allowed in reviewed skill payloads: ${relativePath}`)
    }
  }

  return files
}

function immutablePayloadUrl(entry, relativePath) {
  if (entry.sourceType !== "github" || !entry.resolvedCommit || !entry.skillPath) return null

  const payloadPath = join(dirname(entry.skillPath), relativePath).split("\\").join("/")
  return `https://github.com/${entry.source}/blob/${entry.resolvedCommit}/${payloadPath}`
}

function updateLengthPrefixed(hash, value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8")
  const length = Buffer.alloc(8)
  length.writeBigUInt64BE(BigInt(bytes.length))
  hash.update(length)
  hash.update(bytes)
}

function hasVersionedPayloadHash(entry) {
  return (
    entry?.payloadHashAlgorithm === PAYLOAD_HASH_ALGORITHM &&
    typeof entry.payloadHash === "string" &&
    /^[0-9a-f]{64}$/u.test(entry.payloadHash)
  )
}

export function inspectSkillPayload({ entry, payloadRoot }) {
  const files = collectPayloadFiles(payloadRoot).sort((left, right) =>
    relative(payloadRoot, left).localeCompare(relative(payloadRoot, right))
  )
  const folderHash = createHash("sha256")
  const payloadHash = createHash("sha256")
  updateLengthPrefixed(payloadHash, PAYLOAD_HASH_ALGORITHM)
  updateLengthPrefixed(payloadHash, String(files.length))
  let byteCount = 0
  let characterCount = 0
  let lineCount = 0

  const fileEvidence = files.map((filePath) => {
    const contents = readFileSync(filePath)
    const text = contents.toString("utf8")
    const relativePath = relative(payloadRoot, filePath).split("\\").join("/")
    const fileLineCount = (text.match(/\n/g) ?? []).length
    const estimatedTokens = Math.ceil(text.length / 4)

    folderHash.update(relativePath)
    folderHash.update(contents)
    updateLengthPrefixed(payloadHash, relativePath)
    updateLengthPrefixed(payloadHash, contents)
    byteCount += contents.length
    characterCount += text.length
    lineCount += fileLineCount

    return {
      path: relativePath,
      bytes: contents.length,
      lines: fileLineCount,
      estimatedTokens,
      reviewChunks: Math.ceil(estimatedTokens / REVIEW_CHUNK_TOKEN_BUDGET),
      sha256: createHash("sha256").update(contents).digest("hex"),
      sourceUrl: immutablePayloadUrl(entry, relativePath),
    }
  })

  const computedHash = folderHash.digest("hex")
  const versionedPayloadHash = payloadHash.digest("hex")
  const matchesComputedHash = computedHash === entry.computedHash
  const matchesPayloadHash =
    entry.payloadHash === undefined ||
    (entry.payloadHashAlgorithm === PAYLOAD_HASH_ALGORITHM &&
      versionedPayloadHash === entry.payloadHash)
  const estimatedTokens = Math.ceil(characterCount / 4)

  return {
    computedHash,
    payloadHashAlgorithm: PAYLOAD_HASH_ALGORITHM,
    payloadHash: versionedPayloadHash,
    matchesLock: matchesComputedHash && matchesPayloadHash,
    matchesComputedHash,
    matchesPayloadHash,
    files: fileEvidence,
    totals: {
      files: fileEvidence.length,
      bytes: byteCount,
      lines: lineCount,
      estimatedTokens,
      reviewChunks: Math.ceil(estimatedTokens / REVIEW_CHUNK_TOKEN_BUDGET),
    },
  }
}

export function verifyInstalledSkillPayloads({ lock, payloadsRoot = resolve(".agents/skills") }) {
  assertSafeSkillLockNames(lock)
  const failures = []
  let verifiedSkills = 0
  let verifiedGitHubSkills = 0
  const reviewedSkillNames = new Set(Object.keys(lock.skills ?? {}))

  if (existsSync(payloadsRoot)) {
    for (const entry of readdirSync(payloadsRoot, { withFileTypes: true })) {
      if (!reviewedSkillNames.has(entry.name)) {
        failures.push(`${entry.name}: installed payload is absent from the reviewed lock`)
      }
    }
  }

  for (const [name, entry] of Object.entries(lock.skills ?? {})) {
    if (typeof entry?.computedHash !== "string" || entry.computedHash.length === 0) {
      failures.push(`${name}: reviewed lock entry is missing computedHash`)
      continue
    }

    try {
      const payload = inspectSkillPayload({
        entry,
        payloadRoot: join(payloadsRoot, name),
      })
      if (!payload.matchesLock) {
        failures.push(`${name}: installed payload does not match the reviewed lock hash`)
        continue
      }

      verifiedSkills += 1
      if (entry.sourceType === "github") verifiedGitHubSkills += 1
    } catch (error) {
      failures.push(`${name}: ${error.message}`)
    }
  }

  return {
    ok: failures.length === 0,
    verifiedSkills,
    verifiedGitHubSkills,
    failures,
  }
}

export function pruneUnexpectedInstalledSkillPayloads({
  lock,
  payloadsRoot = resolve(".agents/skills"),
}) {
  assertSafeSkillLockNames(lock)
  if (!existsSync(payloadsRoot)) return []

  const reviewedSkillNames = new Set(Object.keys(lock.skills ?? {}))
  const removedSkills = []

  for (const entry of readdirSync(payloadsRoot, { withFileTypes: true })) {
    if (reviewedSkillNames.has(entry.name)) continue

    rmSync(join(payloadsRoot, entry.name), { recursive: true, force: true })
    removedSkills.push(entry.name)
  }

  return removedSkills.sort()
}

function entriesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function changedSkillEntries({ baseLock, currentLock }) {
  const baseSkills = baseLock.skills ?? {}
  const currentSkills = currentLock.skills ?? {}
  const skillNames = [
    ...new Set([...Object.keys(baseSkills), ...Object.keys(currentSkills)]),
  ].sort()

  return skillNames
    .map((name) => ({ name, before: baseSkills[name], after: currentSkills[name] }))
    .filter(({ before, after }) => !entriesEqual(before, after))
}

function changedSkillCapError(changedSkillCount) {
  return `skills-lock.json changes ${changedSkillCount} entries; split the change to the hard cap of ${MAX_CHANGED_SKILL_ENTRIES}`
}

function assertChangedSkillEntryCap({ baseLock, currentLock }) {
  const changedSkillCount = changedSkillEntries({ baseLock, currentLock }).length
  if (changedSkillCount > MAX_CHANGED_SKILL_ENTRIES) {
    throw new Error(changedSkillCapError(changedSkillCount))
  }
}

function installableAuditEntry(entry) {
  if (entry?.sourceType === "well-known" && entry.source === "evlog.dev") {
    return { ...entry, source: "https://www.evlog.dev" }
  }

  return entry
}

export function createAuditRestoreLock({ baseLock, currentLock }) {
  const changedSkills = Object.fromEntries(
    changedSkillEntries({ baseLock, currentLock })
      .filter(({ after }) => after !== undefined)
      .map(({ name, after }) => [name, installableAuditEntry(after)])
  )

  return { version: currentLock.version ?? 1, skills: changedSkills }
}

function runRestoreCommand(runCommand, command, arguments_, options, label) {
  const result = runCommand(command, arguments_, options)
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${label} exited with status ${result.status ?? 1}`)
  }

  return result
}

function validateGitHubAuditEntry(name, entry) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(entry.source ?? "")) {
    throw new Error(`${name}: invalid GitHub source for payload restore`)
  }
  if (!/^[0-9a-f]{40}$/u.test(entry.resolvedCommit ?? "")) {
    throw new Error(`${name}: missing immutable GitHub commit for payload restore`)
  }
  if (typeof entry.ref !== "string" || entry.ref.length === 0) {
    throw new Error(`${name}: missing install ref for payload restore`)
  }
  if (
    typeof entry.skillPath !== "string" ||
    isAbsolute(entry.skillPath) ||
    entry.skillPath.split(/[\\/]/u).includes("..")
  ) {
    throw new Error(`${name}: invalid skillPath for payload restore`)
  }
}

function restoreGitHubAuditPayloads({ entries, payloadsRoot, restoreRoot, runGit }) {
  const sources = new Map()

  for (const [name, entry] of entries) {
    validateGitHubAuditEntry(name, entry)
    const sourceKey = `${entry.source}@${entry.ref}@${entry.resolvedCommit}`
    let sourceRoot = sources.get(sourceKey)

    if (!sourceRoot) {
      sourceRoot = join(restoreRoot, "sources", String(sources.size))
      mkdirSync(sourceRoot, { recursive: true })
      runRestoreCommand(
        runGit,
        "git",
        ["init", "--quiet", sourceRoot],
        { stdio: "inherit" },
        "git init"
      )
      runRestoreCommand(
        runGit,
        "git",
        [
          "-C",
          sourceRoot,
          "fetch",
          "--quiet",
          "--depth=1",
          `https://github.com/${entry.source}.git`,
          entry.ref,
        ],
        { stdio: "inherit" },
        `${name}: install ref fetch`
      )
      const resolvedRef = runRestoreCommand(
        runGit,
        "git",
        ["-C", sourceRoot, "rev-parse", "FETCH_HEAD^{commit}"],
        { encoding: "utf8" },
        `${name}: install ref resolution`
      )
      const resolvedRefCommit = String(resolvedRef.stdout ?? "")
        .trim()
        .toLowerCase()
      if (resolvedRefCommit !== entry.resolvedCommit) {
        throw new Error(
          `${name}: install ref ${entry.ref} resolves to ${resolvedRefCommit || "no commit"}, expected ${entry.resolvedCommit}`
        )
      }
      runRestoreCommand(
        runGit,
        "git",
        ["-C", sourceRoot, "checkout", "--quiet", "FETCH_HEAD"],
        { stdio: "inherit" },
        `${name}: immutable payload checkout`
      )
      sources.set(sourceKey, sourceRoot)
    }

    const skillRoot = resolve(sourceRoot, dirname(entry.skillPath))
    const sourceRelativePath = relative(sourceRoot, skillRoot)
    if (sourceRelativePath.startsWith("..") || isAbsolute(sourceRelativePath)) {
      throw new Error(`${name}: skillPath escapes the immutable source checkout`)
    }
    cpSync(skillRoot, join(payloadsRoot, name), { recursive: true })
  }
}

function restoreOtherAuditPayloads({ entries, payloadsRoot, restoreRoot, runInstall }) {
  if (entries.length === 0) return

  const installRoot = join(restoreRoot, "external")
  mkdirSync(installRoot, { recursive: true })
  writeFileSync(
    join(installRoot, "skills-lock.json"),
    `${JSON.stringify({ version: 1, skills: Object.fromEntries(entries) }, null, 2)}\n`
  )
  runRestoreCommand(
    runInstall,
    "npx",
    ["--yes", "skills@1.5.7", "experimental_install"],
    { cwd: installRoot, stdio: "inherit" },
    "changed external skill payload restore"
  )

  for (const [name] of entries) {
    cpSync(join(installRoot, ".agents", "skills", name), join(payloadsRoot, name), {
      recursive: true,
    })
  }
}

export function restoreAuditPayloads({
  baseLock,
  currentLock,
  runInstall = spawnSync,
  runGit = spawnSync,
}) {
  assertSafeSkillLockNames(currentLock)
  assertChangedSkillEntryCap({ baseLock, currentLock })
  const restoreLock = createAuditRestoreLock({ baseLock, currentLock })
  if (Object.keys(restoreLock.skills).length === 0) {
    return { payloadsRoot: undefined, cleanup() {} }
  }

  const restoreRoot = mkdtempSync(join(tmpdir(), "skill-audit-restore-"))

  try {
    const payloadsRoot = join(restoreRoot, ".agents", "skills")
    mkdirSync(payloadsRoot, { recursive: true })
    const entries = Object.entries(restoreLock.skills)
    restoreGitHubAuditPayloads({
      entries: entries.filter(([, entry]) => entry.sourceType === "github"),
      payloadsRoot,
      restoreRoot,
      runGit,
    })
    restoreOtherAuditPayloads({
      entries: entries.filter(([, entry]) => entry.sourceType !== "github"),
      payloadsRoot,
      restoreRoot,
      runInstall,
    })

    return {
      payloadsRoot,
      cleanup() {
        rmSync(restoreRoot, { recursive: true, force: true })
      },
    }
  } catch (error) {
    rmSync(restoreRoot, { recursive: true, force: true })
    throw error
  }
}

function isImmutableGitHubEntry(entry) {
  return (
    entry?.sourceType === "github" &&
    typeof entry.ref === "string" &&
    entry.ref.length > 0 &&
    typeof entry.resolvedCommit === "string" &&
    /^[0-9a-f]{40}$/u.test(entry.resolvedCommit)
  )
}

export function auditLockChanges({
  baseLock,
  currentLock,
  payloads = false,
  payloadsRoot = resolve(".agents/skills"),
}) {
  const changedEntries = changedSkillEntries({ baseLock, currentLock })
  const changedSkills = []
  const errors = []

  for (const { name, before, after } of changedEntries) {
    const change = before === undefined ? "added" : after === undefined ? "removed" : "modified"
    const evidence = { name, change, before: before ?? null, after: after ?? null }

    if (!isSafeSkillName(name)) {
      errors.push(invalidSkillNameError(name))
    }

    if (after?.sourceType === "github" && !isImmutableGitHubEntry(after)) {
      errors.push(
        `${name}: added or modified skill entries require an install ref and full resolvedCommit`
      )
    }

    if (after && !hasVersionedPayloadHash(after)) {
      errors.push(
        `${name}: added or modified skill entries require ${PAYLOAD_HASH_ALGORITHM} payloadHash evidence`
      )
    }

    if (after && (typeof after.computedHash !== "string" || after.computedHash.length === 0)) {
      errors.push(`${name}: added or modified skill entries require computedHash evidence`)
    }

    if (after && payloads) {
      try {
        evidence.payload = inspectSkillPayload({
          entry: after,
          payloadRoot: join(payloadsRoot, name),
        })
        if (!evidence.payload.matchesLock) {
          errors.push(`${name}: installed payload hash does not match computedHash`)
        }
      } catch (error) {
        errors.push(`${name}: could not inspect installed payload (${error.message})`)
      }
    }

    changedSkills.push(evidence)
  }

  if (changedEntries.length > MAX_CHANGED_SKILL_ENTRIES) {
    errors.push(changedSkillCapError(changedEntries.length))
  }

  return {
    ok: errors.length === 0,
    limits: {
      changedSkillEntries: MAX_CHANGED_SKILL_ENTRIES,
      estimatedTokensPerReviewChunk: REVIEW_CHUNK_TOKEN_BUDGET,
    },
    changedSkillCount: changedSkills.length,
    changedSkills,
    errors,
  }
}

function parseArguments(arguments_) {
  const options = { base: process.env.SKILLS_AUDIT_BASE ?? "origin/main", payloads: false }

  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index]
    if (argument === "--payloads") options.payloads = true
    else if (argument === "--base") {
      options.base = arguments_[index + 1]
      index += 1
    } else throw new Error(`Unknown argument: ${argument}`)
  }

  return options
}

function readBaseLock(base) {
  return JSON.parse(execFileSync("git", ["show", `${base}:skills-lock.json`], { encoding: "utf8" }))
}

function main() {
  let cleanup = () => {}

  try {
    const options = parseArguments(process.argv.slice(2))
    const baseLock = readBaseLock(options.base)
    const currentLock = readJson(resolve("skills-lock.json"))
    const restored = options.payloads
      ? restoreAuditPayloads({ baseLock, currentLock })
      : { payloadsRoot: undefined, cleanup() {} }
    cleanup = restored.cleanup
    const report = auditLockChanges({
      baseLock,
      currentLock,
      payloads: options.payloads,
      payloadsRoot: restored.payloadsRoot,
    })
    console.log(JSON.stringify({ command: "skills:audit", base: options.base, ...report }, null, 2))
    process.exitCode = report.ok ? 0 : 1
  } catch (error) {
    console.error(
      JSON.stringify(
        {
          command: "skills:audit",
          ok: false,
          failure: error instanceof Error ? error.message : String(error),
        },
        null,
        2
      )
    )
    process.exitCode = 1
  } finally {
    cleanup()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main()
