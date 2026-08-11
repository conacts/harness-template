import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { isPlainObject } from "./review-progress-shared.mjs"

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const thisFile = "scripts/review-size-policy.unit.test.mjs"
const trackedFiles = execFileSync("git", ["ls-files", "-z"], {
  cwd: repositoryRoot,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean)

const textExtensions = new Set([
  ".cjs",
  ".cts",
  ".hbs",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mdx",
  ".mjs",
  ".mts",
  ".toml",
  ".ts",
  ".tsx",
  ".yaml",
  ".yml",
])

const retiredThresholdPattern = new RegExp(
  `\\b${["8", "00"].join("")}(?:-line|\\s+lines?)\\b`,
  "iu"
)
const retiredCommandPattern = new RegExp(["file", "lines:check"].join("-"), "u")
const retiredCheckerPattern = new RegExp(`${["check-file", "line-count"].join("-")}\\.mjs`, "u")
const retiredSkillPattern = new RegExp(["code", "review", "change", "size"].join("-"), "u")
const numericLineEligibilityPatterns = [
  /\b\d[\d,_]*\s+(?:changed[- ]*)?lines?\b[^\n]{0,100}\b(?:ceiling|eligib\w*|gate|limit|maximum|threshold)\b/iu,
  /\b(?:ceiling|eligib\w*|gate|limit|maximum|threshold)\b[^\n]{0,100}\b\d[\d,_]*\s+(?:changed[- ]*)?lines?\b/iu,
]

void test("repository policy contains no fixed changed-line review threshold", () => {
  /** @type {string[]} */
  const violations = []
  const generatedSkillsRoot = path.join(repositoryRoot, ".agents/skills")
  const policyFiles = [
    ...trackedFiles,
    ...(existsSync(generatedSkillsRoot) ? collectFiles(generatedSkillsRoot) : []),
  ]

  for (const file of policyFiles) {
    const absolutePath = path.isAbsolute(file) ? file : path.join(repositoryRoot, file)
    if (file === thisFile || !textExtensions.has(path.extname(file)) || !existsSync(absolutePath)) {
      continue
    }
    const content = readFileSync(absolutePath, "utf8")
    if (retiredThresholdPattern.test(content)) {
      violations.push(`${file}: contains the retired numeric line threshold`)
    }
    if (
      retiredCommandPattern.test(content) ||
      retiredCheckerPattern.test(content) ||
      retiredSkillPattern.test(content)
    ) {
      violations.push(`${file}: references the retired file-line checker`)
    }
    if (numericLineEligibilityPatterns.some((pattern) => pattern.test(content))) {
      violations.push(`${file}: contains a numeric line eligibility rule`)
    }
  }

  assert.deepEqual(violations, [])
})

/** @param {string} directory */
function collectFiles(directory) {
  /** @type {string[]} */
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...collectFiles(entryPath))
    } else if (entry.isFile()) {
      files.push(entryPath)
    }
  }
  return files
}

void test("automation contracts keep staging guidance qualitative", () => {
  const reviewer = readFileSync(
    path.join(repositoryRoot, "docs/automation/reviewer-automation.md"),
    "utf8"
  )
  for (const [label, pattern] of [
    ["actual diff", /actual\s+diff/u],
    ["dependency boundaries", /dependency\s+boundaries/u],
    ["risk", /\brisk\b/u],
    ["independent delivery value", /independent\s+delivery\s+value/u],
  ]) {
    assert.match(reviewer, pattern, `reviewer contract is missing ${label}`)
  }

  const responder = readFileSync(
    path.join(repositoryRoot, "docs/automation/responder-automation.md"),
    "utf8"
  )
  assert.ok(responder.includes("Do not turn review size"))

  const janitor = readFileSync(
    path.join(repositoryRoot, "docs/automation/janitor-automation.md"),
    "utf8"
  )
  assert.match(
    janitor,
    /never\s+derives\s+routing\s+labels,\s+status,\s+verdict,\s+or\s+merge\s+behavior/u
  )

  /** @type {unknown} */
  const packageManifest = JSON.parse(
    readFileSync(path.join(repositoryRoot, "package.json"), "utf8")
  )
  assert.ok(isPlainObject(packageManifest))
  assert.ok(isPlainObject(packageManifest.scripts))
  assert.equal(
    packageManifest.scripts.lint,
    "oxlint . --report-unused-disable-directives-severity=warn --max-warnings=0"
  )
})
