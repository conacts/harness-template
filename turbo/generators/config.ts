import { existsSync, readFileSync, writeFileSync } from "node:fs"

import type { PlopTypes } from "@turbo/gen"

function toPascalCase(value: string): string {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("")
}

function toCamelCase(value: string): string {
  const pascalName = toPascalCase(value)

  return `${pascalName.charAt(0).toLowerCase()}${pascalName.slice(1)}`
}

function toConstantCase(value: string): string {
  return value.replaceAll("-", "_").toUpperCase()
}

function toTitleCase(value: string): string {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ")
}

function stripArgPrefix(value: string): string {
  return value.trim().replace(/^[A-Za-z][A-Za-z0-9_-]*=/, "")
}

function toSentenceCase(value: string): string {
  const titleName = toTitleCase(value)

  return `${titleName.charAt(0).toUpperCase()}${titleName.slice(1)}`
}

function normalizeDashedName(rawName: string, prefixes: Array<string>): string {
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

function singularizeDashedName(value: string): string {
  if (value.endsWith("ies")) {
    return `${value.slice(0, -3)}y`
  }

  if (value.endsWith("s") && value.length > 1) {
    return value.slice(0, -1)
  }

  return value
}

function normalizeToolId(rawToolId: string): string {
  const toolId = stripArgPrefix(rawToolId)

  if (!/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*)+$/.test(toolId)) {
    throw new Error(
      "Tool id must use lowercase dot-separated segments, for example documents.parse."
    )
  }

  return toolId
}

function normalizeOptionalDashedName(rawName: string, fallback: string): string {
  const normalized = stripArgPrefix(rawName)

  if (!normalized) {
    return fallback
  }

  return normalizeDashedName(normalized, [])
}

function deriveToolFileName(toolId: string): string {
  const segments = toolId.split(".")
  const finalSegment = segments[segments.length - 1] ?? toolId

  return finalSegment.replaceAll("_", "-")
}

function deriveToolName(toolId: string): string {
  return toolId.replaceAll(".", "_").replaceAll("-", "_")
}

function parseBooleanAnswer(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value
  }

  if (typeof value === "string") {
    return ["1", "true", "yes", "y"].includes(stripArgPrefix(value).toLowerCase())
  }

  return false
}

function toTypeScriptStringLiteral(value: string): string {
  return JSON.stringify(value)
}

const packageKinds = ["incubator", "provider-shell", "durable-primitive"] as const

type PackageKind = (typeof packageKinds)[number]

const packageKindLabels = {
  "durable-primitive": "Durable Primitive",
  incubator: "Incubating",
  "provider-shell": "Provider Shell",
} satisfies Record<PackageKind, string>

const packageKindDescriptions = {
  "durable-primitive":
    "Owns reusable typed behavior, service/repository seams, tests, and durable-state rails.",
  incubator:
    "Reserves a package boundary while the first real lifecycle and ownership model are still being designed.",
  "provider-shell":
    "Owns provider constants, env contracts, SDK client factories, or templates before real provider operations exist.",
} satisfies Record<PackageKind, string>

function readGeneratorArg(name: string): string | undefined {
  const segments: string[] = []

  for (let index = 0; index < process.argv.length; index += 1) {
    const arg = process.argv[index]

    if (arg === "--args") {
      const value = process.argv[index + 1]

      if (value) {
        segments.push(...value.split(","))
      }

      index += 1
      continue
    }

    if (arg.startsWith("--args=")) {
      segments.push(...arg.slice("--args=".length).split(","))
      continue
    }

    segments.push(arg)
  }

  for (const segment of segments) {
    const [key, ...rest] = segment.split("=")

    if (key === name && rest.length > 0) {
      return rest.join("=")
    }
  }
}

function readNamedArgSegment(value: string, name: string): string | undefined {
  for (const segment of value.split(",")) {
    const [key, ...rest] = segment.split("=")

    if (key === name && rest.length > 0) {
      return rest.join("=")
    }
  }
}

function readStringAnswer(
  answers: Record<string, unknown>,
  name: string,
  fallback?: string
): string | undefined {
  const cliValue = readGeneratorArg(name)

  if (cliValue) {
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

    if (namedValue) {
      return namedValue
    }
  }

  return fallback
}

function normalizePackageKind(rawKind: unknown): PackageKind {
  const kind =
    typeof rawKind === "string"
      ? stripArgPrefix(rawKind).trim()
      : (readGeneratorArg("kind") ?? "durable-primitive")

  if (packageKinds.includes(kind as PackageKind)) {
    return kind as PackageKind
  }

  throw new Error(
    `Package kind must be one of: ${packageKinds.map((value) => `"${value}"`).join(", ")}.`
  )
}

function skipUnlessPackageKind(kind: PackageKind) {
  return (answers: Record<string, unknown>) =>
    answers.kind === kind ? false : `Skipped ${kind} package files.`
}

function skipWhenPackageKind(kind: PackageKind) {
  return (answers: Record<string, unknown>) =>
    answers.kind === kind ? `Skipped for ${kind} packages.` : false
}

type WorkspacePackageJson = {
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

function readWorkspacePackageJson(path: string): WorkspacePackageJson {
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

function addDependency(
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

function upsertKnipPackageWorkspace(packageName: string): void {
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

function appendExport(path: string, exportLine: string): void {
  const current = existsSync(path) ? readFileSync(path, "utf8") : ""

  if (current.includes(exportLine)) {
    return
  }

  const prefix = current.length === 0 || current.endsWith("\n") ? current : `${current}\n`

  writeFileSync(path, `${prefix}${exportLine}\n`)
}

function assertPathDoesNotExist(path: string, label: string): void {
  if (existsSync(path)) {
    throw new Error(`${label} already exists at ${path}.`)
  }
}

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  plop.setGenerator("package", {
    description: "Generate a standards-ready @repo package",
    prompts: [
      {
        type: "input",
        name: "name",
        message: "What is the package name? You can omit the @repo/ or packages/ prefix.",
      },
      {
        type: "list",
        name: "kind",
        message: "What kind of package is this?",
        choices: packageKinds.map((kind) => ({
          name: `${packageKindLabels[kind]} - ${packageKindDescriptions[kind]}`,
          value: kind,
        })),
        default: "durable-primitive",
        when: (answers: Record<string, unknown>) => readStringAnswer(answers, "kind") === undefined,
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (!rawName) {
          throw new Error("Package name is required.")
        }

        const name = normalizeDashedName(rawName, ["@repo/", "packages/"])
        const kind = normalizePackageKind(readStringAnswer(answers, "kind"))

        answers.name = name
        answers.kind = kind
        answers.camelName = toCamelCase(name)
        answers.pascalName = toPascalCase(name)
        answers.titleName = toTitleCase(name)
        answers.packageKindLabel = packageKindLabels[kind]
        answers.packageKindDescription = packageKindDescriptions[kind]
        answers.isDurablePrimitive = kind === "durable-primitive"
        answers.isIncubator = kind === "incubator"
        answers.isProviderShell = kind === "provider-shell"

        return `Configured @repo/${name} as ${kind}`
      },
      {
        type: "add",
        path: "packages/{{ name }}/AGENTS.md",
        templateFile: "templates/package/AGENTS.md.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/README.md",
        templateFile: "templates/package/README.md.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/package.json",
        templateFile: "templates/package/package.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/index.ts",
        templateFile: "templates/package/src/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/errors.ts",
        templateFile: "templates/package/src/errors.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/repository.ts",
        templateFile: "templates/package/src/repository.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/repository/index.ts",
        templateFile: "templates/package/src/repository/index.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/repository/memory.ts",
        templateFile: "templates/package/src/repository/memory.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/repository/types.ts",
        templateFile: "templates/package/src/repository/types.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service.ts",
        templateFile: "templates/package/src/service.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service/factory.ts",
        templateFile: "templates/package/src/service/factory.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service/index.ts",
        templateFile: "templates/package/src/service/index.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service/types.ts",
        templateFile: "templates/package/src/service/types.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service.unit.test.ts",
        templateFile: "templates/package/src/service.unit.test.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/index.unit.test.ts",
        templateFile: "templates/package/src/index.unit.test.ts.hbs",
        skip: skipWhenPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/index.ts",
        templateFile: "templates/package/src/testing/index.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/types.ts",
        templateFile: "templates/package/src/testing/types.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/builders/index.ts",
        templateFile: "templates/package/src/testing/builders/index.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/builders/{{ name }}.ts",
        templateFile: "templates/package/src/testing/builders/domain.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/factories/index.ts",
        templateFile: "templates/package/src/testing/factories/index.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/factories/{{ name }}.ts",
        templateFile: "templates/package/src/testing/factories/domain.ts.hbs",
        skip: skipUnlessPackageKind("durable-primitive"),
      },
      {
        type: "add",
        path: "packages/{{ name }}/tsconfig.json",
        templateFile: "templates/package/tsconfig.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/tsconfig.build.json",
        templateFile: "templates/package/tsconfig.build.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/vitest.config.ts",
        templateFile: "templates/package/vitest.config.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/vitest.int.config.ts",
        templateFile: "templates/package/vitest.int.config.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/vitest.unit.config.ts",
        templateFile: "templates/package/vitest.unit.config.ts.hbs",
      },
      (answers) => {
        if (!("name" in answers) || typeof answers.name !== "string") {
          throw new Error("Package name is required.")
        }

        upsertKnipPackageWorkspace(answers.name)

        return `Registered @repo/${answers.name} in Knip`
      },
    ],
  })

  plop.setGenerator("tool", {
    description: "Generate an AI SDK-aligned product tool in an existing package",
    prompts: [
      {
        type: "input",
        name: "packageName",
        message: "What package owns this tool? You can omit the @repo/ or packages/ prefix.",
      },
      {
        type: "input",
        name: "toolId",
        message: "What is the durable tool id? Use dot notation, e.g. documents.parse.",
      },
      {
        type: "input",
        name: "fileName",
        message: "What file name should be used? Leave blank to derive from the tool id.",
      },
      {
        type: "input",
        name: "description",
        message: "What should the AI SDK tool description say?",
      },
      {
        type: "input",
        name: "needsApproval",
        message: "Should this tool require approval by default? Use true or false.",
        default: "false",
      },
    ],
    actions: [
      (answers) => {
        const rawPackageName = readStringAnswer(answers, "packageName")
        const rawToolId = readStringAnswer(answers, "toolId")

        if (!rawPackageName) {
          throw new Error("Package name is required.")
        }

        if (!rawToolId) {
          throw new Error("Tool id is required.")
        }

        const packageName = normalizeDashedName(rawPackageName, ["@repo/", "packages/"])
        const toolId = normalizeToolId(rawToolId)
        const defaultFileName = deriveToolFileName(toolId)
        const rawFileName = readStringAnswer(answers, "fileName", "") ?? ""
        const fileName = normalizeOptionalDashedName(rawFileName, defaultFileName)
        const packageDirectory = `packages/${packageName}`
        const toolPath = `${packageDirectory}/src/tools/${fileName}.ts`
        const testPath = `${packageDirectory}/src/tools/${fileName}.unit.test.ts`
        const description = stripArgPrefix(readStringAnswer(answers, "description", "") ?? "")
        const toolDescription =
          description || `TODO: Describe the ${toSentenceCase(fileName)} tool.`
        const needsApproval = parseBooleanAnswer(readStringAnswer(answers, "needsApproval"))

        if (packageName === "tools") {
          throw new Error(
            "Product tools must be generated in their owning package, not packages/tools."
          )
        }

        if (!existsSync(`${packageDirectory}/package.json`)) {
          throw new Error(`Package ${packageDirectory} does not exist.`)
        }

        if (!existsSync(`${packageDirectory}/src/index.ts`)) {
          throw new Error(
            `Package ${packageDirectory} must expose src/index.ts before adding tools.`
          )
        }

        if (existsSync(toolPath) || existsSync(testPath)) {
          throw new Error(`Tool ${fileName} already exists in ${packageDirectory}/src/tools.`)
        }

        answers.packageName = packageName
        answers.toolId = toolId
        answers.toolName = deriveToolName(toolId)
        answers.fileName = fileName
        answers.toolCamelName = toCamelCase(fileName)
        answers.toolPascalName = toPascalCase(fileName)
        answers.toolTitleName = toTitleCase(fileName)
        answers.toolDescription = toolDescription
        answers.toolDescriptionLiteral = toTypeScriptStringLiteral(toolDescription)
        answers.toolIdLiteral = toTypeScriptStringLiteral(toolId)
        answers.toolNameLiteral = toTypeScriptStringLiteral(deriveToolName(toolId))
        answers.permissionResourceLiteral = toTypeScriptStringLiteral(packageName)
        answers.needsApprovalLiteral = needsApproval ? "true" : "false"
        answers.permissionResource = packageName

        return `Configured ${toolId} in ${packageDirectory}`
      },
      (answers) => {
        const packageJsonPath = `packages/${answers.packageName}/package.json`
        const packageJson = readWorkspacePackageJson(packageJsonPath)

        addDependency(packageJson, "dependencies", "@repo/tools", "workspace:*")
        addDependency(packageJson, "dependencies", "effect", "4.0.0-beta.69")
        addDependency(packageJson, "dependencies", "zod", "^4.4.3")
        addDependency(packageJson, "devDependencies", "@effect/vitest", "4.0.0-beta.69")

        writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`)

        return `Updated @repo/${answers.packageName} tool dependencies`
      },
      {
        type: "add",
        path: "packages/{{ packageName }}/src/tools/{{ fileName }}.ts",
        templateFile: "templates/tool/tool.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ packageName }}/src/tools/{{ fileName }}.unit.test.ts",
        templateFile: "templates/tool/tool.unit.test.ts.hbs",
      },
      (answers) => {
        appendExport(
          `packages/${answers.packageName}/src/tools/index.ts`,
          'export * from "./{{ fileName }}.js"'.replace("{{ fileName }}", `${answers.fileName}`)
        )

        return `Updated @repo/${answers.packageName} tools index`
      },
      (answers) => {
        appendExport(
          `packages/${answers.packageName}/src/index.ts`,
          'export * from "./tools/index.js"'
        )

        return `Exported @repo/${answers.packageName} tools`
      },
      (answers) => {
        if (!("packageName" in answers) || typeof answers.packageName !== "string") {
          throw new Error("Package name is required.")
        }

        upsertKnipPackageWorkspace(answers.packageName)

        return `Registered @repo/${answers.packageName} tool tests in Knip`
      },
    ],
  })

  plop.setGenerator("workflow-module", {
    description: "Generate a packages/workflows module and wire it into the starter",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the workflow module name? You can omit the packages/workflows/src/modules/ prefix.",
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (!rawName) {
          throw new Error("Workflow module name is required.")
        }

        const name = normalizeDashedName(rawName, [
          "packages/workflows/src/modules/",
          "workflows/",
          "modules/",
        ])
        const symbolName = name.endsWith("-workflow") ? name.slice(0, -"-workflow".length) : name

        answers.name = name
        answers.workflowCamelName = toCamelCase(symbolName || name)
        answers.workflowPascalName = toPascalCase(symbolName || name)
        answers.workflowLabelName = (symbolName || name).replaceAll("-", " ")
        answers.workflowTitleName = toTitleCase(symbolName || name)

        return `Configured workflow module ${name}`
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/index.ts",
        templateFile: "templates/workflow-module/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/schemas.ts",
        templateFile: "templates/workflow-module/schemas.ts.hbs",
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/workflow.ts",
        templateFile: "templates/workflow-module/workflow.ts.hbs",
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/service.ts",
        templateFile: "templates/workflow-module/service.ts.hbs",
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/workflow.unit.test.ts",
        templateFile: "templates/workflow-module/workflow.unit.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/service.unit.test.ts",
        templateFile: "templates/workflow-module/service.unit.test.ts.hbs",
      },
      {
        type: "modify",
        path: "packages/workflows/src/index.ts",
        pattern: /\/\/ Generator insertion point: workflow module exports\./,
        template:
          'export * from "./modules/{{ name }}/index.js"\n// Generator insertion point: workflow module exports.',
      },
      {
        type: "modify",
        path: "packages/workflows/src/service.ts",
        pattern: /\/\/ Generator insertion point: workflow module imports\./,
        template:
          'import { create{{ workflowPascalName }}WorkflowStarter } from "./modules/{{ name }}/index.js"\n// Generator insertion point: workflow module imports.',
      },
      {
        type: "modify",
        path: "packages/workflows/src/service.ts",
        pattern: /\/\/ Generator insertion point: workflow starter factories\./,
        template:
          "...create{{ workflowPascalName }}WorkflowStarter(options),\n    // Generator insertion point: workflow starter factories.",
      },
      {
        type: "modify",
        path: "packages/workflows/src/service.unit.test.ts",
        pattern: /\/\/ Generator insertion point: workflow starter expectations\./,
        template:
          "start{{ workflowPascalName }}: expect.any(Function),\n      start{{ workflowPascalName }}Effect: expect.any(Function),\n      // Generator insertion point: workflow starter expectations.",
      },
    ],
  })

  plop.setGenerator("product-domain", {
    description: "Generate a product domain package, API adapter, journey, and docs",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the product domain name? You can omit the @repo/, packages/, or docs/products/ prefix.",
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (!rawName) {
          throw new Error("Product domain name is required.")
        }

        const name = normalizeDashedName(rawName, [
          "@repo/",
          "packages/",
          "docs/products/",
          "products/",
        ])

        assertPathDoesNotExist(`packages/${name}`, "Product domain package")
        assertPathDoesNotExist(`packages/api/src/modules/${name}`, "Product domain API module")
        assertPathDoesNotExist(`docs/products/${name}`, "Product domain docs")
        assertPathDoesNotExist(
          `packages/journeys/src/steps/${name}.ts`,
          "Product domain journey steps"
        )
        assertPathDoesNotExist(
          `packages/journeys/src/journeys/${name}.e2e.test.ts`,
          "Product domain journey"
        )

        answers.name = name
        answers.camelName = toCamelCase(name)
        answers.pascalName = toPascalCase(name)
        answers.constantName = toConstantCase(name)
        answers.titleName = toTitleCase(name)
        answers.idPrefix = name.replaceAll("-", "_")

        return `Configured product domain ${name}`
      },
      {
        type: "add",
        path: "packages/{{ name }}/AGENTS.md",
        templateFile: "templates/product-domain/package/AGENTS.md.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/README.md",
        templateFile: "templates/product-domain/package/README.md.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/package.json",
        templateFile: "templates/product-domain/package/package.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/actors.ts",
        templateFile: "templates/product-domain/package/src/actors.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/audit/actions.ts",
        templateFile: "templates/product-domain/package/src/audit/actions.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/audit/index.ts",
        templateFile: "templates/product-domain/package/src/audit/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/audit/recorders.ts",
        templateFile: "templates/product-domain/package/src/audit/recorders.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/dependencies.ts",
        templateFile: "templates/product-domain/package/src/dependencies.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/errors.ts",
        templateFile: "templates/product-domain/package/src/errors.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/index.ts",
        templateFile: "templates/product-domain/package/src/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/repository.ts",
        templateFile: "templates/product-domain/package/src/repository.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service.ts",
        templateFile: "templates/product-domain/package/src/service.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/{{ name }}.ts",
        templateFile: "templates/product-domain/package/src/domain.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service.unit.test.ts",
        templateFile: "templates/product-domain/package/src/service.unit.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/index.ts",
        templateFile: "templates/product-domain/package/src/testing/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/builders/index.ts",
        templateFile: "templates/product-domain/package/src/testing/builders/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/builders/{{ name }}.ts",
        templateFile: "templates/product-domain/package/src/testing/builders/domain.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/factories/index.ts",
        templateFile: "templates/product-domain/package/src/testing/factories/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/factories/{{ name }}.ts",
        templateFile: "templates/product-domain/package/src/testing/factories/domain.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/records.ts",
        templateFile: "templates/product-domain/package/src/testing/records.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/repository.ts",
        templateFile: "templates/product-domain/package/src/testing/repository.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/tsconfig.json",
        templateFile: "templates/product-domain/package/tsconfig.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/tsconfig.build.json",
        templateFile: "templates/product-domain/package/tsconfig.build.json.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/vitest.config.ts",
        templateFile: "templates/product-domain/package/vitest.config.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/vitest.int.config.ts",
        templateFile: "templates/product-domain/package/vitest.int.config.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/vitest.unit.config.ts",
        templateFile: "templates/product-domain/package/vitest.unit.config.ts.hbs",
      },
      (answers) => {
        if (!("name" in answers) || typeof answers.name !== "string") {
          throw new Error("Product domain name is required.")
        }

        upsertKnipPackageWorkspace(answers.name)

        return `Registered @repo/${answers.name} in Knip`
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/AGENTS.md",
        templateFile: "templates/product-domain/api-module/AGENTS.md.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/index.ts",
        templateFile: "templates/product-domain/api-module/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/route-errors.ts",
        templateFile: "templates/product-domain/api-module/route-errors.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/routes.ts",
        templateFile: "templates/product-domain/api-module/routes.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/routes.unit.test.ts",
        templateFile: "templates/product-domain/api-module/routes.unit.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/schemas.ts",
        templateFile: "templates/product-domain/api-module/schemas.ts.hbs",
      },
      {
        type: "add",
        path: "packages/journeys/src/journeys/{{ name }}.e2e.test.ts",
        templateFile: "templates/product-domain/journeys/journey.e2e.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/journeys/src/steps/{{ name }}.ts",
        templateFile: "templates/product-domain/journeys/steps.ts.hbs",
      },
      {
        type: "add",
        path: "docs/products/{{ name }}/blueprint.md",
        templateFile: "templates/product-domain/docs/blueprint.md.hbs",
      },
      {
        type: "add",
        path: "docs/products/{{ name }}/database.md",
        templateFile: "templates/product-domain/docs/database.md.hbs",
      },
      {
        type: "add",
        path: "docs/products/{{ name }}/durability.md",
        templateFile: "templates/product-domain/docs/durability.md.hbs",
      },
      {
        type: "add",
        path: "docs/products/{{ name }}/flows.md",
        templateFile: "templates/product-domain/docs/flows.md.hbs",
      },
      {
        type: "add",
        path: "docs/products/{{ name }}/scenarios.md",
        templateFile: "templates/product-domain/docs/scenarios.md.hbs",
      },
      (answers) => {
        const packageJsonPath = "packages/api/package.json"
        const packageJson = readWorkspacePackageJson(packageJsonPath)

        addDependency(packageJson, "dependencies", `@repo/${answers.name}`, "workspace:*")
        writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`)

        return `Updated @repo/api dependency on @repo/${answers.name}`
      },
      {
        type: "modify",
        path: "packages/api/src/errors.ts",
        pattern: /\/\/ Generator insertion point: API error codes\./,
        template:
          '"{{ constantName }}_AUDIT_RECORD_FAILED",\n  "{{ constantName }}_ORGANIZATION_FORBIDDEN",\n  "{{ constantName }}_ORGANIZATION_REQUIRED",\n  "{{ constantName }}_REPOSITORY_FAILED",\n  // Generator insertion point: API error codes.',
      },
      {
        type: "modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module imports\./,
        template:
          'import {\n  create{{ pascalName }}Routes,\n  type {{ pascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module imports.',
      },
      {
        type: "modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module options\./,
        template:
          "{{ camelName }}Service?: {{ pascalName }}Service\n  // Generator insertion point: API module options.",
      },
      {
        type: "modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module routes\./,
        template:
          'app.route(\n    "/{{ name }}",\n    create{{ pascalName }}Routes({\n      service: options.{{ camelName }}Service,\n      verifyApiKey,\n    })\n  )\n  // Generator insertion point: API module routes.',
      },
      {
        type: "modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module exports\./,
        template:
          'export { create{{ pascalName }}Routes } from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module exports.',
      },
      {
        type: "modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module type exports\./,
        template:
          'export type {\n  Create{{ pascalName }}Request,\n  {{ pascalName }}ListQuery,\n  {{ pascalName }}ListResponse,\n  {{ pascalName }}Response,\n  {{ pascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module type exports.',
      },
      {
        type: "modify",
        path: "packages/journeys/src/steps/index.ts",
        pattern: /$/,
        template: 'export * from "./{{ name }}.js"\n',
      },
    ],
  })

  plop.setGenerator("api-module", {
    description: "Generate an app-owned packages/api domain module",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the API module name? Use the plural route folder, e.g. tasks or audit-logs.",
      },
      {
        type: "input",
        name: "singular",
        message: "What is the singular resource name? Leave blank to derive from the module name.",
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (!rawName) {
          throw new Error("API module name is required.")
        }

        const name = normalizeDashedName(rawName, ["packages/api/src/modules/", "api/", "modules/"])
        const singularAnswer = (readStringAnswer(answers, "singular", "") ?? "")
          .trim()
          .replace(/^singular=/, "")
        const singularName = singularAnswer
          ? normalizeDashedName(singularAnswer, [])
          : singularizeDashedName(name)

        answers.name = name
        answers.routePath = `/${name}`
        answers.pluralCamelName = toCamelCase(name)
        answers.pluralPascalName = toPascalCase(name)
        answers.pluralConstantName = toConstantCase(name)
        answers.singularName = singularName
        answers.singularCamelName = toCamelCase(singularName)
        answers.singularPascalName = toPascalCase(singularName)
        answers.singularConstantName = toConstantCase(singularName)
        answers.singularIdPrefix = singularName.replaceAll("-", "_")
        answers.singularLabelName = singularName.replaceAll("-", " ")
        answers.singularTitleName = toTitleCase(singularName)
        answers.pluralLabelName = name.replaceAll("-", " ")
        answers.pluralTitleName = toTitleCase(name)
        answers.tagName = toTitleCase(name)

        return `Configured API module ${name}`
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/index.ts",
        templateFile: "templates/api-module/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/AGENTS.md",
        templateFile: "templates/api-module/AGENTS.md.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/schemas.ts",
        templateFile: "templates/api-module/schemas.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/errors.ts",
        templateFile: "templates/api-module/errors.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/repository.ts",
        templateFile: "templates/api-module/repository.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/dependencies.ts",
        templateFile: "templates/api-module/dependencies.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/service.ts",
        templateFile: "templates/api-module/service.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/route-errors.ts",
        templateFile: "templates/api-module/route-errors.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/routes.ts",
        templateFile: "templates/api-module/routes.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/testing/index.ts",
        templateFile: "templates/api-module/testing/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/testing/actors.ts",
        templateFile: "templates/api-module/testing/actors.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/testing/records.ts",
        templateFile: "templates/api-module/testing/records.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/testing/repository.ts",
        templateFile: "templates/api-module/testing/repository.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/service.unit.test.ts",
        templateFile: "templates/api-module/service.unit.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/route-errors.unit.test.ts",
        templateFile: "templates/api-module/route-errors.unit.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/api/src/modules/{{ name }}/routes.unit.test.ts",
        templateFile: "templates/api-module/routes.unit.test.ts.hbs",
      },
      {
        type: "modify",
        path: "packages/api/src/errors.ts",
        pattern: /\/\/ Generator insertion point: API error codes\./,
        template:
          '"{{ singularConstantName }}_NOT_FOUND",\n  "{{ singularConstantName }}_ORGANIZATION_FORBIDDEN",\n  "{{ singularConstantName }}_ORGANIZATION_REQUIRED",\n  "{{ singularConstantName }}_REPOSITORY_FAILED",\n  "{{ singularConstantName }}_UPDATE_EMPTY",\n  // Generator insertion point: API error codes.',
      },
      {
        type: "modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module imports\./,
        template:
          'import {\n  create{{ singularPascalName }}Routes,\n  type {{ pluralPascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module imports.',
      },
      {
        type: "modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module options\./,
        template:
          "{{ pluralCamelName }}Service?: {{ pluralPascalName }}Service\n  // Generator insertion point: API module options.",
      },
      {
        type: "modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module routes\./,
        template:
          'app.route(\n    "{{ routePath }}",\n    create{{ singularPascalName }}Routes({\n      service: options.{{ pluralCamelName }}Service,\n      verifyApiKey,\n    })\n  )\n  // Generator insertion point: API module routes.',
      },
      {
        type: "modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module exports\./,
        template:
          'export {\n  createDefault{{ singularPascalName }}RepositoryEffect,\n  create{{ pluralPascalName }}DependenciesLayer,\n  create{{ pluralPascalName }}RepositoryProviderLayer,\n  create{{ singularPascalName }}Routes,\n  create{{ pluralPascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module exports.',
      },
      {
        type: "modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module type exports\./,
        template:
          'export type {\n  Create{{ pluralPascalName }}DependenciesLayerOptions,\n  Create{{ pluralPascalName }}RepositoryProviderLayerOptions,\n  {{ singularPascalName }}Record,\n  {{ singularPascalName }}RepositoryResolver,\n  {{ singularPascalName }}Response,\n  {{ pluralPascalName }}Repository,\n  {{ singularPascalName }}ServiceEffect,\n  {{ pluralPascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module type exports.',
      },
    ],
  })
}
