import {
  runExamplesCleanupArtifactWorkflow,
  runExamplesMaterializeArtifactWorkflow,
} from "../commands.js"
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

  examples
    .command("cleanup-artifact-workflow")
    .description("Clean up an artifact-workflow materialization from its JSON receipt.")
    .requiredOption(
      "--receipt-json <json>",
      "Materializer receipt data emitted by materialize-artifact-workflow."
    )
    .action(async (options: ExamplesCleanupArtifactWorkflowCommandOptions) => {
      await writeResult(
        runExamplesCleanupArtifactWorkflow({
          ...commandOptions,
          receiptJson: options.receiptJson,
        }),
        stdout
      )
    })
}

type ExamplesMaterializeArtifactWorkflowCommandOptions = {
  readonly runId?: string
}

type ExamplesCleanupArtifactWorkflowCommandOptions = {
  readonly receiptJson: string
}
