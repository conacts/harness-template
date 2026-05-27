import { runExamplesMaterializeArtifactWorkflow } from "../commands.js"
import { type CommandRegistrationContext, writeResult } from "./shared.js"

export function registerExampleCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const examples = program
    .command("examples")
    .description("Materialize local/development example state.")

  examples
    .command("materialize-artifact-workflow")
    .description("Materialize the artifact-workflow example into the local database.")
    .option("--run-id <id>", "Stable run id suffix for created local resources.")
    .action(async (options: ExamplesMaterializeArtifactWorkflowCommandOptions) => {
      await writeResult(
        runExamplesMaterializeArtifactWorkflow({
          ...commandOptions,
          runId: options.runId,
        }),
        stdout
      )
    })
}

type ExamplesMaterializeArtifactWorkflowCommandOptions = {
  readonly runId?: string
}
