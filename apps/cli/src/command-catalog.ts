import { fileURLToPath } from "node:url"

import type { Command } from "commander"

import { createProgram } from "./create-program.js"

const productOwnerByRootCommand = {
  agents: "@repo/agents",
  chats: "@repo/chat",
  connectors: "@repo/connectors",
  documents: "@repo/documents",
  evidence: "@repo/evidence",
  exports: "@repo/exports",
  workspaces: "@repo/workspaces",
} as const

const systemCommands = new Set(["doctor", "health", "identity", "ready"])

type CliCommandScope = "auth-local" | "out-of-action-scope" | "product" | "system"

type ProductCliCommandOwner =
  (typeof productOwnerByRootCommand)[keyof typeof productOwnerByRootCommand]

export type CliCommandCatalogEntry =
  | {
      readonly command: string
      readonly owner: ProductCliCommandOwner
      readonly scope: "product"
    }
  | {
      readonly command: string
      readonly owner?: never
      readonly scope: Exclude<CliCommandScope, "product">
    }

export function collectCliCommandCatalog(program: Command): readonly CliCommandCatalogEntry[] {
  return collectLeafCommandPaths(program)
    .map(classifyCommand)
    .sort((left, right) => left.command.localeCompare(right.command))
}

if (
  process.argv[1] !== undefined &&
  process.argv[1].length > 0 &&
  fileURLToPath(import.meta.url) === process.argv[1]
) {
  process.stdout.write(
    `${JSON.stringify({ commands: collectCliCommandCatalog(createProgram()) })}\n`
  )
}

function collectLeafCommandPaths(command: Command, parentPath: readonly string[] = []): string[] {
  const paths: string[] = []

  for (const child of command.commands) {
    const path = [...parentPath, child.name()]

    if (child.commands.length === 0) {
      paths.push(path.join(" "))
      continue
    }

    paths.push(...collectLeafCommandPaths(child, path))
  }

  return paths
}

function classifyCommand(command: string): CliCommandCatalogEntry {
  const rootCommand = command.split(" ", 1)[0]

  if (rootCommand === undefined || rootCommand.length === 0) {
    throw new Error("Cannot classify an empty CLI command path.")
  }

  if (isProductRootCommand(rootCommand)) {
    return {
      command,
      owner: productOwnerByRootCommand[rootCommand],
      scope: "product",
    }
  }

  if (systemCommands.has(command)) {
    return { command, scope: "system" }
  }

  if (rootCommand === "api-keys") {
    return { command, scope: "auth-local" }
  }

  if (rootCommand === "examples") {
    return { command, scope: "out-of-action-scope" }
  }

  throw new Error(
    `Unclassified CLI command: ${command}. Classify its root command before publishing it.`
  )
}

function isProductRootCommand(command: string): command is keyof typeof productOwnerByRootCommand {
  return Object.hasOwn(productOwnerByRootCommand, command)
}
