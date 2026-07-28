import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import { splitNamedArgumentList } from "./src/arguments.js"
import { createGeneratorChildEnvironment } from "./src/env.js"

type GeneratorCommandContract = {
  readonly allowedArguments: readonly string[]
  readonly command: string
  readonly defaults: readonly string[]
  readonly description: string
  readonly name: string
  readonly optionalArguments: readonly string[]
  readonly requiredArguments: readonly string[]
}

type GeneratorStatus = {
  readonly generator: string
  readonly ok: true
}

const generatorCommandContracts: readonly GeneratorCommandContract[] = [
  {
    allowedArguments: ["kind", "name"],
    command: "package --args name=<package-name>",
    defaults: ["kind=durable-primitive"],
    description: "Create a reusable package boundary.",
    name: "package",
    optionalArguments: ["kind=<kind>"],
    requiredArguments: ["name"],
  },
  {
    allowedArguments: ["name"],
    command: "product-domain --args name=<domain-name>",
    defaults: [],
    description: "Create package, API, action, journey, audit, and docs rails.",
    name: "product-domain",
    optionalArguments: [],
    requiredArguments: ["name"],
  },
  {
    allowedArguments: ["name", "singular"],
    command: "api-module --args name=<plural-module-name>",
    defaults: ["singular is derived from name"],
    description: "Create and mount an app-owned API module.",
    name: "api-module",
    optionalArguments: ["singular=<resource-name>"],
    requiredArguments: ["name"],
  },
  {
    allowedArguments: ["name"],
    command: "workflow-module --args name=<workflow-name>",
    defaults: [],
    description: "Create and wire a workflow starter module.",
    name: "workflow-module",
    optionalArguments: [],
    requiredArguments: ["name"],
  },
  {
    allowedArguments: ["description", "fileName", "needsApproval", "packageName", "toolId"],
    command: "tool --args packageName=<owner>,toolId=<domain.tool-name>",
    defaults: [
      "fileName is derived from the final toolId segment",
      "description is a visible TODO",
      "needsApproval=false",
    ],
    description: "Create a product-owned AI SDK tool adapter.",
    name: "tool",
    optionalArguments: ["fileName=<file-name>", "description=<text>", "needsApproval=<boolean>"],
    requiredArguments: ["packageName", "toolId"],
  },
]

const repositoryRoot = path.resolve(import.meta.dirname, "../..")
const args = process.argv.slice(2)

if (!isTurboNativeCommand(args) && (args.includes("--help") || args.includes("-h"))) {
  process.stdout.write(renderHelp(readRequestedGenerator(args)))
} else {
  runGenerator()
}

function runGenerator(): void {
  const executableName = process.platform === "win32" ? "turbo.cmd" : "turbo"
  const turboExecutable = path.join(repositoryRoot, "node_modules", ".bin", executableName)

  if (!existsSync(turboExecutable)) {
    process.stderr.write(
      `Generator runtime is unavailable at ${turboExecutable}. Run pnpm install first.\n`
    )
    process.exitCode = 1
    return
  }

  const statusDirectory = mkdtempSync(path.join(os.tmpdir(), "harness-generator-"))
  const statusFile = path.join(statusDirectory, "status.json")
  const nativeCommand = isTurboNativeCommand(args)
  const { namedArguments, turboArgs } = nativeCommand
    ? { namedArguments: [], turboArgs: args }
    : splitNamedArguments(args)

  try {
    if (!nativeCommand && !validateNamedArguments(args, namedArguments)) {
      process.exitCode = 1
      return
    }

    const result = spawnSync(turboExecutable, ["gen", ...turboArgs], {
      cwd: repositoryRoot,
      env: createGeneratorChildEnvironment(statusFile, namedArguments),
      stdio: "inherit",
    })

    if (result.error) {
      process.stderr.write(`Generator process failed to start: ${result.error.message}\n`)
      process.exitCode = 1
      return
    }

    if (result.status !== 0) {
      process.exitCode = result.status ?? 1
      return
    }

    if (nativeCommand || args.includes("--version")) {
      return
    }

    const status = readGeneratorStatus(statusFile)
    const requestedGenerator = readRequestedGenerator(args)

    if (
      status?.ok !== true ||
      (requestedGenerator !== undefined &&
        requestedGenerator.length > 0 &&
        status.generator !== requestedGenerator)
    ) {
      process.stderr.write(
        "Generator did not complete every action. No success status was recorded.\n"
      )
      process.exitCode = 1
    }
  } finally {
    rmSync(statusDirectory, { force: true, recursive: true })
  }
}

function splitNamedArguments(commandArgs: readonly string[]): {
  readonly namedArguments: readonly string[]
  readonly turboArgs: readonly string[]
} {
  const namedArguments: string[] = []
  const turboArgs: string[] = []

  for (let index = 0; index < commandArgs.length; index += 1) {
    const arg = commandArgs[index]

    if (arg === undefined) {
      continue
    }

    if (arg === "--args") {
      for (let valueIndex = index + 1; valueIndex < commandArgs.length; valueIndex += 1) {
        const value = commandArgs[valueIndex]

        if (value === undefined) {
          break
        }

        if (value.startsWith("-") || !value.includes("=")) {
          index = valueIndex - 1
          break
        }

        namedArguments.push(...splitNamedArgumentList(value))
        index = valueIndex
      }

      continue
    }

    if (arg.startsWith("--args=")) {
      namedArguments.push(...splitNamedArgumentList(arg.slice("--args=".length)))
      continue
    }

    turboArgs.push(arg)
  }

  return {
    namedArguments,
    turboArgs,
  }
}

function readGeneratorStatus(statusFile: string): GeneratorStatus | undefined {
  if (!existsSync(statusFile)) {
    return undefined
  }

  try {
    const value: unknown = JSON.parse(readFileSync(statusFile, "utf8"))

    if (
      typeof value === "object" &&
      value !== null &&
      "generator" in value &&
      typeof value.generator === "string" &&
      "ok" in value &&
      value.ok === true
    ) {
      return {
        generator: value.generator,
        ok: true,
      }
    }
  } catch {
    return undefined
  }

  return undefined
}

function isTurboNativeCommand(commandArgs: readonly string[]): boolean {
  return commandArgs.some((arg) => arg === "workspace" || arg === "w")
}

function readRequestedGenerator(commandArgs: readonly string[]): string | undefined {
  const candidate = commandArgs.find((arg) => !arg.startsWith("-"))

  return generatorCommandContracts.some(({ name }) => name === candidate) ? candidate : undefined
}

function validateNamedArguments(
  commandArgs: readonly string[],
  namedArguments: readonly string[]
): boolean {
  const usesNamedArgumentFlag = commandArgs.some(
    (arg) => arg === "--args" || arg.startsWith("--args=")
  )

  if (!usesNamedArgumentFlag) {
    return true
  }

  const requestedGenerator = readRequestedGenerator(commandArgs)

  if (requestedGenerator === undefined || requestedGenerator.length === 0) {
    process.stderr.write(
      "Named arguments require one of the documented harness generators. Run pnpm gen --help.\n"
    )
    return false
  }

  const contract = generatorCommandContracts.find(({ name }) => name === requestedGenerator)

  if (!contract) {
    return false
  }

  const values = new Map<string, string>()

  for (const segment of namedArguments) {
    const [key, ...valueParts] = segment.split("=")
    const value = valueParts.join("=")

    if (key === undefined || key.length === 0 || valueParts.length === 0 || value.length === 0) {
      process.stderr.write(`Named generator argument must use key=value: ${segment}\n`)
      return false
    }

    if (!contract.allowedArguments.includes(key)) {
      process.stderr.write(
        `Unknown ${requestedGenerator} argument ${key}. Run pnpm gen ${requestedGenerator} --help.\n`
      )
      return false
    }

    if (values.has(key)) {
      process.stderr.write(`Named generator argument ${key} was supplied more than once.\n`)
      return false
    }

    values.set(key, value)
  }

  const missingArguments = contract.requiredArguments.filter((name) => !values.has(name))

  if (missingArguments.length > 0) {
    process.stderr.write(
      `Missing required ${requestedGenerator} argument${
        missingArguments.length === 1 ? "" : "s"
      }: ${missingArguments.join(", ")}.\n`
    )
    return false
  }

  return true
}

function renderHelp(generatorName?: string): string {
  const contracts =
    generatorName !== undefined && generatorName.length > 0
      ? generatorCommandContracts.filter(({ command }) => command.startsWith(`${generatorName} `))
      : generatorCommandContracts
  const lines = [
    "Harness generators",
    "",
    "Interactive:",
    "  pnpm gen",
    "",
    "Named-argument commands are non-interactive:",
  ]

  for (const contract of contracts) {
    lines.push(`  pnpm gen ${contract.command}`)
    lines.push(`    ${contract.description}`)

    for (const optionalArgument of contract.optionalArguments) {
      lines.push(`    Optional: ${optionalArgument}.`)
    }

    for (const defaultValue of contract.defaults) {
      lines.push(`    Default: ${defaultValue}.`)
    }
  }

  lines.push(
    "",
    "Use lowercase dashed names. A successful exit means every generator action completed;",
    "prompt, validation, collision, template, function-action, and modify-action failures",
    "return a nonzero exit status.",
    ""
  )

  return `${lines.join("\n")}\n`
}
