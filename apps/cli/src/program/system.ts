import { runDoctor, runHealth, runIdentity, runReady } from "../commands.js"
import {
  addApiOptions,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerSystemCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context

  addApiOptions(program.command("health"))
    .description("Check whether the API process is running.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(runHealth(resolveCommandOptions(commandOptions, program, options)), stdout)
    })

  addApiOptions(program.command("ready"))
    .description("Check whether the API dependencies are ready.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(runReady(resolveCommandOptions(commandOptions, program, options)), stdout)
    })

  addApiOptions(program.command("identity"))
    .description("Describe the Better Auth-backed identity boundary.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(
        runIdentity(resolveCommandOptions(commandOptions, program, options)),
        stdout
      )
    })

  addApiOptions(program.command("doctor"))
    .description("Run harness and API smoke diagnostics.")
    .action(async (options: ApiOptionValues) => {
      await writeResult(runDoctor(resolveCommandOptions(commandOptions, program, options)), stdout)
    })
}
