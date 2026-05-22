import {
  runWorkspaceCreate,
  runWorkspaceDelete,
  runWorkspaceGet,
  runWorkspaceList,
  runWorkspaceUpdate,
  type WorkspaceCreateOptions,
  type WorkspaceDeleteOptions,
  type WorkspaceGetOptions,
  type WorkspaceListOptions,
  type WorkspaceUpdateOptions,
} from "../commands.js"
import {
  addApiOptions,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerWorkspaceCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const workspaces = program
    .command("workspaces")
    .description("Smoke test app-owned workspace resources through the API.")

  addApiOptions(workspaces.command("list"))
    .description("List workspaces for the current API key organization.")
    .option("--organization-id <id>", "Organization id to list workspaces for.")
    .action(async (options: WorkspaceListCommandOptions) => {
      await writeResult(
        runWorkspaceList({
          ...resolveCommandOptions(commandOptions, program, options),
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(workspaces.command("create"))
    .description("Create a workspace through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--name <name>", "Workspace display name.")
    .requiredOption("--slug <slug>", "Workspace slug.")
    .option("--description <description>", "Workspace description.")
    .action(async (options: WorkspaceCreateCommandOptions) => {
      await writeResult(
        runWorkspaceCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          description: options.description,
          name: options.name,
          organizationId: options.organizationId,
          slug: options.slug,
        }),
        stdout
      )
    })

  addApiOptions(workspaces.command("get"))
    .description("Get a workspace by id through the API.")
    .requiredOption("--workspace-id <id>", "Workspace id.")
    .action(async (options: WorkspaceGetCommandOptions) => {
      await writeResult(
        runWorkspaceGet({
          ...resolveCommandOptions(commandOptions, program, options),
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(workspaces.command("update"))
    .description("Update a workspace through the API.")
    .requiredOption("--workspace-id <id>", "Workspace id.")
    .option("--name <name>", "Workspace display name.")
    .option("--slug <slug>", "Workspace slug.")
    .option("--description <description>", "Workspace description.")
    .option("--clear-description", "Set the workspace description to null.")
    .action(async (options: WorkspaceUpdateCommandOptions) => {
      await writeResult(
        runWorkspaceUpdate({
          ...resolveCommandOptions(commandOptions, program, options),
          clearDescription: options.clearDescription,
          description: options.description,
          name: options.name,
          workspaceId: options.workspaceId,
          slug: options.slug,
        }),
        stdout
      )
    })

  addApiOptions(workspaces.command("delete"))
    .description("Delete a workspace through the API.")
    .requiredOption("--workspace-id <id>", "Workspace id.")
    .action(async (options: WorkspaceDeleteCommandOptions) => {
      await writeResult(
        runWorkspaceDelete({
          ...resolveCommandOptions(commandOptions, program, options),
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })
}

type WorkspaceListCommandOptions = ApiOptionValues & Pick<WorkspaceListOptions, "organizationId">

type WorkspaceCreateCommandOptions = ApiOptionValues &
  Pick<WorkspaceCreateOptions, "description" | "name" | "organizationId" | "slug">

type WorkspaceGetCommandOptions = ApiOptionValues & Pick<WorkspaceGetOptions, "workspaceId">

type WorkspaceUpdateCommandOptions = ApiOptionValues &
  Pick<WorkspaceUpdateOptions, "clearDescription" | "description" | "name" | "workspaceId" | "slug">

type WorkspaceDeleteCommandOptions = ApiOptionValues & Pick<WorkspaceDeleteOptions, "workspaceId">
