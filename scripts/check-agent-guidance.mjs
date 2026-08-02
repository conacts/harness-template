import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

export const requiredRootAgentRoutes = [
  "README.md",
  "docs/harness/fresh-developer-setup.md",
  "docs/harness/vision.md",
  "docs/harness/harness-quality.md",
  "docs/harness/architecture.md",
  "docs/harness/testing.md",
  "docs/harness/threat-model.md",
  "docs/harness/deployment-support-policy.md",
  "docs/harness/linear.md",
  "docs/automation/durable-handoffs.md",
  "docs/harness/agent-guidance.md",
]

const rootAgentMapPath = "AGENTS.md"
const detailedGuidancePath = "docs/harness/agent-guidance.md"
const requiredDetailedSections = [
  "## Change Routing",
  "## Operating Rules",
  "## When Adding Harness Behavior",
]

/** @param {string} destination */
function normalizeMarkdownDestination(destination) {
  const withoutTitle = destination.trim().replace(/^<(?<target>[^>]+)>$/, "$<target>")
  const target = withoutTitle.split(/\s+/u, 1)[0] ?? ""
  return target.split(/[?#]/u, 1)[0] ?? ""
}

/** @param {string} content */
function collectMarkdownDestinations(content) {
  /** @type {string[]} */
  const destinations = []

  for (const match of content.matchAll(/\[[^\]]*\]\((?<destination>[^)]+)\)/gu)) {
    const destination = match.groups?.destination
    if (destination !== undefined) {
      destinations.push(destination)
    }
  }

  return destinations
}

/** @param {string} destination */
function isLocalDestination(destination) {
  return (
    destination.length > 0 &&
    !destination.startsWith("#") &&
    !destination.startsWith("/") &&
    !/^[a-z][a-z0-9+.-]*:/iu.test(destination)
  )
}

/**
 * @param {string} root
 * @param {string} sourcePath
 * @param {string} destination
 */
function resolveLocalDestination(root, sourcePath, destination) {
  const normalized = normalizeMarkdownDestination(destination)
  if (!isLocalDestination(normalized)) {
    return undefined
  }

  return path.resolve(root, path.dirname(sourcePath), normalized)
}

/**
 * @param {string} root
 * @param {string} sourcePath
 * @param {string} content
 */
function collectBrokenLocalLinks(root, sourcePath, content) {
  /** @type {string[]} */
  const failures = []

  for (const destination of collectMarkdownDestinations(content)) {
    const resolved = resolveLocalDestination(root, sourcePath, destination)
    if (resolved !== undefined && !existsSync(resolved)) {
      failures.push(`${sourcePath} links to missing local target ${destination}.`)
    }
  }

  return failures
}

/** @param {string} root */
export function collectAgentGuidanceFailures(root) {
  const rootAgentMap = readFileSync(path.join(root, rootAgentMapPath), "utf8")
  const detailedGuidance = readFileSync(path.join(root, detailedGuidancePath), "utf8")
  const rootDestinations = collectMarkdownDestinations(rootAgentMap)
  const resolvedRootDestinations = rootDestinations
    .map((destination) => resolveLocalDestination(root, rootAgentMapPath, destination))
    .filter((destination) => destination !== undefined)
  /** @type {string[]} */
  const failures = []

  for (const requiredRoute of requiredRootAgentRoutes) {
    const expected = path.resolve(root, requiredRoute)
    if (!resolvedRootDestinations.includes(expected)) {
      failures.push(`AGENTS.md is missing required route ${requiredRoute}.`)
    }
  }

  const detailedRoute = path.resolve(root, detailedGuidancePath)
  const detailedRouteCount = resolvedRootDestinations.filter(
    (destination) => destination === detailedRoute
  ).length
  if (detailedRouteCount !== 1) {
    failures.push(
      `AGENTS.md must contain exactly one change-routing link to ${detailedGuidancePath}; found ${detailedRouteCount}.`
    )
  }

  for (const section of requiredDetailedSections) {
    if (!detailedGuidance.includes(section)) {
      failures.push(`${detailedGuidancePath} is missing required section ${section}.`)
    }
  }

  failures.push(...collectBrokenLocalLinks(root, rootAgentMapPath, rootAgentMap))
  failures.push(...collectBrokenLocalLinks(root, detailedGuidancePath, detailedGuidance))

  return failures
}
