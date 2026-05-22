import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { registerGenerators } from "./src/register.js"
import type { GeneratorRegistry } from "./src/registry.js"

type Snapshot = {
  readonly generators: readonly GeneratorSnapshot[]
}

type GeneratorSnapshot = {
  readonly name: string
  readonly description: string
  readonly prompts: readonly PromptSnapshot[]
  readonly actions: readonly ActionSnapshot[]
}

type PromptSnapshot = {
  readonly name: string
  readonly type: string
}

type ActionSnapshot =
  | {
      readonly kind: "function"
    }
  | {
      readonly kind: "object"
      readonly type: string
      readonly path?: string
      readonly templateFile?: string
      readonly template?: string
      readonly pattern?: string
      readonly hasSkip?: boolean
    }

const generatorDirectory = path.dirname(fileURLToPath(import.meta.url))
const snapshotPath = path.join(generatorDirectory, "snapshots", "generator-actions.json")
const updateSnapshots = process.argv.includes("--update")

const snapshot = createGeneratorSnapshot()
const serializedSnapshot = `${JSON.stringify(snapshot, null, 2)}\n`

if (updateSnapshots) {
  mkdirSync(path.dirname(snapshotPath), { recursive: true })
  writeFileSync(snapshotPath, serializedSnapshot)
  console.log(`Updated generator snapshot at ${path.relative(process.cwd(), snapshotPath)}.`)
  process.exit(0)
}

if (!existsSync(snapshotPath)) {
  console.error(
    `Generator snapshot is missing at ${path.relative(process.cwd(), snapshotPath)}. Run pnpm generators:check:update.`
  )
  process.exit(1)
}

const expectedSnapshot = readFileSync(snapshotPath, "utf8")

if (expectedSnapshot !== serializedSnapshot) {
  console.error("Generator dry-run snapshot is stale. Run pnpm generators:check:update.")
  process.exit(1)
}

console.log(`Generator dry-run snapshot check passed for ${snapshot.generators.length} generators.`)

function createGeneratorSnapshot(): Snapshot {
  const generators: GeneratorSnapshot[] = []
  const registry: GeneratorRegistry = {
    setGenerator(name, config) {
      generators.push({
        name,
        description: readStringProperty(config, "description") ?? "",
        prompts: normalizePrompts(readProperty(config, "prompts")),
        actions: normalizeActions(readProperty(config, "actions")),
      })
    },
  }

  registerGenerators(registry)

  return {
    generators,
  }
}

function normalizePrompts(value: unknown): PromptSnapshot[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.map((prompt) => ({
    name: readStringProperty(prompt, "name") ?? "<unnamed>",
    type: readStringProperty(prompt, "type") ?? "<unknown>",
  }))
}

function normalizeActions(value: unknown): ActionSnapshot[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.map(normalizeAction)
}

function normalizeAction(action: unknown): ActionSnapshot {
  if (typeof action === "function") {
    return {
      kind: "function",
    }
  }

  return {
    kind: "object",
    type: readStringProperty(action, "type") ?? "<unknown>",
    path: readStringProperty(action, "path"),
    templateFile: readStringProperty(action, "templateFile"),
    template: readStringProperty(action, "template"),
    pattern: normalizePattern(readProperty(action, "pattern")),
    hasSkip: typeof readProperty(action, "skip") === "function" ? true : undefined,
  }
}

function normalizePattern(value: unknown): string | undefined {
  if (value instanceof RegExp) {
    return `/${value.source}/${value.flags}`
  }

  if (typeof value === "string") {
    return value
  }
}

function readStringProperty(value: unknown, key: string): string | undefined {
  const property = readProperty(value, key)

  return typeof property === "string" ? property : undefined
}

function readProperty(value: unknown, key: string): unknown {
  if (!isRecord(value)) {
    return undefined
  }

  return value[key]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
