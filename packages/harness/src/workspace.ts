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

export function resolveWorkspaceSlug(options: {
  cwdBasename: string
  cwdParentBasename: string
  override?: string
  projectName?: string
}): string {
  if (options.override) {
    return slugify(options.override)
  }

  const basenameSlug = slugify(options.cwdBasename)
  const parentSlug = slugify(options.cwdParentBasename)
  const projectSlug = options.projectName
    ? slugify(options.projectName)
    : undefined

  if (!projectSlug || basenameSlug !== projectSlug) {
    return basenameSlug
  }

  return slugify(`${parentSlug}-${basenameSlug}`)
}
