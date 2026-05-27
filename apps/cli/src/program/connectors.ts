import {
  runConnectorArtifactFetch,
  runConnectorArtifactMaterialize,
  runConnectorConnectionCreate,
  runConnectorConnectionGet,
  runConnectorConnectionHealthCheck,
  runConnectorConnectionList,
  runConnectorExternalResourceList,
  runConnectorSyncStart,
  type ConnectorArtifactFetchOptions,
  type ConnectorArtifactMaterializeOptions,
  type ConnectorConnectionCreateOptions,
  type ConnectorConnectionGetOptions,
  type ConnectorConnectionHealthCheckOptions,
  type ConnectorConnectionListOptions,
  type ConnectorExternalResourceListOptions,
  type ConnectorSyncStartOptions,
} from "../commands.js"
import {
  addApiOptions,
  parseJson,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerConnectorCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const connectors = program
    .command("connectors")
    .description("Exercise connector ingestion routes through the API.")
  const connections = connectors.command("connections").description("Manage connector connections.")
  const sync = connectors.command("sync").description("Run connector sync jobs.")
  const resources = connectors.command("resources").description("Inspect connector resources.")
  const artifacts = connectors.command("artifacts").description("Fetch connector artifacts.")

  addApiOptions(connections.command("create"))
    .description("Create a connector connection through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--provider-id <id>", "Connector provider id.")
    .requiredOption("--display-name <name>", "Connection display name.")
    .requiredOption("--credential-ref-id <id>", "Stable credential reference id.")
    .requiredOption("--credential-ref-type <type>", "Stable credential reference type.")
    .option("--external-account-id <id>", "Provider account id.")
    .option("--metadata <json>", "Connection metadata JSON object.", parseJson)
    .action(async (options: ConnectorConnectionCreateCommandOptions) => {
      await writeResult(
        runConnectorConnectionCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          credentialRef: {
            id: options.credentialRefId,
            type: options.credentialRefType,
          },
          displayName: options.displayName,
          externalAccountId: options.externalAccountId,
          metadata: options.metadata as ConnectorJsonObject | undefined,
          organizationId: options.organizationId,
          providerId: options.providerId,
        }),
        stdout
      )
    })

  addApiOptions(connections.command("list"))
    .description("List connector connections through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--provider-id <id>", "Connector provider id.")
    .option("--status <status>", "Connection status.")
    .option("--limit <count>", "Maximum connections to return.", parsePositiveInteger)
    .action(async (options: ConnectorConnectionListCommandOptions) => {
      await writeResult(
        runConnectorConnectionList({
          ...resolveCommandOptions(commandOptions, program, options),
          limit: options.limit,
          organizationId: options.organizationId,
          providerId: options.providerId,
          status: options.status,
        }),
        stdout
      )
    })

  addApiOptions(connections.command("get"))
    .description("Get a connector connection through the API.")
    .requiredOption("--connection-id <id>", "Connector connection id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .action(async (options: ConnectorConnectionGetCommandOptions) => {
      await writeResult(
        runConnectorConnectionGet({
          ...resolveCommandOptions(commandOptions, program, options),
          connectionId: options.connectionId,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(connections.command("health-check"))
    .description("Run a provider-backed connection health check through the API.")
    .requiredOption("--connection-id <id>", "Connector connection id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .action(async (options: ConnectorConnectionHealthCheckCommandOptions) => {
      await writeResult(
        runConnectorConnectionHealthCheck({
          ...resolveCommandOptions(commandOptions, program, options),
          connectionId: options.connectionId,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(sync.command("start"))
    .description("Start a provider-backed connector sync through the API.")
    .requiredOption("--connection-id <id>", "Connector connection id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--mode <mode>", "Sync mode.")
    .option("--cursor-key <key>", "Cursor key.")
    .option("--metadata <json>", "Sync metadata JSON object.", parseJson)
    .action(async (options: ConnectorSyncStartCommandOptions) => {
      await writeResult(
        runConnectorSyncStart({
          ...resolveCommandOptions(commandOptions, program, options),
          connectionId: options.connectionId,
          cursorKey: options.cursorKey,
          metadata: options.metadata as ConnectorJsonObject | undefined,
          mode: options.mode,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(resources.command("list"))
    .description("List connector external resources through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--connection-id <id>", "Connector connection id.")
    .option("--provider-id <id>", "Connector provider id.")
    .option("--status <status>", "External resource status.")
    .option("--limit <count>", "Maximum resources to return.", parsePositiveInteger)
    .action(async (options: ConnectorExternalResourceListCommandOptions) => {
      await writeResult(
        runConnectorExternalResourceList({
          ...resolveCommandOptions(commandOptions, program, options),
          connectionId: options.connectionId,
          limit: options.limit,
          organizationId: options.organizationId,
          providerId: options.providerId,
          status: options.status,
        }),
        stdout
      )
    })

  addApiOptions(artifacts.command("fetch"))
    .description("Fetch a connector external artifact through the API.")
    .requiredOption("--external-resource-id <id>", "Connector external resource id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--kind <kind>", "Artifact kind.")
    .option("--sync-job-id <id>", "Connector sync job id.")
    .action(async (options: ConnectorArtifactFetchCommandOptions) => {
      await writeResult(
        runConnectorArtifactFetch({
          ...resolveCommandOptions(commandOptions, program, options),
          externalResourceId: options.externalResourceId,
          kind: options.kind,
          organizationId: options.organizationId,
          syncJobId: options.syncJobId,
        }),
        stdout
      )
    })

  addApiOptions(artifacts.command("materialize"))
    .description("Materialize a connector artifact into storage and a document version.")
    .requiredOption("--external-resource-id <id>", "Connector external resource id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--document-id <id>", "Target document id.")
    .option("--kind <kind>", "Artifact kind.")
    .option("--sync-job-id <id>", "Connector sync job id.")
    .action(async (options: ConnectorArtifactMaterializeCommandOptions) => {
      await writeResult(
        runConnectorArtifactMaterialize({
          ...resolveCommandOptions(commandOptions, program, options),
          documentId: options.documentId,
          externalResourceId: options.externalResourceId,
          kind: options.kind,
          organizationId: options.organizationId,
          syncJobId: options.syncJobId,
        }),
        stdout
      )
    })
}

type ConnectorJsonObject = Readonly<Record<string, unknown>>

type ConnectorConnectionCreateCommandOptions = ApiOptionValues &
  Pick<
    ConnectorConnectionCreateOptions,
    "displayName" | "externalAccountId" | "metadata" | "organizationId" | "providerId"
  > & {
    readonly credentialRefId: string
    readonly credentialRefType: ConnectorConnectionCreateOptions["credentialRef"]["type"]
  }

type ConnectorConnectionListCommandOptions = ApiOptionValues &
  Pick<ConnectorConnectionListOptions, "limit" | "organizationId" | "providerId" | "status">

type ConnectorConnectionGetCommandOptions = ApiOptionValues &
  Pick<ConnectorConnectionGetOptions, "connectionId" | "organizationId">

type ConnectorConnectionHealthCheckCommandOptions = ApiOptionValues &
  Pick<ConnectorConnectionHealthCheckOptions, "connectionId" | "organizationId">

type ConnectorSyncStartCommandOptions = ApiOptionValues &
  Pick<
    ConnectorSyncStartOptions,
    "connectionId" | "cursorKey" | "metadata" | "mode" | "organizationId"
  >

type ConnectorExternalResourceListCommandOptions = ApiOptionValues &
  Pick<
    ConnectorExternalResourceListOptions,
    "connectionId" | "limit" | "organizationId" | "providerId" | "status"
  >

type ConnectorArtifactFetchCommandOptions = ApiOptionValues &
  Pick<
    ConnectorArtifactFetchOptions,
    "externalResourceId" | "kind" | "organizationId" | "syncJobId"
  >

type ConnectorArtifactMaterializeCommandOptions = ApiOptionValues &
  Pick<
    ConnectorArtifactMaterializeOptions,
    "documentId" | "externalResourceId" | "kind" | "organizationId" | "syncJobId"
  >
