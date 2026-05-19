import { relatedProjects, type VercelRelatedProject } from "@vercel/related-projects"

type DeploymentEnv = Record<string, string | undefined>

export type ResolveRelatedProjectUrlOptions = {
  fallbackUrl?: string
  projectName: string
  projects?: VercelRelatedProject[]
  vercelEnv?: string
}

export type ResolveVercelSelfUrlOptions = {
  env?: DeploymentEnv
  fallbackUrl?: string
}

export function resolveRelatedProjectUrl(options: ResolveRelatedProjectUrlOptions) {
  const fallbackUrl = normalizeOptionalUrl(options.fallbackUrl)
  const project = (options.projects ?? readRelatedProjects()).find(
    (candidate) => candidate.project.name === options.projectName
  )

  if (!project) {
    return fallbackUrl
  }

  const vercelEnv = options.vercelEnv ?? process.env.VERCEL_ENV

  if (vercelEnv === "preview") {
    return toHttpsUrl(project.preview.customEnvironment ?? project.preview.branch) ?? fallbackUrl
  }

  if (vercelEnv === "production") {
    return toHttpsUrl(project.production.alias ?? project.production.url) ?? fallbackUrl
  }

  return fallbackUrl
}

export function resolveVercelSelfUrl(options: ResolveVercelSelfUrlOptions = {}) {
  return normalizeOptionalUrl(options.fallbackUrl) ?? toHttpsUrl(options.env?.VERCEL_URL)
}

export function toHttpsUrl(value: string | undefined) {
  if (!value) {
    return undefined
  }

  const trimmed = value.trim().replace(/\/+$/g, "")

  if (!trimmed) {
    return undefined
  }

  if (/^https?:\/\//.test(trimmed)) {
    return trimmed
  }

  return `https://${trimmed}`
}

function normalizeOptionalUrl(value: string | undefined) {
  return value ? toHttpsUrl(value) : undefined
}

function readRelatedProjects() {
  return relatedProjects({ noThrow: true })
}
