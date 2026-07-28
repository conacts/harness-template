import {
  hasNamedGeneratorArguments,
  normalizeDashedName,
  normalizePackageKind,
  packageKindDescriptions,
  packageKindLabels,
  packageKinds,
  readStringAnswer,
  skipUnlessPackageKind,
  skipWhenPackageKind,
  toCamelCase,
  toPascalCase,
  toTitleCase,
  upsertKnipPackageWorkspace,
  writeGeneratorSuccessStatus,
} from "../kernel.js"
import type { GeneratorRegistry } from "../registry.js"

export function registerPackageGenerator(plop: GeneratorRegistry): void {
  plop.setGenerator("package", {
    description: "Generate a standards-ready @repo package",
    prompts: [
      {
        type: "input",
        name: "name",
        message: "What is the package name? You can omit the @repo/ or packages/ prefix.",
        when: () => !hasNamedGeneratorArguments(),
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
        when: () => !hasNamedGeneratorArguments(),
      },
    ],
    actions: [
      (answers) => {
        const rawName = readStringAnswer(answers, "name")

        if (rawName === undefined || rawName.length === 0) {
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
        path: "packages/{{ name }}/src/first-use.unit.test.ts",
        templateFile: "templates/package/src/first-use.unit.test.ts.hbs",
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
      () => writeGeneratorSuccessStatus("package"),
    ],
  })
}
