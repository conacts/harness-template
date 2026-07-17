#!/usr/bin/env node

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const MAX_CHANGED_SKILL_ENTRIES = 6
export const REVIEW_CHUNK_TOKEN_BUDGET = 1_000
export const PAYLOAD_HASH_ALGORITHM = "sha256-length-prefixed-v1"

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"))
}

function collectPayloadFiles(payloadRoot, currentDirectory = payloadRoot, files = []) {
  for (const entry of readdirSync(currentDirectory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue

    const fullPath = join(currentDirectory, entry.name)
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
  const failures = []
  let verifiedSkills = 0
  let verifiedGitHubSkills = 0

  for (const [name, entry] of Object.entries(lock.skills ?? {})) {
    if (typeof entry?.computedHash !== "string" || entry.computedHash.length === 0) {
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

function entriesEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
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
  const baseSkills = baseLock.skills ?? {}
  const currentSkills = currentLock.skills ?? {}
  const skillNames = [
    ...new Set([...Object.keys(baseSkills), ...Object.keys(currentSkills)]),
  ].sort()
  const changedSkills = []
  const errors = []

  for (const name of skillNames) {
    const before = baseSkills[name]
    const after = currentSkills[name]
    if (entriesEqual(before, after)) continue

    const change = before === undefined ? "added" : after === undefined ? "removed" : "modified"
    const evidence = { name, change, before: before ?? null, after: after ?? null }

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

  if (changedSkills.length > MAX_CHANGED_SKILL_ENTRIES) {
    errors.push(
      `skills-lock.json changes ${changedSkills.length} entries; split the change to the hard cap of ${MAX_CHANGED_SKILL_ENTRIES}`
    )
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
  try {
    const options = parseArguments(process.argv.slice(2))
    const report = auditLockChanges({
      baseLock: readBaseLock(options.base),
      currentLock: readJson(resolve("skills-lock.json")),
      payloads: options.payloads,
    })
    console.log(JSON.stringify({ command: "skills:audit", base: options.base, ...report }, null, 2))
    process.exit(report.ok ? 0 : 1)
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
    process.exit(1)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main()
