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

        const name = answers.name
          .trim()
          .replace(/^name=/, "")
          .replace(/^@repo\//, "")
          .replace(/^packages\//, "")

        if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) {
          throw new Error(
            "Package name must start with a lowercase letter and use lowercase letters, numbers, and single dashes."
          )
        }

        answers.name = name
        answers.camelName = toCamelCase(name)
        answers.pascalName = toPascalCase(name)

        return `Configured @repo/${name}`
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
}
