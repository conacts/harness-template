import { execFileSync } from "node:child_process"
import { isUtf8 } from "node:buffer"
import fs from "node:fs"
import path from "node:path"

import { Effect } from "effect"

import { ProjectRenameError, ProjectRenameValidationError } from "./errors.js"
import { slugify } from "./workspace.js"

export type ProjectIdentity = {
  readonly displayName: string
  readonly slug: string
  readonly snakeName: string
}

export type ProjectRenameMode = "check" | "dry-run" | "write"

export type ProjectRenamePathChange = {
  readonly path: string
  readonly replacements: number
}

export type ProjectRenameSkippedPath = {
  readonly path: string
  readonly reason:
    | "invalid-utf8-tracked-file"
    | "non-text-tracked-file"
    | "repository-reference-preserved"
    | "symbolic-link"
}

export type ProjectRenameUnresolvedPath = {
  readonly count: number
  readonly path: string
  readonly token: string
}

export type ProjectRenameResult = {
  readonly changed: readonly ProjectRenamePathChange[]
  readonly from: ProjectIdentity
  readonly ignored: readonly string[]
  readonly mode: ProjectRenameMode
  readonly ok: boolean
  readonly schemaVersion: 1
  readonly skipped: readonly ProjectRenameSkippedPath[]
  readonly to: ProjectIdentity
  readonly unresolved: readonly ProjectRenameUnresolvedPath[]
}

type TrackedTextFile = {
  readonly contents: string
  readonly path: string
}

type PlannedTextFile = TrackedTextFile & {
  readonly nextContents: string
  readonly replacements: number
}

type ReplacementSegment = {
  readonly contents: string
  readonly intentional: boolean
}

type TextRange = {
  readonly end: number
  readonly start: number
}

const ignoredRuntimePaths: readonly string[] = [
  ".harness/**",
  ".env.local",
  "**/.env.local",
  ".codex/.env.local",
  ".repos/**",
]
const textExtensions = new Set([
  ".cjs",
  ".css",
  ".example",
  ".html",
  ".js",
  ".json",
  ".jsx",
  ".md",
  ".mjs",
  ".mts",
  ".toml",
  ".ts",
  ".tsx",
  ".txt",
  ".yaml",
  ".yml",
])
const textFilenames = new Set(["Dockerfile", "Dockerfile.agent", "LICENSE"])

export const renameProjectEffect = Effect.fn("harness.project.rename")(function* (options: {
  readonly currentProjectName: string
  readonly mode: ProjectRenameMode
  readonly projectName: string
  readonly repoRoot: string
}) {
  const from = yield* normalizeProjectIdentityEffect(options.currentProjectName)
  const to = yield* normalizeProjectIdentityEffect(options.projectName)
  const trackedFiles = yield* readTrackedTextFilesEffect(options.repoRoot, from)
  const plan = createProjectRenamePlan({ files: trackedFiles.files, from, to })
  const skipped = [...trackedFiles.skipped, ...plan.skipped].sort(comparePaths)
  const unresolved = [...plan.unresolved, ...validateCoreIdentityTargets(plan.files, to)].sort(
    comparePaths
  )
  const changed = plan.files
    .filter((file) => file.contents !== file.nextContents)
    .map((file) => ({ path: file.path, replacements: file.replacements }))

  if (options.mode === "write" && unresolved.length === 0) {
    yield* writePlannedFilesEffect(options.repoRoot, plan.files)
  }

  const result: ProjectRenameResult = {
    changed,
    from,
    ignored: ignoredRuntimePaths,
    mode: options.mode,
    ok: unresolved.length === 0 && (options.mode !== "check" || changed.length === 0),
    schemaVersion: 1,
    skipped,
    to,
    unresolved,
  }

  return result
})

export function normalizeProjectIdentityEffect(
  input: string
): Effect.Effect<ProjectIdentity, ProjectRenameValidationError> {
  const slug = slugify(input)

  if (!/[a-z0-9]/i.test(input) || slug.length > 48) {
    return Effect.fail(
      new ProjectRenameValidationError({
        input,
        message:
          "Project name must contain letters or numbers and normalize to at most 48 lowercase slug characters.",
      })
    )
  }

  return Effect.succeed(identityFromSlug(slug))
}

export function createProjectRenamePlan(options: {
  readonly files: readonly TrackedTextFile[]
  readonly from: ProjectIdentity
  readonly to: ProjectIdentity
}): {
  readonly files: readonly PlannedTextFile[]
  readonly skipped: readonly ProjectRenameSkippedPath[]
  readonly unresolved: readonly ProjectRenameUnresolvedPath[]
} {
  const protectedRepositoryReference = `conacts/${options.from.slug}`
  const protectedPlaceholder = "conacts/__HARNESS_REPOSITORY_IDENTITY__"
  const skipped: ProjectRenameSkippedPath[] = []
  const unresolved: ProjectRenameUnresolvedPath[] = []
  const replacements = identityReplacements(options.from, options.to)
  const files = options.files.map((file): PlannedTextFile => {
    const hasProtectedReference = file.contents.includes(protectedRepositoryReference)
    const replacement = replaceIdentityTokens(
      file.contents.replaceAll(protectedRepositoryReference, protectedPlaceholder),
      replacements
    )

    if (hasProtectedReference) {
      skipped.push({ path: file.path, reason: "repository-reference-preserved" })
    }

    for (const [fromToken] of replacements) {
      const count = countUnresolvedOccurrences(
        replacement.contents,
        fromToken,
        replacement.intentionalRanges
      )

      if (count > 0) {
        unresolved.push({ count, path: file.path, token: fromToken })
      }
    }

    const nextContents = replacement.contents.replaceAll(
      protectedPlaceholder,
      protectedRepositoryReference
    )

    return {
      ...file,
      nextContents,
      replacements: replacement.count,
    }
  })

  return {
    files,
    skipped: skipped.sort(comparePaths),
    unresolved: unresolved.sort(comparePaths),
  }
}

function identityFromSlug(slug: string): ProjectIdentity {
  return {
    displayName: slug
      .split("-")
      .filter(Boolean)
      .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
      .join(" "),
    slug,
    snakeName: slug.replaceAll("-", "_"),
  }
}

function identityReplacements(
  from: ProjectIdentity,
  to: ProjectIdentity
): readonly (readonly [string, string])[] {
  if (from.slug === to.slug) {
    return []
  }

  return [
    [from.displayName, to.displayName],
    [from.snakeName, to.snakeName],
    [from.slug, to.slug],
  ]
}

function replaceIdentityTokens(
  contents: string,
  replacements: readonly (readonly [string, string])[]
): {
  readonly contents: string
  readonly count: number
  readonly intentionalRanges: readonly TextRange[]
} {
  let count = 0
  let segments: readonly ReplacementSegment[] = [{ contents, intentional: false }]

  for (const [fromToken, toToken] of replacements) {
    const replacement = replaceIdentityTokenInSegments(segments, fromToken, toToken)

    count += replacement.count
    segments = replacement.segments
  }

  const intentionalRanges: TextRange[] = []
  let offset = 0

  for (const segment of segments) {
    const start = offset
    offset += segment.contents.length

    if (!segment.intentional || start === offset) {
      continue
    }

    intentionalRanges.push({ start, end: offset })
  }

  return {
    contents: segments.map((segment) => segment.contents).join(""),
    count,
    intentionalRanges,
  }
}

function replaceIdentityTokenInSegments(
  segments: readonly ReplacementSegment[],
  fromToken: string,
  toToken: string
): {
  readonly count: number
  readonly segments: readonly ReplacementSegment[]
} {
  let count = 0
  const replacedSegments = segments.flatMap((segment): readonly ReplacementSegment[] => {
    if (segment.intentional || !segment.contents.includes(fromToken)) {
      return [segment]
    }

    const targetProtectedSegments = shouldProtectExistingTarget(fromToken, toToken)
      ? splitProtectedTargetSegments(segment.contents, toToken)
      : [segment]

    return targetProtectedSegments.flatMap((targetSegment): readonly ReplacementSegment[] => {
      if (targetSegment.intentional || !targetSegment.contents.includes(fromToken)) {
        return [targetSegment]
      }

      const parts = targetSegment.contents.split(fromToken)
      count += parts.length - 1

      return parts.flatMap((part, index): readonly ReplacementSegment[] => {
        const unchanged = { contents: part, intentional: false }

        if (index === parts.length - 1) {
          return [unchanged]
        }

        return [unchanged, { contents: toToken, intentional: true }]
      })
    })
  })

  return {
    count,
    segments: replacedSegments,
  }
}

function shouldProtectExistingTarget(fromToken: string, toToken: string): boolean {
  let previousEnd = 0
  let offset = 0
  let found = false

  while (offset < toToken.length) {
    const start = toToken.indexOf(fromToken, offset)

    if (start === -1) {
      break
    }

    if (found && start < previousEnd) {
      // Overlapping matches are indistinguishable from genuine source overlap,
      // so keep those on the conservative unresolved path.
      return false
    }

    found = true
    previousEnd = start + fromToken.length
    offset = start + 1
  }

  return found
}

function splitProtectedTargetSegments(
  contents: string,
  targetToken: string
): readonly ReplacementSegment[] {
  const parts = contents.split(targetToken)

  return parts.flatMap((part, index): readonly ReplacementSegment[] => {
    const unchanged = { contents: part, intentional: false }

    if (index === parts.length - 1) {
      return [unchanged]
    }

    return [unchanged, { contents: targetToken, intentional: true }]
  })
}

function countUnresolvedOccurrences(
  contents: string,
  token: string,
  intentionalRanges: readonly TextRange[]
): number {
  let count = 0
  let offset = 0

  while (offset < contents.length) {
    const start = contents.indexOf(token, offset)

    if (start === -1) {
      break
    }

    const end = start + token.length
    const intentionallyPresent = intentionalRanges.some(
      (range) => range.start <= start && end <= range.end
    )

    if (!intentionallyPresent) {
      count += 1
    }

    offset = start + 1
  }

  return count
}

const readTrackedTextFilesEffect = Effect.fn("harness.project.rename.readTracked")(function* (
  repoRoot: string,
  identity: ProjectIdentity
) {
  return yield* tryRenameOperation("Reading tracked project files", () => {
    const output = execFileSync("git", ["ls-files", "-z"], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
    const files: TrackedTextFile[] = []
    const skipped: ProjectRenameSkippedPath[] = []
    const tokens = [identity.displayName, identity.slug, identity.snakeName]

    for (const relativePath of output.split("\0").filter(Boolean).sort()) {
      if (!isTextPath(relativePath)) {
        continue
      }

      const absolutePath = path.join(repoRoot, relativePath)
      const stat = fs.lstatSync(absolutePath)

      if (stat.isSymbolicLink()) {
        skipped.push({ path: relativePath, reason: "symbolic-link" })
        continue
      }

      if (!stat.isFile()) {
        continue
      }

      const contents = fs.readFileSync(absolutePath)

      if (contents.includes(0)) {
        if (tokens.some((token) => contents.includes(Buffer.from(token)))) {
          skipped.push({ path: relativePath, reason: "non-text-tracked-file" })
        }
        continue
      }

      if (!isUtf8(contents)) {
        skipped.push({ path: relativePath, reason: "invalid-utf8-tracked-file" })
        continue
      }

      const text = contents.toString("utf8")

      if (tokens.some((token) => text.includes(token))) {
        files.push({ contents: text, path: relativePath })
      }
    }

    return { files, skipped }
  })
})

const writePlannedFilesEffect = Effect.fn("harness.project.rename.write")(function* (
  repoRoot: string,
  files: readonly PlannedTextFile[]
) {
  yield* tryRenameOperation("Writing renamed project files", () => {
    for (const file of files) {
      if (file.contents !== file.nextContents) {
        const filePath = path.join(repoRoot, file.path)

        if (fs.lstatSync(filePath).isSymbolicLink()) {
          throw new Error(`Refusing to write through tracked symbolic link: ${file.path}`)
        }

        fs.writeFileSync(filePath, file.nextContents)
      }
    }
  })
})

function validateCoreIdentityTargets(
  files: readonly PlannedTextFile[],
  identity: ProjectIdentity
): ProjectRenameUnresolvedPath[] {
  const expectations = [
    { path: "package.json", token: `"name": "${identity.slug}"` },
    { path: "harness.config.ts", token: `projectName: "${identity.slug}"` },
    {
      path: ".codex/environments/environment.toml",
      token: `name = "${identity.slug}"`,
    },
    {
      path: "packages/logger/src/env.ts",
      token: `.default("${identity.slug}")`,
    },
  ]
  const filesByPath = new Map(files.map((file) => [file.path, file.nextContents]))

  return expectations.flatMap((expectation) => {
    const contents = filesByPath.get(expectation.path)

    if (contents?.includes(expectation.token) === true) {
      return []
    }

    return [{ count: 1, path: expectation.path, token: expectation.token }]
  })
}

function isTextPath(filePath: string): boolean {
  return textExtensions.has(path.extname(filePath)) || textFilenames.has(path.basename(filePath))
}

function comparePaths(left: { readonly path: string }, right: { readonly path: string }): number {
  return left.path.localeCompare(right.path)
}

function tryRenameOperation<A>(
  operation: string,
  run: () => A
): Effect.Effect<A, ProjectRenameError> {
  return Effect.try({
    try: run,
    catch: (cause) =>
      new ProjectRenameError({
        cause,
        message: `${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
        operation,
      }),
  })
}
