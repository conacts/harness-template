import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { checkRenderedDurableFirstUseRecipe } from "./src/checks/first-use.js"
import { registerGenerators } from "./src/register.js"
import type { GeneratorRegistry } from "./src/registry.js"
import {
  normalizeDashedName,
  packageKindDescriptions,
  packageKindLabels,
  type PackageKind,
  toCamelCase,
  toConstantCase,
  toPascalCase,
  toTitleCase,
} from "./src/kernel.js"
import { createToolTemplateAnswers } from "./src/generators/tool.js"
import { createWorkflowModuleTemplateAnswers } from "./src/generators/workflow-module.js"

type Snapshot = {
  readonly generators: readonly GeneratorSnapshot[]
}

type RegisteredGenerator = {
  readonly name: string
  readonly config: Parameters<GeneratorRegistry["setGenerator"]>[1]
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

type GeneratorContract = {
  readonly answers: Record<string, string>
  readonly forbiddenPaths: readonly string[]
  readonly generatorName: string
  readonly name: string
  readonly requiredContent?: readonly RequiredContent[]
  readonly requiredPaths: readonly string[]
}

type RequiredContent = {
  readonly forbiddenSnippets?: readonly string[]
  readonly path: string
  readonly snippets: readonly string[]
}

type RenderedOutput = {
  readonly files: ReadonlyMap<string, string>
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

const outputContractCount = checkGeneratorOutputContracts()
const durableFirstUseOutput = renderGeneratorOutput("package", {
  kind: "durable-primitive",
  name: "contract-durable",
})
checkRenderedDurableFirstUseRecipe({
  files: durableFirstUseOutput.files,
  generatorDirectory,
  packageName: "contract-durable",
})

console.log(`Generator dry-run snapshot check passed for ${snapshot.generators.length} generators.`)
console.log(`Generator output contract check passed for ${outputContractCount} scenarios.`)
console.log("Generated durable-package first-use recipe compiled and passed.")

function createGeneratorSnapshot(): Snapshot {
  return {
    generators: collectGenerators().map(({ name, config }) => ({
      name,
      description: readStringProperty(config, "description") ?? "",
      prompts: normalizePrompts(readProperty(config, "prompts")),
      actions: normalizeActions(readProperty(config, "actions")),
    })),
  }
}

function collectGenerators(): RegisteredGenerator[] {
  const generators: RegisteredGenerator[] = []
  const registry: GeneratorRegistry = {
    setActionType() {},
    setGenerator(name, config) {
      generators.push({
        name,
        config,
      })
    },
  }

  registerGenerators(registry)

  return generators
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

function checkGeneratorOutputContracts(): number {
  const contracts: readonly GeneratorContract[] = [
    {
      answers: { kind: "incubator", name: "contract-incubator" },
      forbiddenPaths: [
        "packages/contract-incubator/src/repository",
        "packages/contract-incubator/src/service",
        "packages/contract-incubator/src/testing",
      ],
      generatorName: "package",
      name: "package incubator stays small",
      requiredContent: [
        {
          forbiddenSnippets: [
            "package-specific typed errors;",
            "Effect-backed service behavior;",
            "repository interfaces and adapters;",
          ],
          path: "packages/contract-incubator/README.md",
          snippets: [
            "The incubator package shape is intentionally small",
            "The generated public exports start runtime-free: `.`",
            "package-specific constants, env contracts, templates, or documented public",
            "Scaling rule: keep the package this small",
          ],
        },
      ],
      requiredPaths: [
        "packages/contract-incubator/README.md",
        "packages/contract-incubator/AGENTS.md",
        "packages/contract-incubator/src/index.ts",
        "packages/contract-incubator/src/index.unit.test.ts",
      ],
    },
    {
      answers: { kind: "provider-shell", name: "contract-provider" },
      forbiddenPaths: [
        "packages/contract-provider/src/audit",
        "packages/contract-provider/src/queues",
        "packages/contract-provider/src/repository",
        "packages/contract-provider/src/service",
        "packages/contract-provider/src/testing",
        "packages/contract-provider/src/tools",
      ],
      generatorName: "package",
      name: "package provider shell stays plain",
      requiredContent: [
        {
          forbiddenSnippets: [
            "package-specific typed errors;",
            "Effect-backed service behavior;",
            "repository interfaces and adapters;",
          ],
          path: "packages/contract-provider/README.md",
          snippets: [
            "This package is a provider shell",
            "Move an export to `runtimeAdapters` in the same change",
            "package-specific constants, env contracts, templates, or documented public",
            "Scaling rule: add an Effect-backed provider service",
          ],
        },
      ],
      requiredPaths: [
        "packages/contract-provider/README.md",
        "packages/contract-provider/AGENTS.md",
        "packages/contract-provider/src/index.ts",
        "packages/contract-provider/src/index.unit.test.ts",
      ],
    },
    {
      answers: { kind: "durable-primitive", name: "contract-durable" },
      forbiddenPaths: [
        "packages/contract-durable/src/service/transactions",
        "packages/contract-durable/src/testing/scenarios",
        "packages/contract-durable/src/tools",
      ],
      generatorName: "package",
      name: "package durable primitive emits testing rails",
      requiredContent: [
        {
          forbiddenSnippets: [
            "package-specific constants, env contracts, templates, or documented public",
          ],
          path: "packages/contract-durable/README.md",
          snippets: [
            "## First useful operation",
            "and `./testing`",
            "builder -> factory -> scenario -> example -> future seed/materializer",
            "package-specific typed errors;",
            "Effect-backed service behavior;",
            "repository interfaces and adapters;",
            "`pnpm generators:check` requires this fence to match",
            "Scaling rule: add each absent folder only in the same change",
          ],
        },
        {
          path: "packages/contract-durable/src/first-use.unit.test.ts",
          snippets: [
            'from "@repo/contract-durable"',
            'from "@repo/contract-durable/testing"',
            "it.effect",
            "createMemoryContractDurableRepository",
            "listContractDurableRecordsEffect",
          ],
        },
      ],
      requiredPaths: [
        "packages/contract-durable/src/first-use.unit.test.ts",
        "packages/contract-durable/src/repository/index.ts",
        "packages/contract-durable/src/repository/memory.ts",
        "packages/contract-durable/src/service/factory.ts",
        "packages/contract-durable/src/testing/builders/contract-durable.ts",
        "packages/contract-durable/src/testing/factories/contract-durable.ts",
      ],
    },
    {
      answers: { name: "contract-product" },
      forbiddenPaths: [
        "packages/contract-product/src/service/transactions",
        "packages/contract-product/src/testing/scenarios",
        "packages/contract-product/src/tools",
        "packages/examples",
      ],
      generatorName: "product-domain",
      name: "product domain emits rails without deferred folders",
      requiredContent: [
        {
          path: "packages/contract-product/README.md",
          snippets: [
            "Package status: `app-owned domain`",
            "This creates product rails, not final durable implementation",
            "builder -> factory -> scenario -> example -> future seed/materializer",
            "Which stable action id, `contractProductActionIds.createRecord` or",
            "The next scaling",
            "move is to promote a real reusable lifecycle graph",
          ],
        },
        {
          path: "packages/contract-product/src/actions.ts",
          snippets: [
            "export const contractProductActionIds",
            'createRecord: "contract-product.record.create"',
            'listRecords: "contract-product.records.list"',
            'requiredPermissions: [{ permissions: ["create"], resource: "contract-product" }]',
            'requiredPermissions: [{ permissions: ["read"], resource: "contract-product" }]',
            'surfaces: [{ operationId: "createContractProductRecord", type: "api" }]',
            'surfaces: [{ operationId: "listContractProductRecords", type: "api" }]',
          ],
        },
        {
          forbiddenSnippets: ['from "@repo/audit/testing"'],
          path: "packages/contract-product/src/dependencies.ts",
          snippets: ["options.audit ?? createAuditService()"],
        },
        {
          path: "packages/contract-product/src/service.ts",
          snippets: [
            "contractProductActionIds.createRecord",
            "contractProductActionIds.listRecords",
            "replace or extend it with an @repo/access decision keyed to",
            "before repository, audit,",
            "audit remains durable and fail-loud",
            "tool, agent, workflow, CLI, SDK, or cron surfaces",
          ],
        },
        {
          path: "packages/contract-product/src/service.unit.test.ts",
          snippets: [
            "createAuditTestHarness",
            "assert.strictEqual(error.actionId, contractProductActionIds.createRecord)",
          ],
        },
        {
          path: "docs/products/contract-product/blueprint.md",
          snippets: [
            "This product domain starts as product rails, not final durable implementation",
            "DB schema and migrations",
            "seed/materializer behavior",
            "keyed to the stable action ids exported as `contractProductActionIds`",
          ],
        },
        {
          path: "docs/products/contract-product/database.md",
          snippets: [
            "What is the canonical aggregate root",
            "Which reads need first-class API visibility?",
          ],
        },
        {
          path: "docs/products/contract-product/durability.md",
          snippets: [
            "The generator does not create `packages/contract-product/src/testing/scenarios/`",
            "If the action manifest declares a tool surface",
          ],
        },
        {
          path: "docs/products/contract-product/scenarios.md",
          snippets: [
            "Future Deny-Path Journey",
            "Future Agent/Tool Journey",
            "Package-Local Scenario Helpers",
          ],
        },
        {
          path: "packages/journeys/src/steps/contract-product.ts",
          forbiddenSnippets: ["fetch(", "new URL(", "apiKeyHeaderName"],
          snippets: [
            "requestJourneyApiJson",
            'path: "/contract-product"',
            "type JourneyApiClientOptions",
          ],
        },
        {
          path: "packages/journeys/src/journeys/contract-product.e2e.test.ts",
          snippets: [
            'describe("contract-product API journey"',
            "createContractProductRecord",
            "listContractProductRecords",
          ],
        },
      ],
      requiredPaths: [
        "docs/products/contract-product/blueprint.md",
        "docs/products/contract-product/database.md",
        "docs/products/contract-product/durability.md",
        "docs/products/contract-product/flows.md",
        "docs/products/contract-product/scenarios.md",
        "packages/api/src/modules/contract-product/routes.ts",
        "packages/api/src/modules/contract-product/schemas.ts",
        "packages/contract-product/src/actions.ts",
        "packages/contract-product/src/testing/builders/contract-product.ts",
        "packages/contract-product/src/testing/factories/contract-product.ts",
        "packages/journeys/src/journeys/contract-product.e2e.test.ts",
        "packages/journeys/src/steps/contract-product.ts",
      ],
    },
    {
      answers: {
        description: "Parse a document through the owning package service.",
        fileName: "",
        needsApproval: "true",
        packageName: "documents",
        toolId: "documents.parse",
      },
      forbiddenPaths: [
        "packages/documents/src/actions.ts",
        "packages/journeys/src/journeys/documents-parse.e2e.test.ts",
      ],
      generatorName: "tool",
      name: "tool emits explicit manual closure rails",
      requiredContent: [
        {
          path: "packages/documents/src/tools/parse.ts",
          snippets: [
            "Tool closure checklist:",
            "Link this tool from the owning product action",
            "Replace requiredActionIds with the owning action ids",
            "Add coverage catalog metadata once the descriptor is stable.",
            "Add an agent/tool journey before exposing the tool broadly.",
            'id: "documents.parse"',
            'toolName: "documents_parse"',
            'resource: "documents"',
            "requiredActionIds: []",
            "needsApproval: true",
          ],
        },
        {
          path: "packages/documents/src/tools/parse.unit.test.ts",
          snippets: [
            "context: toolContext",
            "describeTool as describeToolDefinition",
            "exposes a stable tool descriptor",
            "validates input and output during direct Effect execution",
            "adapts to an executable AI SDK tool",
          ],
        },
      ],
      requiredPaths: [
        "packages/documents/src/tools/parse.ts",
        "packages/documents/src/tools/parse.unit.test.ts",
      ],
    },
    {
      answers: { name: "contract-operation-workflow" },
      forbiddenPaths: [
        "packages/workflows/src/modules/contract-operation-workflow/actions.ts",
        "packages/workflows/src/modules/contract-operation-workflow/audit",
        "packages/workflows/src/modules/contract-operation-workflow/dependencies.ts",
        "packages/journeys/src/journeys/contract-operation-workflow.e2e.test.ts",
      ],
      generatorName: "workflow-module",
      name: "workflow module declares starter closure status",
      requiredContent: [
        {
          path: "packages/workflows/src/modules/contract-operation-workflow/README.md",
          snippets: [
            "Module status: `workflow starter scaffolding`",
            "This module lives inside the already classified `@repo/workflows` workspace",
            "No product action, audit event, or journey is generated",
            "When the workflow starts or coordinates a named product capability",
          ],
        },
        {
          path: "packages/workflows/src/modules/contract-operation-workflow/service.ts",
          snippets: [
            "createContractOperationWorkflowStarter",
            "startContractOperationEffect",
            "WorkflowRuntime",
          ],
        },
        {
          path: "packages/workflows/src/modules/contract-operation-workflow/workflow.ts",
          snippets: [
            '"use workflow"',
            '"use step"',
            "collectContractOperationWorkflowContextEffect",
          ],
        },
      ],
      requiredPaths: [
        "packages/workflows/src/modules/contract-operation-workflow/README.md",
        "packages/workflows/src/modules/contract-operation-workflow/schemas.ts",
        "packages/workflows/src/modules/contract-operation-workflow/service.ts",
        "packages/workflows/src/modules/contract-operation-workflow/service.unit.test.ts",
        "packages/workflows/src/modules/contract-operation-workflow/workflow.ts",
        "packages/workflows/src/modules/contract-operation-workflow/workflow.unit.test.ts",
      ],
    },
  ]

  const failures: string[] = []

  for (const contract of contracts) {
    const output = renderGeneratorOutput(contract.generatorName, contract.answers)

    for (const requiredPath of contract.requiredPaths) {
      if (!outputHasPath(output, requiredPath)) {
        failures.push(`${contract.name}: expected ${requiredPath} to be generated.`)
      }
    }

    for (const forbiddenPath of contract.forbiddenPaths) {
      if (outputHasPath(output, forbiddenPath)) {
        failures.push(`${contract.name}: expected ${forbiddenPath} to be absent.`)
      }
    }

    for (const requiredContent of contract.requiredContent ?? []) {
      const content = output.files.get(requiredContent.path)

      if (content === undefined) {
        failures.push(`${contract.name}: expected ${requiredContent.path} content to be generated.`)
        continue
      }

      for (const snippet of requiredContent.snippets) {
        if (!content.includes(snippet)) {
          failures.push(
            `${contract.name}: expected ${requiredContent.path} to include ${JSON.stringify(snippet)}.`
          )
        }
      }

      for (const forbiddenSnippet of requiredContent.forbiddenSnippets ?? []) {
        if (content.includes(forbiddenSnippet)) {
          failures.push(
            `${contract.name}: expected ${requiredContent.path} not to include ${JSON.stringify(
              forbiddenSnippet
            )}.`
          )
        }
      }
    }
  }

  if (failures.length > 0) {
    console.error(
      ["Generator output contract failed:", ...failures.map((failure) => `- ${failure}`)].join("\n")
    )
    process.exit(1)
  }

  return contracts.length
}

function renderGeneratorOutput(
  generatorName: string,
  inputAnswers: Record<string, string>
): RenderedOutput {
  const generator = collectGenerators().find(({ name }) => name === generatorName)

  if (!generator) {
    throw new Error(`Generator ${generatorName} is not registered.`)
  }

  const actions = generator.config.actions

  if (!actions) {
    throw new Error(`Generator ${generatorName} must define an action array.`)
  }

  const answers = prepareAnswers(generatorName, inputAnswers)
  const files = new Map<string, string>()

  for (const action of actions) {
    if (typeof action !== "object") {
      continue
    }

    if (readStringProperty(action, "type") !== "add") {
      continue
    }

    const skip = action.skip

    if (typeof skip === "function") {
      const skipResult: unknown = skip(answers)

      if (skipResult === true || (typeof skipResult === "string" && skipResult.length > 0)) {
        continue
      }
    }

    const rawPath = readStringProperty(action, "path")

    if (rawPath === undefined || rawPath.length === 0) {
      throw new Error(`Generator ${generatorName} has an add action without a path.`)
    }

    const outputPath = renderTemplateString(rawPath, answers)
    const rawTemplate = readTemplate(action)

    files.set(outputPath, renderTemplateString(rawTemplate, answers))
  }

  return {
    files,
  }
}

function prepareAnswers(
  generatorName: string,
  inputAnswers: Record<string, string>
): Record<string, string | boolean> {
  if (generatorName === "tool") {
    return createToolTemplateAnswers({
      description: inputAnswers.description,
      fileName: inputAnswers.fileName,
      needsApproval: inputAnswers.needsApproval,
      packageName: inputAnswers.packageName ?? "",
      toolId: inputAnswers.toolId ?? "",
    })
  }

  const name = normalizeDashedName(inputAnswers.name ?? "", [
    "@repo/",
    "packages/",
    "docs/products/",
    "products/",
  ])

  if (generatorName === "package") {
    const kind = readPackageKind(inputAnswers.kind)

    return {
      camelName: toCamelCase(name),
      isDurablePrimitive: kind === "durable-primitive",
      isIncubator: kind === "incubator",
      isProviderShell: kind === "provider-shell",
      kind,
      name,
      packageKindDescription: packageKindDescriptions[kind],
      packageKindLabel: packageKindLabels[kind],
      pascalName: toPascalCase(name),
      titleName: toTitleCase(name),
    }
  }

  if (generatorName === "product-domain") {
    return {
      camelName: toCamelCase(name),
      constantName: toConstantCase(name),
      idPrefix: name.replaceAll("-", "_"),
      name,
      pascalName: toPascalCase(name),
      titleName: toTitleCase(name),
    }
  }

  if (generatorName === "workflow-module") {
    return createWorkflowModuleTemplateAnswers(inputAnswers.name ?? "")
  }

  return {
    name,
  }
}

function readPackageKind(value: string | undefined): PackageKind {
  if (value === "durable-primitive" || value === "incubator" || value === "provider-shell") {
    return value
  }

  throw new Error(
    `Package kind must be one of: ${Object.keys(packageKindLabels)
      .map((kind) => `"${kind}"`)
      .join(", ")}.`
  )
}

function readTemplate(action: unknown): string {
  const inlineTemplate = readStringProperty(action, "template")

  if (inlineTemplate !== undefined) {
    return inlineTemplate
  }

  const templateFile = readStringProperty(action, "templateFile")

  if (templateFile === undefined || templateFile.length === 0) {
    return ""
  }

  return readFileSync(path.join(generatorDirectory, templateFile), "utf8")
}

function renderTemplateString(template: string, answers: Record<string, string | boolean>): string {
  let output = template
  let previousOutput = ""

  while (previousOutput !== output) {
    previousOutput = output
    output = output.replace(
      /{{#if\s+([A-Za-z0-9_]+)}}([\s\S]*?)(?:{{else}}([\s\S]*?))?{{\/if}}/g,
      (_match: string, key: string, truthyContent: string, falsyContent?: string) => {
        const value = answers[key]

        return value === true || (typeof value === "string" && value.length > 0)
          ? truthyContent
          : (falsyContent ?? "")
      }
    )
  }

  output = output.replace(/{{{\s*([A-Za-z0-9_]+)\s*}}}/g, (_match, key: string) => {
    const value = answers[key]

    return typeof value === "string" ? value : String(value ?? "")
  })

  return output.replace(/{{\s*([A-Za-z0-9_]+)\s*}}/g, (_match, key: string) => {
    const value = answers[key]

    return typeof value === "string" ? value : String(value ?? "")
  })
}

function outputHasPath(output: RenderedOutput, expectedPath: string): boolean {
  const normalizedPath = expectedPath.replace(/\/$/, "")

  if (output.files.has(normalizedPath)) {
    return true
  }

  return Array.from(output.files.keys()).some((filePath) =>
    filePath.startsWith(`${normalizedPath}/`)
  )
}
