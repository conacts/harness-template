import path from "node:path"
import process from "node:process"
import { pathToFileURL } from "node:url"

import {
  createChangePlan,
  executeChangeChecks,
  resolveRepositoryRoot,
} from "./change-plan-runtime.mjs"

/**
 * @param {readonly string[]} argv
 * @param {NodeJS.ProcessEnv} environment
 */
export function parseCliArguments(argv, environment = process.env) {
  const [candidateCommand, ...optionArguments] = argv
  const command = candidateCommand ?? "plan"

  if (command !== "plan" && command !== "check") {
    throw new Error(`Unknown change command "${command}". Use "plan" or "check".`)
  }

  /** @type {Map<"base" | "head", string>} */
  const values = new Map()
  for (let index = 0; index < optionArguments.length; index += 1) {
    const argument = optionArguments[index]
    if (!argument.startsWith("--")) {
      throw new Error(`Unexpected positional argument "${argument}".`)
    }

    const separatorIndex = argument.indexOf("=")
    const name = separatorIndex === -1 ? argument.slice(2) : argument.slice(2, separatorIndex)
    if (name !== "base" && name !== "head") {
      throw new Error(`Unknown option "--${name}". Use --base or --head.`)
    }

    let value
    if (separatorIndex !== -1) {
      value = argument.slice(separatorIndex + 1)
    } else {
      value = optionArguments[index + 1]
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`Option "--${name}" requires a Git ref.`)
      }
      index += 1
    }

    if (value.length === 0) {
      throw new Error(`Option "--${name}" requires a non-empty Git ref.`)
    }
    values.set(name, value)
  }

  return {
    command,
    baseRef: values.get("base") ?? environment.TURBO_SCM_BASE ?? "origin/main",
    headRef: values.get("head") ?? environment.TURBO_SCM_HEAD ?? "HEAD",
  }
}

function main() {
  try {
    const options = parseCliArguments(process.argv.slice(2))
    const repositoryRoot = resolveRepositoryRoot()
    if (options.command === "plan") {
      const plan = createChangePlan({ repositoryRoot, ...options })
      process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`)
      return
    }
    process.exitCode = executeChangeChecks({ repositoryRoot, ...options })
  } catch (error) {
    process.stderr.write(`change-plan: ${formatError(error)}\n`)
    process.exitCode = 1
  }
}

/** @param {unknown} error */
function formatError(error) {
  return error instanceof Error ? error.message : String(error)
}

const entryArgument = process.argv.at(1)
const entryPath =
  entryArgument === undefined ? undefined : pathToFileURL(path.resolve(entryArgument)).href
if (entryPath === import.meta.url) {
  main()
}
