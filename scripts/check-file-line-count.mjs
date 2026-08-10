#!/usr/bin/env node

import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const repositoryRoot = path.resolve(scriptDirectory, "..")

const defaultMaximumLineCount = 800
const maximumLineCount = parseMaximumLineCount(process.argv, defaultMaximumLineCount)
const includeTests = process.argv.includes("--include-tests")

const ignoredDirectoryNames = new Set([
  ".agents",
  ".cache",
  ".experiments",
  ".git",
  ".harness",
  ".next",
  ".nitro",
  ".output",
  ".repos",
  ".turbo",
  ".vercel",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
])

const checkedExtensions = new Set([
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
  ".ts",
  ".tsx",
  ".toml",
  ".yaml",
  ".yml",
])

const ignoredFilePaths = new Set([
  "package-lock.json",
  "packages/api-client/src/openapi.generated.ts",
  "packages/api-client/src/openapi.json",
  "pnpm-lock.yaml",
  "skills-lock.json",
])

const ignoredPathPrefixes = [
  "docs/threads/",
  "packages/db/migrations/",
  "turbo/generators/snapshots/",
]

const testFilePattern = /\.(?:e2e|test|spec)\.[cm]?[jt]sx?$/

const advisory =
  "File exceeds the advisory line count but remains reviewable. Review it completely, then recommend a smaller cohesive module only when that materially improves delivery; never require a split solely for this threshold."

/** @type {Array<{ lineCount: number, path: string }>} */
const longFiles = []
/** @type {Array<{ lineCount: number, path: string }>} */
const longExcludedTestFiles = []

for (const filePath of collectCandidateFiles(repositoryRoot)) {
  const relativePath = toRelativePath(filePath)
  const lineCount = countFileLines(filePath)

  if (lineCount <= maximumLineCount) {
    continue
  }

  if (!includeTests && testFilePattern.test(relativePath)) {
    longExcludedTestFiles.push({ lineCount, path: relativePath })
    continue
  }

  longFiles.push({ lineCount, path: relativePath })
}

longFiles.sort(sortLineCountDescending)
longExcludedTestFiles.sort(sortLineCountDescending)

if (longFiles.length === 0) {
  console.log(
    `File line count advisory passed: no ${includeTests ? "" : "non-test "}files exceed ${maximumLineCount} lines.`
  )
} else {
  console.warn(
    `File line count advisory: ${longFiles.length} ${includeTests ? "" : "non-test "}file${
      longFiles.length === 1 ? "" : "s"
    } exceed ${maximumLineCount} lines.`
  )
  console.warn(advisory)

  for (const file of longFiles) {
    console.warn(`- ${file.path} (${file.lineCount} lines)`)
  }
}

if (!includeTests && longExcludedTestFiles.length > 0) {
  console.warn(
    `Excluded ${longExcludedTestFiles.length} test file${
      longExcludedTestFiles.length === 1 ? "" : "s"
    } above ${maximumLineCount} lines. Run pnpm file-lines:check:tests to include tests in the advisory.`
  )
}

/**
 * @param {string} directory
 * @returns {string[]}
 */
function collectCandidateFiles(directory) {
  /** @type {string[]} */
  const files = []

  for (const entry of readdirSync(directory)) {
    if (ignoredDirectoryNames.has(entry)) {
      continue
    }

    const filePath = path.join(directory, entry)
    const stats = statSync(filePath)

    if (stats.isDirectory()) {
      files.push(...collectCandidateFiles(filePath))
      continue
    }

    if (!stats.isFile()) {
      continue
    }

    const relativePath = toRelativePath(filePath)

    if (ignoredFilePaths.has(relativePath)) {
      continue
    }

    if (ignoredPathPrefixes.some((prefix) => relativePath.startsWith(prefix))) {
      continue
    }

    if (!checkedExtensions.has(path.extname(filePath))) {
      continue
    }

    files.push(filePath)
  }

  return files
}

/** @param {string} filePath */
function countFileLines(filePath) {
  const content = readFileSync(filePath, "utf8")

  if (content.length === 0) {
    return 0
  }

  const normalizedLineCount = content.split(/\r\n|\r|\n/u).length

  return content.endsWith("\n") || content.endsWith("\r")
    ? normalizedLineCount - 1
    : normalizedLineCount
}

/**
 * @param {readonly string[]} argv
 * @param {number} defaultValue
 */
function parseMaximumLineCount(argv, defaultValue) {
  const argument = argv.find((value) => value.startsWith("--max-lines="))

  if (argument === undefined) {
    return defaultValue
  }

  const parsed = Number.parseInt(argument.slice("--max-lines=".length), 10)

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    console.warn(`Ignoring invalid --max-lines value: ${argument}`)
    return defaultValue
  }

  return parsed
}

/**
 * @param {{ readonly lineCount: number, readonly path: string }} left
 * @param {{ readonly lineCount: number, readonly path: string }} right
 */
function sortLineCountDescending(left, right) {
  return right.lineCount - left.lineCount || left.path.localeCompare(right.path)
}

/** @param {string} filePath */
function toRelativePath(filePath) {
  return path.relative(repositoryRoot, filePath).split(path.sep).join("/")
}
