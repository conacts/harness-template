import { existsSync, writeFileSync } from "node:fs"

import {
  addDependency,
  appendExport,
  deriveToolFileName,
  deriveToolName,
  hasNamedGeneratorArguments,
  normalizeDashedName,
  normalizeOptionalDashedName,
  normalizeToolId,
  parseBooleanAnswer,
  readStringAnswer,
  readWorkspacePackageJson,
  stripArgPrefix,
  toCamelCase,
  toPascalCase,
  toSentenceCase,
  toTitleCase,
  toTypeScriptStringLiteral,
  upsertKnipPackageWorkspace,
  writeGeneratorSuccessStatus,
} from "../kernel.js"
import type { GeneratorRegistry } from "../registry.js"

type ToolTemplateInput = {
  readonly description?: string
  readonly fileName?: string
  readonly needsApproval?: string | boolean
  readonly packageName: string
  readonly toolId: string
}

export function createToolTemplateAnswers(input: ToolTemplateInput): Record<string, string> {
  const packageName = normalizeDashedName(input.packageName, ["@repo/", "packages/"])
  const toolId = normalizeToolId(input.toolId)
  const fileName = normalizeOptionalDashedName(input.fileName ?? "", deriveToolFileName(toolId))
  const description = stripArgPrefix(input.description ?? "")
  const toolDescription = description || `TODO: Describe the ${toSentenceCase(fileName)} tool.`
  const toolName = deriveToolName(toolId)
  const needsApproval = parseBooleanAnswer(input.needsApproval)

  return {
    fileName,
    needsApprovalLiteral: needsApproval ? "true" : "false",
    packageName,
    permissionResource: packageName,
    permissionResourceLiteral: toTypeScriptStringLiteral(packageName),
    toolCamelName: toCamelCase(fileName),
    toolDescription,
    toolDescriptionLiteral: toTypeScriptStringLiteral(toolDescription),
    toolId,
    toolIdLiteral: toTypeScriptStringLiteral(toolId),
    toolName,
    toolNameLiteral: toTypeScriptStringLiteral(toolName),
    toolPascalName: toPascalCase(fileName),
    toolTitleName: toTitleCase(fileName),
  }
}

export function registerToolGenerator(plop: GeneratorRegistry): void {
  plop.setGenerator("tool", {
    description: "Generate an AI SDK-aligned product tool in an existing package",
    prompts: [
      {
        type: "input",
        name: "packageName",
        message: "What package owns this tool? You can omit the @repo/ or packages/ prefix.",
        when: () => !hasNamedGeneratorArguments(),
      },
      {
        type: "input",
        name: "toolId",
        message: "What is the durable tool id? Use dot notation, e.g. documents.parse.",
        when: () => !hasNamedGeneratorArguments(),
      },
      {
        type: "input",
        name: "fileName",
        message: "What file name should be used? Leave blank to derive from the tool id.",
        when: () => !hasNamedGeneratorArguments(),
      },
      {
        type: "input",
        name: "description",
        message: "What should the AI SDK tool description say?",
        when: () => !hasNamedGeneratorArguments(),
      },
      {
        type: "input",
        name: "needsApproval",
        message: "Should this tool require approval by default? Use true or false.",
        default: "false",
        when: () => !hasNamedGeneratorArguments(),
      },
    ],
    actions: [
      (answers) => {
        const rawPackageName = readStringAnswer(answers, "packageName")
        const rawToolId = readStringAnswer(answers, "toolId")

        if (rawPackageName === undefined || rawPackageName.length === 0) {
          throw new Error("Package name is required.")
        }

        if (rawToolId === undefined || rawToolId.length === 0) {
          throw new Error("Tool id is required.")
        }

        const rawFileName = readStringAnswer(answers, "fileName", "") ?? ""
        const templateAnswers = createToolTemplateAnswers({
          description: readStringAnswer(answers, "description", ""),
          fileName: rawFileName,
          needsApproval: readStringAnswer(answers, "needsApproval"),
          packageName: rawPackageName,
          toolId: rawToolId,
        })
        const { fileName, packageName, toolId } = templateAnswers
        const packageDirectory = `packages/${packageName}`
        const toolPath = `${packageDirectory}/src/tools/${fileName}.ts`
        const testPath = `${packageDirectory}/src/tools/${fileName}.unit.test.ts`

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

        Object.assign(answers, templateAnswers)

        return `Configured ${toolId} in ${packageDirectory}`
      },
      (answers) => {
        if (!("packageName" in answers) || typeof answers.packageName !== "string") {
          throw new Error("Package name is required.")
        }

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
        if (
          !("packageName" in answers) ||
          typeof answers.packageName !== "string" ||
          !("fileName" in answers) ||
          typeof answers.fileName !== "string"
        ) {
          throw new Error("Package name and file name are required.")
        }

        appendExport(
          `packages/${answers.packageName}/src/tools/index.ts`,
          `export * from "./${answers.fileName}.js"`
        )

        return `Updated @repo/${answers.packageName} tools index`
      },
      (answers) => {
        if (!("packageName" in answers) || typeof answers.packageName !== "string") {
          throw new Error("Package name is required.")
        }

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
      () => writeGeneratorSuccessStatus("tool"),
    ],
  })
}
