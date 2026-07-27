import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import type { PlopTypes } from "@turbo/gen"

import type { GeneratorRegistry, RequiredModifyActionConfig } from "../registry.js"

export function registerRequiredModifyAction(plop: GeneratorRegistry): void {
  plop.setActionType("required-modify", (answers, rawConfig, plopApi) => {
    const config = readRequiredModifyConfig(rawConfig)
    const renderedPath = plopApi.renderString(config.path, answers)
    const absolutePath = path.resolve(plopApi.getDestBasePath(), renderedPath)
    const current = readFileSync(absolutePath, "utf8")

    if (!patternMatches(config.pattern, current)) {
      throw new Error(
        `Required generator insertion pattern ${String(config.pattern)} was not found in ${renderedPath}.`
      )
    }

    const replacement = plopApi.renderString(config.template, answers)
    const updated = current.replace(config.pattern, replacement)

    if (updated === current) {
      throw new Error(`Required generator modification did not change ${renderedPath}.`)
    }

    writeFileSync(absolutePath, updated)

    return renderedPath
  })
}

function readRequiredModifyConfig(
  config: PlopTypes.CustomActionConfig<string>
): RequiredModifyActionConfig {
  if (
    config.type !== "required-modify" ||
    typeof config.path !== "string" ||
    typeof config.template !== "string" ||
    (typeof config.pattern !== "string" && !(config.pattern instanceof RegExp))
  ) {
    throw new Error(
      "required-modify actions require a path, string or RegExp pattern, and inline template."
    )
  }

  return {
    ...config,
    path: config.path,
    pattern: config.pattern,
    template: config.template,
    type: config.type,
  }
}

function patternMatches(pattern: RegExp | string, value: string): boolean {
  if (typeof pattern === "string") {
    return value.includes(pattern)
  }

  return new RegExp(pattern.source, pattern.flags).test(value)
}
