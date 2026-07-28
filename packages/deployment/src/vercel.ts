import process from "node:process"

import { relatedProjects, type VercelRelatedProject } from "@vercel/related-projects"

import type { DeploymentEnv, DeploymentRuntime } from "./runtime.js"

export type ResolveRelatedProjectUrlOptions = {
  fallbackUrl?: string
  projectName: string
  projects?: VercelRelatedProject[]
  runtime: DeploymentRuntime
  vercelEnv?: string
}

export type ResolveVercelSelfUrlOptions = {
  env?: DeploymentEnv
  fallbackUrl?: string
  runtime: DeploymentRuntime
}

export function resolveRelatedProjectUrl(options: ResolveRelatedProjectUrlOptions) {
  return resolveRelatedProjectUrls(options)[0]
}

export function resolveRelatedProjectUrls(options: ResolveRelatedProjectUrlOptions) {
  const fallbackUrls =
    options.fallbackUrl !== undefined && options.fallbackUrl.length > 0 ? [options.fallbackUrl] : []

  if (options.runtime.kind !== "vercel") {
    return fallbackUrls
  }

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

export function resolveVercelSelfUrl(options: ResolveVercelSelfUrlOptions) {
  if (options.runtime.kind !== "vercel") {
    return options.fallbackUrl
  }

  const env = options.env ?? process.env

  return options.fallbackUrl ?? toVercelHttpsUrl(env.VERCEL_URL)
}

export function toVercelHttpsUrl(value: string | undefined) {
  if (value === undefined || value.length === 0) {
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
