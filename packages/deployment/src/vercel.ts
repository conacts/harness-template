import { relatedProjects, type VercelRelatedProject } from "@vercel/related-projects"

type DeploymentEnv = Record<string, string | undefined>

export type DeploymentRuntime = {
  kind: "local" | "vercel"
}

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

export function isVercelRuntime(env: DeploymentEnv = process.env) {
  return Boolean(env.VERCEL || env.VERCEL_ENV || env.VERCEL_RELATED_PROJECTS || env.VERCEL_URL)
}

export function getDeploymentRuntime(env: DeploymentEnv = process.env): DeploymentRuntime {
  return {
    kind: isVercelRuntime(env) ? "vercel" : "local",
  }
}

export function resolveRelatedProjectUrl(options: ResolveRelatedProjectUrlOptions) {
  return resolveRelatedProjectUrls(options)[0]
}

export function resolveRelatedProjectUrls(options: ResolveRelatedProjectUrlOptions) {
  const fallbackUrls = options.fallbackUrl ? [options.fallbackUrl] : []
  const project = (options.projects ?? readRelatedProjects()).find(
    (candidate) => candidate.project.name === options.projectName
  )

  if (!project) {
    return fallbackUrls
  }

  const vercelEnv = options.vercelEnv ?? process.env.VERCEL_ENV

  if (vercelEnv === "preview") {
    return uniqueUrls([
      toVercelHttpsUrl(project.preview.customEnvironment),
      toVercelHttpsUrl(project.preview.branch),
      ...fallbackUrls,
    ])
  }

  if (vercelEnv === "production") {
    return uniqueUrls([
      toVercelHttpsUrl(project.production.alias),
      toVercelHttpsUrl(project.production.url),
      ...fallbackUrls,
    ])
  }

  return fallbackUrls
}

export function resolveVercelSelfUrl(options: ResolveVercelSelfUrlOptions = {}) {
  const env = options.env ?? process.env

  return options.fallbackUrl ?? toVercelHttpsUrl(env.VERCEL_URL)
}

export function toVercelHttpsUrl(value: string | undefined) {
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

function readRelatedProjects() {
  return relatedProjects({ noThrow: true })
}

function uniqueUrls(values: (string | undefined)[]) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))]
}
