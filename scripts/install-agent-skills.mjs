#!/usr/bin/env node

import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import {
  assertSafeSkillLockNames,
  pruneUnexpectedInstalledSkillPayloads,
  verifyInstalledSkillPayloads,
} from "./check-agent-skill-lock.mjs"

const lockPath = join(process.cwd(), "skills-lock.json")

function normalizeWellKnownSkillSources(lock) {
  for (const skill of Object.values(lock.skills ?? {})) {
    // The Skills CLI can write the evlog well-known source as a bare domain,
    // but installs currently resolve through the explicit HTTPS source.
    if (skill?.sourceType === "well-known" && skill.source === "evlog.dev") {
      skill.source = "https://www.evlog.dev"
    }
  }

  return lock
}

function writeLock(lock) {
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`)
}

const expectedLock = normalizeWellKnownSkillSources(JSON.parse(readFileSync(lockPath, "utf8")))
assertSafeSkillLockNames(expectedLock)
writeLock(expectedLock)

const install = spawnSync("npx", ["--yes", "skills@1.5.7", "experimental_install"], {
  stdio: "inherit",
})

// A restore must not turn into an unaudited update when the upstream CLI
// records whatever payload happens to be current.
writeLock(expectedLock)

if (install.error) {
  throw install.error
}

if (install.status !== 0) {
  process.exit(install.status ?? 1)
}

const removedSkills = pruneUnexpectedInstalledSkillPayloads({
  lock: expectedLock,
  payloadsRoot: join(process.cwd(), ".agents", "skills"),
})
const verification = verifyInstalledSkillPayloads({
  lock: expectedLock,
  payloadsRoot: join(process.cwd(), ".agents", "skills"),
})

if (!verification.ok) {
  console.error(
    JSON.stringify(
      { command: "skills:install", ok: false, failures: verification.failures },
      null,
      2
    )
  )
  process.exit(1)
}

console.log(
  JSON.stringify({
    command: "skills:install",
    ok: true,
    removedSkills,
    verifiedSkills: verification.verifiedSkills,
    verifiedGitHubSkills: verification.verifiedGitHubSkills,
  })
)
