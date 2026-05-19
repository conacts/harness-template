import type { PlopTypes } from "@turbo/gen"

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  plop.setGenerator("package", {
    description: "Generate a standards-ready @repo package",
    prompts: [
      {
        type: "input",
        name: "name",
        message:
          "What is the package name? You can omit the @repo/ or packages/ prefix.",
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

        if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
          throw new Error(
            "Package name must use lowercase letters, numbers, and dashes."
          )
        }

        answers.name = name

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
