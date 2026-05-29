#!/usr/bin/env node

import { fileURLToPath } from "node:url"

import { Command } from "commander"

import { registerApiKeyCommands } from "./program/api-keys.js"
import { registerAgentCommands } from "./program/agents.js"
import { registerChatCommands } from "./program/chats.js"
import { registerConnectorCommands } from "./program/connectors.js"
import { registerDocumentCommands } from "./program/documents.js"
import { registerEvidenceCommands } from "./program/evidence.js"
import { registerExampleCommands } from "./program/examples.js"
import { registerExportCommands } from "./program/exports.js"
import { addApiOptions, type BaseCommandOptions, type WritableStream } from "./program/shared.js"
import { registerSystemCommands } from "./program/system.js"
import { registerWorkspaceCommands } from "./program/workspaces.js"

export function createProgram(
  options: {
    commandOptions?: BaseCommandOptions
    stderr?: WritableStream
    stdout?: WritableStream
  } = {}
): Command {
  const stdout = options.stdout ?? process.stdout
  const stderr = options.stderr ?? process.stderr
  const commandOptions = options.commandOptions ?? {}
  const program = new Command()

  program
    .name("harness-cli")
    .description("Agent-friendly smoke test CLI for the harness API.")
    .showHelpAfterError()
    .configureOutput({
      writeErr: (message) => stderr.write(message),
      writeOut: (message) => stdout.write(message),
    })

  addApiOptions(program)

  program.action(() => {
    program.outputHelp()
    process.exitCode = 0
  })

  const context = {
    commandOptions,
    program,
    stdout,
  }

  registerSystemCommands(context)
  registerWorkspaceCommands(context)
  registerDocumentCommands(context)
  registerConnectorCommands(context)
  registerEvidenceCommands(context)
  registerExportCommands(context)
  registerChatCommands(context)
  registerAgentCommands(context)
  registerExampleCommands(context)
  registerApiKeyCommands(context)

  return program
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await createProgram().parseAsync(process.argv)
}
