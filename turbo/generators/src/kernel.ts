import { existsSync, readFileSync, writeFileSync } from "node:fs"

import { splitNamedArgumentList } from "./arguments.js"
import { readGeneratorNamedArguments, readGeneratorStatusFile } from "./env.js"

export function toPascalCase(value: string): string {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("")
}

export function toCamelCase(value: string): string {
  const pascalName = toPascalCase(value)

  return `${pascalName.charAt(0).toLowerCase()}${pascalName.slice(1)}`
}

export function toConstantCase(value: string): string {
  return value.replaceAll("-", "_").toUpperCase()
}

export function toTitleCase(value: string): string {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ")
}

export function stripArgPrefix(value: string): string {
  return value.trim().replace(/^[A-Za-z][A-Za-z0-9_-]*=/, "")
}

export function toSentenceCase(value: string): string {
  const titleName = toTitleCase(value)

  return `${titleName.charAt(0).toUpperCase()}${titleName.slice(1)}`
}

export function normalizeDashedName(rawName: string, prefixes: Array<string>): string {
  let name = stripArgPrefix(rawName)

  for (const prefix of prefixes) {
    if (name.startsWith(prefix)) {
      name = name.slice(prefix.length)
    }
  }

  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) {
    throw new Error(
      "Name must start with a lowercase letter and use lowercase letters, numbers, and single dashes."
    )
  }

  return name
}

export function singularizeDashedName(value: string): string {
  if (value.endsWith("ies")) {
    return `${value.slice(0, -3)}y`
  }

  if (value.endsWith("s") && value.length > 1) {
    return value.slice(0, -1)
  }

  return value
}

export function normalizeToolId(rawToolId: string): string {
  const toolId = stripArgPrefix(rawToolId)

  if (!/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*)+$/.test(toolId)) {
    throw new Error(
      "Tool id must use lowercase dot-separated segments, for example documents.parse."
    )
  }

  return toolId
}

export function normalizeOptionalDashedName(rawName: string, fallback: string): string {
  const normalized = stripArgPrefix(rawName)

  if (!normalized) {
    return fallback
  }

  return normalizeDashedName(normalized, [])
}

export function deriveToolFileName(toolId: string): string {
  const segments = toolId.split(".")
  const finalSegment = segments[segments.length - 1] ?? toolId

  return finalSegment.replaceAll("_", "-")
}

export function deriveToolName(toolId: string): string {
  return toolId.replaceAll(".", "_").replaceAll("-", "_")
}

export function parseBooleanAnswer(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value
  }

  if (typeof value === "string") {
    const normalized = stripArgPrefix(value).trim().toLowerCase()

    if (normalized === "" || normalized === "false") {
      return false
    }

    if (normalized === "true") {
      return true
    }

    throw new Error('Boolean answers must be "true" or "false".')
  }

  if (value === undefined) {
    return false
  }

  throw new Error('Boolean answers must be "true" or "false".')
}

export function toTypeScriptStringLiteral(value: string): string {
  return JSON.stringify(value)
}

export const packageKinds = ["incubator", "provider-shell", "durable-primitive"] as const

export type PackageKind = (typeof packageKinds)[number]

export const packageKindLabels = {
  "durable-primitive": "Durable Primitive",
  incubator: "Incubating",
  "provider-shell": "Provider Shell",
} satisfies Record<PackageKind, string>

export const packageKindDescriptions = {
  "durable-primitive":
    "Owns reusable typed behavior, service/repository seams, tests, and durable-state rails.",
  incubator:
    "Reserves a package boundary while the first real lifecycle and ownership model are still being designed.",
  "provider-shell":
    "Owns provider constants, env contracts, SDK client factories, or templates before real provider operations exist.",
} satisfies Record<PackageKind, string>

function readGeneratorArgSegments(): string[] {
  const segments: string[] = [...readGeneratorNamedArguments()]

  for (let index = 0; index < process.argv.length; index += 1) {
    const arg = process.argv[index]

    if (arg === undefined) {
      continue
    }

    if (arg === "--args") {
      const value = process.argv[index + 1]

      if (value !== undefined && value.length > 0) {
        segments.push(...splitNamedArgumentList(value))
      }

      index += 1
      continue
    }

    if (arg.startsWith("--args=")) {
      segments.push(...splitNamedArgumentList(arg.slice("--args=".length)))
      continue
    }

    segments.push(arg)
  }

  return segments
}

function readGeneratorArg(name: string): string | undefined {
  const segments = readGeneratorArgSegments()

  for (const segment of segments) {
    const [key, ...rest] = segment.split("=")

    if (key === name && rest.length > 0) {
      return rest.join("=")
    }
  }
}

export function hasNamedGeneratorArguments(): boolean {
  return readGeneratorArgSegments().some((segment) => /^[A-Za-z][A-Za-z0-9_-]*=/.test(segment))
}

export function writeGeneratorSuccessStatus(generator: string): string {
  const statusFile = readGeneratorStatusFile()

  if (statusFile !== undefined && statusFile.length > 0) {
    writeFileSync(
      statusFile,
      `${JSON.stringify({
        generator,
        ok: true,
      })}\n`,
      {
        flag: "wx",
      }
    )
  }

  return `Completed ${generator} generator`
}

function readNamedArgSegment(value: string, name: string): string | undefined {
  for (const segment of value.split(",")) {
    const [key, ...rest] = segment.split("=")

    if (key === name && rest.length > 0) {
      return rest.join("=")
    }
  }
}

export function readStringAnswer(
  answers: Record<string, unknown>,
  name: string,
  fallback?: string
): string | undefined {
  const cliValue = readGeneratorArg(name)

  if (cliValue !== undefined && cliValue.length > 0) {
    return cliValue
  }

  const directAnswer = answers[name]

  if (typeof directAnswer === "string") {
    return readNamedArgSegment(directAnswer, name) ?? directAnswer
  }

  for (const value of Object.values(answers)) {
    if (typeof value !== "string") {
      continue
    }

    const namedValue = readNamedArgSegment(value, name)

    if (namedValue !== undefined && namedValue.length > 0) {
      return namedValue
    }
  }

  return fallback
}

export function normalizePackageKind(rawKind: unknown): PackageKind {
  const kind =
    typeof rawKind === "string"
      ? stripArgPrefix(rawKind).trim()
      : (readGeneratorArg("kind") ?? "durable-primitive")

  if (isPackageKind(kind)) {
    return kind
  }

  throw new Error(
    `Package kind must be one of: ${packageKinds.map((value) => `"${value}"`).join(", ")}.`
  )
}

function isPackageKind(value: string): value is PackageKind {
  return packageKinds.some((kind) => kind === value)
}

export function skipUnlessPackageKind(kind: PackageKind) {
  return (answers: Record<string, unknown>) =>
    answers.kind === kind ? false : `Skipped ${kind} package files.`
}

export function skipWhenPackageKind(kind: PackageKind) {
  return (answers: Record<string, unknown>) =>
    answers.kind === kind ? `Skipped for ${kind} packages.` : false
}

export type WorkspacePackageJson = {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  [key: string]: unknown
}

type JsonObject = Record<string, unknown>

function isWorkspacePackageJson(value: unknown): value is WorkspacePackageJson {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}

export function readWorkspacePackageJson(path: string): WorkspacePackageJson {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))

  if (!isWorkspacePackageJson(parsed)) {
    throw new Error(`${path} must contain a JSON object.`)
  }

  return parsed
}

function readJsonObject(path: string, label: string): JsonObject {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"))

  if (!isJsonObject(parsed)) {
    throw new Error(`${label} at ${path} must contain a JSON object.`)
  }

  return parsed
}

function sortRecord(record: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).sort(([left], [right]) => left.localeCompare(right))
  )
}

export function addDependency(
  packageJson: WorkspacePackageJson,
  field: "dependencies" | "devDependencies",
  name: string,
  version: string
): void {
  const dependencies = packageJson[field] ?? {}

  dependencies[name] = version
  packageJson[field] = sortRecord(dependencies)
}

function mergeStringArray(value: unknown, additions: readonly string[]): string[] {
  const current = isStringArray(value) ? value : []

  return [...new Set([...current, ...additions])]
}

export function upsertKnipPackageWorkspace(packageName: string): void {
  const path = "knip.json"
  const config = readJsonObject(path, "Knip config")
  const workspaces = config.workspaces

  if (!isJsonObject(workspaces)) {
    throw new Error(`${path} must define a workspaces object.`)
  }

  const workspaceKey = `packages/${packageName}`
  const workspaceValue = workspaces[workspaceKey]
  const workspace = isJsonObject(workspaceValue) ? { ...workspaceValue } : {}

  workspace.entry = mergeStringArray(workspace.entry, [
    "src/**/index.ts",
    "src/**/*.unit.test.ts",
    "src/**/*.int.test.ts",
  ])
  if (!isStringArray(workspace.project) || workspace.project.length === 0) {
    workspace.project = ["src/**/*.ts"]
  }
  workspaces[workspaceKey] = workspace

  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`)
}

export function appendExport(path: string, exportLine: string): void {
  const current = existsSync(path) ? readFileSync(path, "utf8") : ""

  if (current.includes(exportLine)) {
    return
  }

  const prefix = current.length === 0 || current.endsWith("\n") ? current : `${current}\n`

  writeFileSync(path, `${prefix}${exportLine}\n`)
}

export function assertPathDoesNotExist(path: string, label: string): void {
  if (existsSync(path)) {
    throw new Error(`${label} already exists at ${path}.`)
  }
}
