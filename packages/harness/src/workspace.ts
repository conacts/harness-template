import os from "node:os"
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

/**
 * Derives the machine-user portion of a resource identity without exposing the
 * local account name in service hosts, database names, or lease records.
 *
 * `HARNESS_WORKSPACE` remains the operator-facing workspace identity. This
 * namespace is only for resources shared by all users of a development host.
 */
export function resolveResourceWorkspaceSlug(options: {
  readonly userName?: string
  readonly workspaceSlug: string
}): string {
  const userName = options.userName ?? os.userInfo().username
  const userHash = stableHash(`machine-user:${userName}`, 8)
  const workspaceSlug = slugify(options.workspaceSlug)
  const userSuffixLength = userHash.length + 1
  const maxWorkspaceLength = 63 - userSuffixLength
  const workspaceHash =
    workspaceSlug.length > maxWorkspaceLength
      ? stableHash(`resource-workspace:${workspaceSlug}`, 8)
      : null
  const workspaceSuffixLength = workspaceHash === null ? 0 : workspaceHash.length + 1
  const maxWorkspacePrefixLength = maxWorkspaceLength - workspaceSuffixLength
  const workspacePrefix = workspaceSlug.slice(0, maxWorkspacePrefixLength).replace(/-+$/g, "")
  const readablePrefix = workspacePrefix || "workspace"

  return workspaceHash === null
    ? `${readablePrefix}-${userHash}`
    : `${readablePrefix}-${workspaceHash}-${userHash}`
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
