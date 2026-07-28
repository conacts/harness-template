import { writeFileSync } from "node:fs"

import {
  addDependency,
  assertPathDoesNotExist,
  hasNamedGeneratorArguments,
  normalizeDashedName,
  readStringAnswer,
  readWorkspacePackageJson,
  toCamelCase,
  toConstantCase,
  toPascalCase,
  toTitleCase,
  upsertKnipPackageWorkspace,
  writeGeneratorSuccessStatus,
} from "../kernel.js"
import type { GeneratorRegistry } from "../registry.js"

export function registerProductDomainGenerator(plop: GeneratorRegistry): void {
  plop.setGenerator("product-domain", {
    description: "Generate a product domain package, API adapter, journey, and docs",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the product domain name? You can omit the @repo/, packages/, or docs/products/ prefix.",
        when: () => !hasNamedGeneratorArguments(),
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (rawName === undefined || rawName.length === 0) {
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
        path: "packages/{{ name }}/src/actions.ts",
        templateFile: "templates/product-domain/package/src/actions.ts.hbs",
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
        if (!("name" in answers) || typeof answers.name !== "string") {
          throw new Error("Product domain name is required.")
        }

        const packageJsonPath = "packages/api/package.json"
        const packageJson = readWorkspacePackageJson(packageJsonPath)

        addDependency(packageJson, "dependencies", `@repo/${answers.name}`, "workspace:*")
        writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`)

        return `Updated @repo/api dependency on @repo/${answers.name}`
      },
      {
        type: "required-modify",
        path: "packages/api/src/errors.ts",
        pattern: /\/\/ Generator insertion point: API error codes\./,
        template:
          '"{{ constantName }}_AUDIT_RECORD_FAILED",\n  "{{ constantName }}_ORGANIZATION_FORBIDDEN",\n  "{{ constantName }}_ORGANIZATION_REQUIRED",\n  "{{ constantName }}_REPOSITORY_FAILED",\n  // Generator insertion point: API error codes.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module imports\./,
        template:
          'import {\n  create{{ pascalName }}Routes,\n  type {{ pascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module imports.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module options\./,
        template:
          "{{ camelName }}Service?: {{ pascalName }}Service\n  // Generator insertion point: API module options.",
      },
      {
        type: "required-modify",
        path: "packages/api/src/app.ts",
        pattern: /\/\/ Generator insertion point: API module routes\./,
        template:
          'app.route(\n    "/{{ name }}",\n    create{{ pascalName }}Routes({\n      service: options.{{ camelName }}Service,\n      verifyApiKey,\n    })\n  )\n  // Generator insertion point: API module routes.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module exports\./,
        template:
          'export { create{{ pascalName }}Routes } from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module exports.',
      },
      {
        type: "required-modify",
        path: "packages/api/src/index.ts",
        pattern: /\/\/ Generator insertion point: API module type exports\./,
        template:
          'export type {\n  Create{{ pascalName }}Request,\n  {{ pascalName }}ListQuery,\n  {{ pascalName }}ListResponse,\n  {{ pascalName }}Response,\n  {{ pascalName }}Service,\n} from "./modules/{{ name }}/index.js"\n// Generator insertion point: API module type exports.',
      },
      {
        type: "required-modify",
        path: "packages/journeys/src/steps/index.ts",
        pattern: /$/,
        template: 'export * from "./{{ name }}.js"\n',
      },
      {
        type: "required-modify",
        path: "actions.manifest.ts",
        pattern: /\/\/ Generator insertion point: action manifest imports\./,
        template:
          'import { {{ camelName }}ActionManifest } from "./packages/{{ name }}/src/actions.js"\n// Generator insertion point: action manifest imports.',
      },
      {
        type: "required-modify",
        path: "actions.manifest.ts",
        pattern: /  \/\/ Generator insertion point: action manifest entries\./,
        template:
          "  ...{{ camelName }}ActionManifest,\n  // Generator insertion point: action manifest entries.",
      },
      {
        type: "required-modify",
        path: "scripts/actions/coverage-catalog.ts",
        pattern: /  \/\/ Generator insertion point: action journey ids\./,
        template:
          '  {\n    journeyIds: ["{{ name }}.starter-lifecycle"],\n    owner: "@repo/{{ name }}",\n  },\n  // Generator insertion point: action journey ids.',
      },
      {
        type: "required-modify",
        path: "scripts/actions/coverage-catalog.ts",
        pattern: /  \/\/ Generator insertion point: required API coverage tags\./,
        template:
          '  { owner: "@repo/{{ name }}", tag: "{{ titleName }}" },\n  // Generator insertion point: required API coverage tags.',
      },
      () => writeGeneratorSuccessStatus("product-domain"),
    ],
  })
}
