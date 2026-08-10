import {
  runExamplesCleanupArtifactWorkflow,
  runExamplesCleanupReferenceOrganization,
  runExamplesMaterializeArtifactWorkflow,
  runExamplesMaterializeReferenceOrganization,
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

  examples
    .command("materialize-reference-organization")
    .description("Materialize browser-ready local reference organization credentials.")
    .option("--run-id <id>", "Stable run id suffix for created local resources.")
    .option(
      "--allow-local-password",
      "Explicitly allow the local-only password from the environment."
    )
    .option("--replace-existing", "Replace only deterministic resources owned by this run id.")
    .action(async (options: ExamplesMaterializeReferenceOrganizationCommandOptions) => {
      await writeResult(
        runExamplesMaterializeReferenceOrganization({
          ...commandOptions,
          allowLocalPassword: options.allowLocalPassword,
          replaceExisting: options.replaceExisting,
          runId: options.runId,
        }),
        stdout
      )
    })

  examples
    .command("cleanup-reference-organization")
    .description("Clean up a reference-organization materialization from its JSON receipt.")
    .requiredOption(
      "--receipt-json <json>",
      "Materializer receipt data emitted by materialize-reference-organization."
    )
    .action(async (options: ExamplesCleanupArtifactWorkflowCommandOptions) => {
      await writeResult(
        runExamplesCleanupReferenceOrganization({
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

type ExamplesMaterializeReferenceOrganizationCommandOptions = {
  readonly allowLocalPassword?: boolean
  readonly replaceExisting?: boolean
  readonly runId?: string
}

type ExamplesCleanupArtifactWorkflowCommandOptions = {
  readonly receiptJson: string
}
