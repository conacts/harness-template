import crypto from "node:crypto"

export function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return slug || "workspace"
}

export function stableHash(value: string, length = 8): string {
  return crypto.createHash("sha1").update(value).digest("hex").slice(0, length)
}

export function stableHashNumber(value: string): number {
  return Number.parseInt(stableHash(value, 8), 16)
}

export type HarnessWorkspaceIdentity = {
  readonly slug: string
  readonly source: "explicit" | "implicit"
}

export function resolveWorkspaceIdentity(options: {
  canonicalRepoRoot: string
  cwdBasename: string
  cwdParentBasename: string
  override?: string
  projectName?: string
}): HarnessWorkspaceIdentity {
  if (options.override !== undefined && options.override.length > 0) {
    return {
      slug: slugify(options.override),
      source: "explicit",
    }
  }

  const readableSlug = slugify(options.cwdBasename)
  const identityHash = stableHash(`worktree:${options.canonicalRepoRoot}`, 8)
  const maxReadableLength = 63 - identityHash.length - 1
  const readablePrefix = readableSlug.slice(0, maxReadableLength).replace(/-+$/g, "") || "workspace"

  return {
    slug: `${readablePrefix}-${identityHash}`,
    source: "implicit",
  }
}

export function resolveWorkspaceSlug(options: {
  cwdBasename: string
  cwdParentBasename: string
  override?: string
  projectName?: string
}): string {
  if (options.override !== undefined && options.override.length > 0) {
    return slugify(options.override)
  }

  const basenameSlug = slugify(options.cwdBasename)
  const parentSlug = slugify(options.cwdParentBasename)
  const projectSlug =
    options.projectName !== undefined && options.projectName.length > 0
      ? slugify(options.projectName)
      : undefined

  if (projectSlug === undefined || projectSlug.length === 0 || basenameSlug !== projectSlug) {
    return basenameSlug
  }

  return slugify(`${parentSlug}-${basenameSlug}`)
}
