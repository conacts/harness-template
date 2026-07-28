import {
  hasNamedGeneratorArguments,
  normalizeDashedName,
  readStringAnswer,
  toCamelCase,
  toPascalCase,
  toTitleCase,
  writeGeneratorSuccessStatus,
} from "../kernel.js"
import type { GeneratorRegistry } from "../registry.js"

export function createWorkflowModuleTemplateAnswers(rawName: string): Record<string, string> {
  const name = normalizeDashedName(rawName, [
    "packages/workflows/src/modules/",
    "workflows/",
    "modules/",
  ])
  const symbolName = name.endsWith("-workflow") ? name.slice(0, -"-workflow".length) : name
  const normalizedSymbolName = symbolName || name

  return {
    name,
    workflowCamelName: toCamelCase(normalizedSymbolName),
    workflowLabelName: normalizedSymbolName.replaceAll("-", " "),
    workflowPascalName: toPascalCase(normalizedSymbolName),
    workflowTitleName: toTitleCase(normalizedSymbolName),
  }
}

export function registerWorkflowModuleGenerator(plop: GeneratorRegistry): void {
  plop.setGenerator("workflow-module", {
    description: "Generate a packages/workflows module and wire it into the starter",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the workflow module name? You can omit the packages/workflows/src/modules/ prefix.",
        when: () => !hasNamedGeneratorArguments(),
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (rawName === undefined || rawName.length === 0) {
          throw new Error("Workflow module name is required.")
        }

        const templateAnswers = createWorkflowModuleTemplateAnswers(rawName)

        Object.assign(answers, templateAnswers)

        return `Configured workflow module ${templateAnswers.name}`
      },
      {
        type: "add",
        path: "packages/workflows/src/modules/{{ name }}/README.md",
        templateFile: "templates/workflow-module/README.md.hbs",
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
        type: "required-modify",
        path: "packages/workflows/src/index.ts",
        pattern: /\/\/ Generator insertion point: workflow module exports\./,
        template:
          'export * from "./modules/{{ name }}/index.js"\n// Generator insertion point: workflow module exports.',
      },
      {
        type: "required-modify",
        path: "packages/workflows/src/service.ts",
        pattern: /\/\/ Generator insertion point: workflow module imports\./,
        template:
          'import { create{{ workflowPascalName }}WorkflowStarter } from "./modules/{{ name }}/index.js"\n// Generator insertion point: workflow module imports.',
      },
      {
        type: "required-modify",
        path: "packages/workflows/src/service.ts",
        pattern: /\/\/ Generator insertion point: workflow starter factories\./,
        template:
          "...create{{ workflowPascalName }}WorkflowStarter(options),\n    // Generator insertion point: workflow starter factories.",
      },
      {
        type: "required-modify",
        path: "packages/workflows/src/service.unit.test.ts",
        pattern: /\/\/ Generator insertion point: workflow starter expectations\./,
        template:
          'expect(typeof starter.start{{ workflowPascalName }}).toBe("function")\n    expect(typeof starter.start{{ workflowPascalName }}Effect).toBe("function")\n    // Generator insertion point: workflow starter expectations.',
      },
      () => writeGeneratorSuccessStatus("workflow-module"),
    ],
  })
}
