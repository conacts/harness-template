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

export function shouldUseHarnessRuntimeEnv(env: DeploymentEnv = process.env) {
  return getDeploymentRuntime(env).kind === "local"
}

export function resolveRelatedProjectUrl(options: ResolveRelatedProjectUrlOptions) {
  const fallbackUrl = options.fallbackUrl
  const project = (options.projects ?? readRelatedProjects()).find(
    (candidate) => candidate.project.name === options.projectName
  )

  if (!project) {
    return fallbackUrl
  }

  const vercelEnv = options.vercelEnv ?? process.env.VERCEL_ENV

  if (vercelEnv === "preview") {
    return (
      toVercelHttpsUrl(project.preview.customEnvironment ?? project.preview.branch) ?? fallbackUrl
    )
  }

  if (vercelEnv === "production") {
    return toVercelHttpsUrl(project.production.alias ?? project.production.url) ?? fallbackUrl
  }

  return fallbackUrl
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
