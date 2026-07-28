import {
  hasNamedGeneratorArguments,
  normalizeDashedName,
  readStringAnswer,
  singularizeDashedName,
  toCamelCase,
  toConstantCase,
  toPascalCase,
  toTitleCase,
  writeGeneratorSuccessStatus,
} from "../kernel.js"
import type { GeneratorRegistry } from "../registry.js"

export function registerApiModuleGenerator(plop: GeneratorRegistry): void {
  plop.setGenerator("api-module", {
    description: "Generate an app-owned packages/api domain module",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the API module name? Use the plural route folder, e.g. tasks or audit-logs.",
        when: () => !hasNamedGeneratorArguments(),
      },
      {
        type: "input",
        name: "singular",
        message: "What is the singular resource name? Leave blank to derive from the module name.",
        when: () => !hasNamedGeneratorArguments(),
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (rawName === undefined || rawName.length === 0) {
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
        type: "required-modify",
        path: "packages/api/src/errors.ts",
        pattern: /\/\/ Generator insertion point: API error codes\./,
        template:
          '"{{ singularConstantName }}_NOT_FOUND",\n  "{{ singularConstantName }}_ORGANIZATION_FORBIDDEN",\n  "{{ singularConstantName }}_ORGANIZATION_REQUIRED",\n  "{{ singularConstantName }}_REPOSITORY_FAILED",\n  "{{ singularConstantName }}_UPDATE_EMPTY",\n  // Generator insertion point: API error codes.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module imports\./,
        template:
          'import {\n  create{{ singularPascalName }}Routes,\n  type {{ pluralPascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module imports.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module options\./,
        template:
          "{{ pluralCamelName }}Service?: {{ pluralPascalName }}Service\n  // Generator insertion point: API module options.",
      },
      {
        type: "required-modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module routes\./,
        template:
          'app.route(\n    "{{ routePath }}",\n    create{{ singularPascalName }}Routes({\n      service: options.{{ pluralCamelName }}Service,\n      verifyApiKey,\n    })\n  )\n  // Generator insertion point: API module routes.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module exports\./,
        template:
          'export {\n  createDefault{{ singularPascalName }}RepositoryEffect,\n  create{{ pluralPascalName }}DependenciesLayer,\n  create{{ pluralPascalName }}RepositoryProviderLayer,\n  create{{ singularPascalName }}Routes,\n  create{{ pluralPascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module exports.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module type exports\./,
        template:
          'export type {\n  Create{{ pluralPascalName }}DependenciesLayerOptions,\n  Create{{ pluralPascalName }}RepositoryProviderLayerOptions,\n  {{ singularPascalName }}Record,\n  {{ singularPascalName }}RepositoryResolver,\n  {{ singularPascalName }}Response,\n  {{ pluralPascalName }}Repository,\n  {{ singularPascalName }}ServiceEffect,\n  {{ pluralPascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module type exports.',
      },
      () => writeGeneratorSuccessStatus("api-module"),
    ],
  })
}
