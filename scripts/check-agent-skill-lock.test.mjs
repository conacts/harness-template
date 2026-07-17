import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import {
  MAX_CHANGED_SKILL_ENTRIES,
  auditLockChanges,
  inspectSkillPayload,
  verifyInstalledSkillPayloads,
} from "./check-agent-skill-lock.mjs"

const immutableRef = "a".repeat(40)

function skillEntry(overrides = {}) {
  return {
    source: "example/skills",
    sourceType: "github",
    ref: "v1.0.0",
    resolvedCommit: immutableRef,
    skillPath: "skills/example/SKILL.md",
    computedHash: "pending",
    ...overrides,
  }
}

test("audits a pinned payload with deterministic size and hash evidence", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-audit-"))

  try {
    const payloadRoot = join(fixtureRoot, "example")
    mkdirSync(payloadRoot, { recursive: true })
    writeFileSync(join(payloadRoot, "SKILL.md"), "# Example\n\nReview me.\n")

    const entry = skillEntry()
    const inspected = inspectSkillPayload({ entry, payloadRoot })
    const report = auditLockChanges({
      baseLock: { version: 1, skills: {} },
      currentLock: {
        version: 1,
        skills: { example: { ...entry, computedHash: inspected.computedHash } },
      },
      payloads: true,
      payloadsRoot: fixtureRoot,
    })

    assert.equal(report.ok, true)
    assert.equal(report.changedSkillCount, 1)
    assert.equal(report.changedSkills[0].payload.matchesLock, true)
    assert.match(report.changedSkills[0].payload.files[0].sourceUrl, new RegExp(immutableRef))
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test("rejects a changed skill without an immutable resolved commit", () => {
  const report = auditLockChanges({
    baseLock: { version: 1, skills: {} },
    currentLock: {
      version: 1,
      skills: { example: skillEntry({ resolvedCommit: undefined }) },
    },
  })

  assert.equal(report.ok, false)
  assert.match(report.errors[0], /resolvedCommit/u)
})

test("verifies installed GitHub payloads that do not have an immutable ref", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-install-verification-"))

  try {
    const payloadRoot = join(fixtureRoot, "legacy-skill")
    mkdirSync(payloadRoot, { recursive: true })
    writeFileSync(join(payloadRoot, "SKILL.md"), "# Reviewed legacy skill\n")

    const unpinnedEntry = skillEntry({ ref: undefined, resolvedCommit: undefined })
    const inspected = inspectSkillPayload({ entry: unpinnedEntry, payloadRoot })
    const lock = {
      version: 1,
      skills: {
        "legacy-skill": { ...unpinnedEntry, computedHash: inspected.computedHash },
      },
    }

    assert.deepEqual(verifyInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot }), {
      ok: true,
      verifiedSkills: 1,
      verifiedGitHubSkills: 1,
      failures: [],
    })

    writeFileSync(join(payloadRoot, "SKILL.md"), "# Unreviewed upstream change\n")
    const changedPayload = verifyInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot })

    assert.equal(changedPayload.ok, false)
    assert.equal(changedPayload.verifiedSkills, 0)
    assert.equal(changedPayload.verifiedGitHubSkills, 0)
    assert.match(changedPayload.failures[0], /does not match the reviewed lock hash/u)
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test("verifies installed well-known payloads against their reviewed hashes", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "well-known-skill-install-verification-"))

  try {
    const payloadRoot = join(fixtureRoot, "well-known-skill")
    mkdirSync(payloadRoot, { recursive: true })
    writeFileSync(join(payloadRoot, "SKILL.md"), "# Reviewed well-known skill\n")

    const entry = {
      source: "https://skills.example.test",
      sourceType: "well-known",
      computedHash: "pending",
    }
    const inspected = inspectSkillPayload({ entry, payloadRoot })
    const lock = {
      version: 1,
      skills: {
        "well-known-skill": { ...entry, computedHash: inspected.computedHash },
      },
    }

    assert.deepEqual(verifyInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot }), {
      ok: true,
      verifiedSkills: 1,
      verifiedGitHubSkills: 0,
      failures: [],
    })

    writeFileSync(join(payloadRoot, "SKILL.md"), "# Unreviewed well-known change\n")
    const changedPayload = verifyInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot })

    assert.equal(changedPayload.ok, false)
    assert.equal(changedPayload.verifiedSkills, 0)
    assert.match(changedPayload.failures[0], /does not match the reviewed lock hash/u)
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test("allows bounded non-GitHub entries without a Git ref", () => {
  const report = auditLockChanges({
    baseLock: { version: 1, skills: {} },
    currentLock: {
      version: 1,
      skills: {
        example: {
          source: "https://skills.example.test",
          sourceType: "well-known",
          computedHash: "reviewed",
        },
      },
    },
  })

  assert.equal(report.ok, true)
})

test("enforces the hard changed-entry cap", () => {
  const skills = Object.fromEntries(
    Array.from({ length: MAX_CHANGED_SKILL_ENTRIES + 1 }, (_, index) => [
      `skill-${index}`,
      skillEntry({ computedHash: createHash("sha256").update(String(index)).digest("hex") }),
    ])
  )
  const report = auditLockChanges({
    baseLock: { version: 1, skills: {} },
    currentLock: { version: 1, skills },
  })

  assert.equal(report.ok, false)
  assert.match(report.errors.at(-1), /hard cap/u)
})
