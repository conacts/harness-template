#!/usr/bin/env node

import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const lockPath = join(process.cwd(), "skills-lock.json")

function normalizeWellKnownSkillSources() {
  const lock = JSON.parse(readFileSync(lockPath, "utf8"))

  for (const skill of Object.values(lock.skills ?? {})) {
    // The Skills CLI can write the evlog well-known source as a bare domain,
    // but installs currently resolve through the explicit HTTPS source.
    if (skill?.sourceType === "well-known" && skill.source === "evlog.dev") {
      skill.source = "https://www.evlog.dev"
    }
  }

  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`)
}

normalizeWellKnownSkillSources()

const install = spawnSync("npx", ["--yes", "skills@1.5.7", "experimental_install"], {
  stdio: "inherit",
})

normalizeWellKnownSkillSources()

if (install.error) {
  throw install.error
}

process.exit(install.status ?? 1)
