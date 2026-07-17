import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import {
  MAX_CHANGED_SKILL_ENTRIES,
  PAYLOAD_HASH_ALGORITHM,
  assertSafeSkillLockNames,
  auditLockChanges,
  createAuditRestoreLock,
  inspectSkillPayload,
  pruneUnexpectedInstalledSkillPayloads,
  restoreAuditPayloads,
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
    payloadHashAlgorithm: PAYLOAD_HASH_ALGORITHM,
    payloadHash: "0".repeat(64),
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
        skills: {
          example: {
            ...entry,
            computedHash: inspected.computedHash,
            payloadHash: inspected.payloadHash,
          },
        },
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

test("rejects a changed installed payload during a payload-aware audit", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-audit-mismatch-"))

  try {
    const payloadRoot = join(fixtureRoot, "example")
    mkdirSync(payloadRoot, { recursive: true })
    writeFileSync(join(payloadRoot, "SKILL.md"), "# Reviewed payload\n")

    const entry = skillEntry()
    const reviewed = inspectSkillPayload({ entry, payloadRoot })
    writeFileSync(join(payloadRoot, "SKILL.md"), "# Unreviewed payload\n")

    const report = auditLockChanges({
      baseLock: { version: 1, skills: {} },
      currentLock: {
        version: 1,
        skills: {
          example: {
            ...entry,
            computedHash: reviewed.computedHash,
            payloadHash: reviewed.payloadHash,
          },
        },
      },
      payloads: true,
      payloadsRoot: fixtureRoot,
    })

    assert.equal(report.ok, false)
    assert.equal(report.changedSkills[0].payload.matchesLock, false)
    assert.match(report.errors[0], /installed payload hash/u)
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test("restores only changed payloads at immutable GitHub commits for audit", () => {
  const unchanged = skillEntry({ computedHash: "unchanged" })
  const changed = skillEntry({
    ref: "moving-tag",
    resolvedCommit: "b".repeat(40),
    computedHash: "changed",
  })
  const baseLock = {
    version: 1,
    skills: { unchanged, changed: skillEntry({ computedHash: "before" }) },
  }
  const currentLock = { version: 1, skills: { unchanged, changed } }

  assert.deepEqual(createAuditRestoreLock({ baseLock, currentLock }), {
    version: 1,
    skills: { changed },
  })

  const commands = []
  const runGit = (command, arguments_) => {
    commands.push([command, arguments_])
    if (arguments_.includes("rev-parse")) {
      return { status: 0, stdout: `${changed.resolvedCommit}\n` }
    }
    if (arguments_.includes("checkout")) {
      const sourceRoot = arguments_[arguments_.indexOf("-C") + 1]
      const skillRoot = join(sourceRoot, "skills", "example")
      mkdirSync(skillRoot, { recursive: true })
      writeFileSync(join(skillRoot, "SKILL.md"), "# Restored changed skill\n")
    }
    return { status: 0 }
  }
  const restore = restoreAuditPayloads({ baseLock, currentLock, runGit })

  try {
    assert.deepEqual(commands[1][1].slice(-2), [
      `https://github.com/${changed.source}.git`,
      changed.ref,
    ])
    assert.deepEqual(commands[2][1].slice(-2), ["rev-parse", "FETCH_HEAD^{commit}"])
    assert.equal(
      readFileSync(join(restore.payloadsRoot, "changed", "SKILL.md"), "utf8"),
      "# Restored changed skill\n"
    )
  } finally {
    restore.cleanup()
  }
})

test("rejects over-cap changes before restoring audit payloads", () => {
  const skills = Object.fromEntries(
    Array.from({ length: MAX_CHANGED_SKILL_ENTRIES + 1 }, (_, index) => [
      `skill-${index}`,
      skillEntry({ computedHash: createHash("sha256").update(String(index)).digest("hex") }),
    ])
  )
  let restoreCommandCount = 0

  assert.throws(
    () =>
      restoreAuditPayloads({
        baseLock: { version: 1, skills: {} },
        currentLock: { version: 1, skills },
        runGit: () => {
          restoreCommandCount += 1
          return { status: 0 }
        },
      }),
    /hard cap/u
  )
  assert.equal(restoreCommandCount, 0)
})

test("rejects unsafe skill names before restoring audit payloads", () => {
  const unsafeName = "../../checkout"
  const currentLock = { version: 1, skills: { [unsafeName]: skillEntry() } }
  let restoreCommandCount = 0

  assert.throws(() => assertSafeSkillLockNames(currentLock), /single safe directory names/u)
  assert.throws(
    () =>
      restoreAuditPayloads({
        baseLock: { version: 1, skills: {} },
        currentLock,
        runGit: () => {
          restoreCommandCount += 1
          return { status: 0 }
        },
      }),
    /single safe directory names/u
  )
  assert.equal(restoreCommandCount, 0)

  const report = auditLockChanges({
    baseLock: { version: 1, skills: {} },
    currentLock,
  })
  assert.equal(report.ok, false)
  assert.match(report.errors[0], /single safe directory names/u)
})

test("rejects an install ref that no longer resolves to the reviewed commit", () => {
  const changed = skillEntry({ ref: "moving-tag", resolvedCommit: "b".repeat(40) })
  const baseLock = { version: 1, skills: {} }
  const currentLock = { version: 1, skills: { changed } }
  const runGit = (_command, arguments_) => {
    if (arguments_.includes("rev-parse")) {
      return { status: 0, stdout: `${"c".repeat(40)}\n` }
    }
    return { status: 0 }
  }

  assert.throws(
    () => restoreAuditPayloads({ baseLock, currentLock, runGit }),
    /install ref moving-tag resolves to c{40}, expected b{40}/u
  )
})

test("delimits payload path and content records in the reviewed hash", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-framed-hash-"))

  try {
    const firstRoot = join(fixtureRoot, "first")
    const secondRoot = join(fixtureRoot, "second")
    mkdirSync(firstRoot, { recursive: true })
    mkdirSync(secondRoot, { recursive: true })
    writeFileSync(join(firstRoot, "ab"), "c")
    writeFileSync(join(secondRoot, "a"), "bc")

    const entry = skillEntry()
    const first = inspectSkillPayload({ entry, payloadRoot: firstRoot })
    const second = inspectSkillPayload({ entry, payloadRoot: secondRoot })

    assert.equal(first.computedHash, second.computedHash)
    assert.notEqual(first.payloadHash, second.payloadHash)

    const reviewedFirst = inspectSkillPayload({
      entry: { ...entry, computedHash: first.computedHash, payloadHash: first.payloadHash },
      payloadRoot: firstRoot,
    })
    const regroupedSecond = inspectSkillPayload({
      entry: { ...entry, computedHash: first.computedHash, payloadHash: first.payloadHash },
      payloadRoot: secondRoot,
    })

    assert.equal(reviewedFirst.matchesLock, true)
    assert.equal(regroupedSecond.matchesComputedHash, true)
    assert.equal(regroupedSecond.matchesPayloadHash, false)
    assert.equal(regroupedSecond.matchesLock, false)
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test("rejects symbolic links in reviewed skill payloads", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-symlink-"))

  try {
    const payloadRoot = join(fixtureRoot, "example")
    mkdirSync(payloadRoot, { recursive: true })
    writeFileSync(join(fixtureRoot, "external.md"), "# Model-visible content\n")
    symlinkSync(join(fixtureRoot, "external.md"), join(payloadRoot, "linked.md"))

    assert.throws(
      () => inspectSkillPayload({ entry: skillEntry(), payloadRoot }),
      /symbolic links are not allowed in reviewed skill payloads: linked\.md/u
    )
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true })
  }
})

test("rejects VCS and dependency directories in reviewed skill payloads", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-rejected-directories-"))

  try {
    for (const directoryName of [".git", "node_modules"]) {
      const payloadRoot = join(fixtureRoot, directoryName === ".git" ? "git" : "dependencies")
      const rejectedRoot = join(payloadRoot, directoryName)
      mkdirSync(rejectedRoot, { recursive: true })
      writeFileSync(join(payloadRoot, "SKILL.md"), "# Reviewed payload\n")
      writeFileSync(join(rejectedRoot, "model-visible.md"), "# Unreviewed content\n")

      assert.throws(
        () => inspectSkillPayload({ entry: skillEntry(), payloadRoot }),
        /VCS and dependency directories are not allowed in reviewed skill payloads/u
      )
    }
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

test("rejects a changed external skill without a versioned payload hash", () => {
  const report = auditLockChanges({
    baseLock: { version: 1, skills: {} },
    currentLock: {
      version: 1,
      skills: {
        example: skillEntry({ payloadHashAlgorithm: undefined, payloadHash: undefined }),
      },
    },
  })

  assert.equal(report.ok, false)
  assert.match(report.errors[0], /length-prefixed/u)
})

test("rejects a payload-hashed skill without computedHash evidence", () => {
  const entry = skillEntry({ computedHash: undefined })
  const lock = { version: 1, skills: { example: entry } }
  const report = auditLockChanges({
    baseLock: { version: 1, skills: {} },
    currentLock: lock,
  })

  assert.equal(report.ok, false)
  assert.match(report.errors[0], /computedHash/u)
  assert.deepEqual(verifyInstalledSkillPayloads({ lock, payloadsRoot: "/definitely/missing" }), {
    ok: false,
    verifiedSkills: 0,
    verifiedGitHubSkills: 0,
    failures: ["example: reviewed lock entry is missing computedHash"],
  })
})

test("verifies installed GitHub payloads that do not have an immutable ref", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "skill-install-verification-"))

  try {
    const payloadRoot = join(fixtureRoot, "legacy-skill")
    mkdirSync(payloadRoot, { recursive: true })
    writeFileSync(join(payloadRoot, "SKILL.md"), "# Reviewed legacy skill\n")

    const unpinnedEntry = skillEntry({
      ref: undefined,
      resolvedCommit: undefined,
      payloadHashAlgorithm: undefined,
      payloadHash: undefined,
    })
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

test("prunes installed skill payloads that are absent from the reviewed lock", () => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), "stale-installed-skills-"))

  try {
    const reviewedRoot = join(fixtureRoot, "reviewed-skill")
    const staleRoot = join(fixtureRoot, "removed-skill")
    mkdirSync(reviewedRoot, { recursive: true })
    mkdirSync(staleRoot, { recursive: true })
    writeFileSync(join(reviewedRoot, "SKILL.md"), "# Reviewed skill\n")
    writeFileSync(join(staleRoot, "SKILL.md"), "# Removed skill\n")

    const entry = skillEntry()
    const inspected = inspectSkillPayload({ entry, payloadRoot: reviewedRoot })
    const lock = {
      version: 1,
      skills: {
        "reviewed-skill": {
          ...entry,
          computedHash: inspected.computedHash,
          payloadHash: inspected.payloadHash,
        },
      },
    }

    const beforePrune = verifyInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot })
    assert.equal(beforePrune.ok, false)
    assert.match(beforePrune.failures[0], /removed-skill.*absent from the reviewed lock/u)

    assert.deepEqual(pruneUnexpectedInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot }), [
      "removed-skill",
    ])
    assert.deepEqual(verifyInstalledSkillPayloads({ lock, payloadsRoot: fixtureRoot }), {
      ok: true,
      verifiedSkills: 1,
      verifiedGitHubSkills: 1,
      failures: [],
    })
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
          payloadHashAlgorithm: PAYLOAD_HASH_ALGORITHM,
          payloadHash: "0".repeat(64),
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
