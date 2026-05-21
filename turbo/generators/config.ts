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

function normalizeDashedName(rawName: string, prefixes: Array<string>): string {
  let name = rawName.trim().replace(/^name=/, "")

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

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  plop.setGenerator("package", {
    description: "Generate a standards-ready @repo package",
    prompts: [
      {
        type: "input",
        name: "name",
        message: "What is the package name? You can omit the @repo/ or packages/ prefix.",
      },
    ],
    actions: [
      (answers) => {
        if (!("name" in answers) || typeof answers.name !== "string") {
          throw new Error("Package name is required.")
        }

        const name = normalizeDashedName(answers.name, ["@repo/", "packages/"])

        answers.name = name
        answers.camelName = toCamelCase(name)
        answers.pascalName = toPascalCase(name)
        answers.titleName = toTitleCase(name)

        return `Configured @repo/${name}`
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
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service.ts",
        templateFile: "templates/package/src/service.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/service.unit.test.ts",
        templateFile: "templates/package/src/service.unit.test.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/index.ts",
        templateFile: "templates/package/src/testing/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/types.ts",
        templateFile: "templates/package/src/testing/types.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/builders/index.ts",
        templateFile: "templates/package/src/testing/builders/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/builders/{{ name }}.ts",
        templateFile: "templates/package/src/testing/builders/domain.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/factories/index.ts",
        templateFile: "templates/package/src/testing/factories/index.ts.hbs",
      },
      {
        type: "add",
        path: "packages/{{ name }}/src/testing/factories/{{ name }}.ts",
        templateFile: "templates/package/src/testing/factories/domain.ts.hbs",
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
        if (!("name" in answers) || typeof answers.name !== "string") {
          throw new Error("Workflow module name is required.")
        }

        const name = normalizeDashedName(answers.name, [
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
        if (!("name" in answers) || typeof answers.name !== "string") {
          throw new Error("API module name is required.")
        }

        const name = normalizeDashedName(answers.name, [
          "packages/api/src/modules/",
          "api/",
          "modules/",
        ])
        const singularAnswer =
          "singular" in answers && typeof answers.singular === "string"
            ? answers.singular.trim().replace(/^singular=/, "")
            : ""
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
