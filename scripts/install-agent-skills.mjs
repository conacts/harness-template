#!/usr/bin/env node

import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { inspectSkillPayload } from "./check-agent-skill-lock.mjs"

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

const failures = []
for (const [name, entry] of Object.entries(expectedLock.skills ?? {})) {
  if (!entry.ref) continue

  try {
    const payload = inspectSkillPayload({
      entry,
      payloadRoot: join(process.cwd(), ".agents", "skills", name),
    })
    if (!payload.matchesLock) {
      failures.push(`${name}: installed payload does not match the reviewed lock hash`)
    }
  } catch (error) {
    failures.push(`${name}: ${error.message}`)
  }
}

if (failures.length > 0) {
  console.error(JSON.stringify({ command: "skills:install", ok: false, failures }, null, 2))
  process.exit(1)
}

console.log(
  JSON.stringify({
    command: "skills:install",
    ok: true,
    verifiedImmutableSkills: Object.values(expectedLock.skills ?? {}).filter((entry) => entry.ref)
      .length,
  })
)
