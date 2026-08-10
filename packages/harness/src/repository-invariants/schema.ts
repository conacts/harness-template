import { Schema } from "effect"

function literalValues<const Values extends readonly [string, ...string[]]>(
  ...values: Values
): Values {
  return values
}

export const repositoryDistributionRoles = literalValues(
  "kernel",
  "capability",
  "provider-adapter",
  "example",
  "pack",
  "full-reference"
)

export const repositoryImplementationKinds = literalValues(
  "application-shell",
  "configuration",
  "durable-primitive",
  "example-package",
  "provider-shell",
  "runtime-harness",
  "test-infrastructure",
  "tooling",
  "transport-adapter",
  "ui-library",
  "workflow-package"
)

export const repositoryInstallationStatuses = literalValues("core", "optional", "reference-only")
export const repositoryMaturities = literalValues(
  "starter",
  "usable",
  "durable",
  "production-shaped"
)
export const repositorySurfaceKinds = literalValues(
  "actions",
  "access",
  "audit",
  "transaction",
  "repository",
  "service",
  "api",
  "cli",
  "journey",
  "queue",
  "workflow",
  "tool",
  "env"
)

const repositoryDistributionRoleSchema = Schema.Literals(repositoryDistributionRoles)
const repositoryImplementationKindSchema = Schema.Literals(repositoryImplementationKinds)
const repositoryInstallationStatusSchema = Schema.Literals(repositoryInstallationStatuses)
const repositoryMaturitySchema = Schema.Literals(repositoryMaturities)
const repositorySurfaceKindSchema = Schema.Literals(repositorySurfaceKinds)

const repositoryPublicEntrypointPathSchema = Schema.String.check(
  Schema.isPattern(/^(?:\.|\.\/(?![^*]*\*[^*]*\*)[a-z0-9*][a-z0-9._/*-]*)$/)
)

export class RepositoryPublicEntrypointException extends Schema.Class<RepositoryPublicEntrypointException>(
  "RepositoryPublicEntrypointException"
)({
  dependency: Schema.String.check(Schema.isNonEmpty()),
  entrypoint: repositoryPublicEntrypointPathSchema,
  issue: Schema.String.check(Schema.isPattern(/^HAR-[1-9][0-9]*$/)),
  reason: Schema.String.check(Schema.isNonEmpty()),
}) {}

export class RepositoryPublicEntrypoints extends Schema.Class<RepositoryPublicEntrypoints>(
  "RepositoryPublicEntrypoints"
)({
  exceptions: Schema.optionalKey(Schema.Array(RepositoryPublicEntrypointException)),
  framework: Schema.optionalKey(Schema.Array(repositoryPublicEntrypointPathSchema)),
  providerDependencies: Schema.optionalKey(Schema.Array(Schema.String.check(Schema.isNonEmpty()))),
  runtimeAdapters: Schema.optionalKey(Schema.Array(repositoryPublicEntrypointPathSchema)),
  runtimeFree: Schema.Array(repositoryPublicEntrypointPathSchema),
}) {}

export class RepositoryRegistryClassification extends Schema.Class<RepositoryRegistryClassification>(
  "RepositoryRegistryClassification"
)({
  eligible: Schema.Boolean,
  itemName: Schema.optionalKey(Schema.String.check(Schema.isNonEmpty())),
}) {}

export class RepositoryRuntimeConstraints extends Schema.Class<RepositoryRuntimeConstraints>(
  "RepositoryRuntimeConstraints"
)({
  environments: Schema.optionalKey(Schema.Array(Schema.String.check(Schema.isNonEmpty()))),
  providers: Schema.optionalKey(Schema.Array(Schema.String.check(Schema.isNonEmpty()))),
}) {}

export class RepositoryClassificationException extends Schema.Class<RepositoryClassificationException>(
  "RepositoryClassificationException"
)({
  code: Schema.String.check(Schema.isNonEmpty()),
  reason: Schema.String.check(Schema.isNonEmpty()),
}) {}

export class ClassifiedRepositoryWorkspace extends Schema.Class<ClassifiedRepositoryWorkspace>(
  "ClassifiedRepositoryWorkspace"
)({
  classificationStatus: Schema.Literal("classified"),
  distributionRole: repositoryDistributionRoleSchema,
  exceptions: Schema.optionalKey(Schema.Array(RepositoryClassificationException)),
  implementationKind: repositoryImplementationKindSchema,
  installationStatus: repositoryInstallationStatusSchema,
  intentionallyAbsentSurfaces: Schema.optionalKey(Schema.Array(repositorySurfaceKindSchema)),
  maturity: repositoryMaturitySchema,
  publicEntrypoints: Schema.optionalKey(RepositoryPublicEntrypoints),
  registry: RepositoryRegistryClassification,
  requiredSurfaces: Schema.optionalKey(Schema.Array(repositorySurfaceKindSchema)),
  runtime: Schema.optionalKey(RepositoryRuntimeConstraints),
  workspace: Schema.String.check(Schema.isPattern(/^(apps|packages)\/[a-z0-9-]+$/)),
}) {}

export class ExcludedRepositoryWorkspace extends Schema.Class<ExcludedRepositoryWorkspace>(
  "ExcludedRepositoryWorkspace"
)({
  classificationStatus: Schema.Literal("excluded"),
  reason: Schema.String.check(Schema.isNonEmpty()),
  workspace: Schema.String.check(Schema.isPattern(/^(apps|packages)\/[a-z0-9-]+$/)),
}) {}

const repositoryWorkspaceClassificationSchema = Schema.Union([
  ClassifiedRepositoryWorkspace,
  ExcludedRepositoryWorkspace,
])

export class RepositoryClassificationDocument extends Schema.Class<RepositoryClassificationDocument>(
  "RepositoryClassificationDocument"
)({
  schemaVersion: Schema.Literal(1),
  workspaces: Schema.Array(repositoryWorkspaceClassificationSchema),
}) {}

export type RepositoryDistributionRole = Schema.Schema.Type<typeof repositoryDistributionRoleSchema>
export type RepositoryInstallationStatus = Schema.Schema.Type<
  typeof repositoryInstallationStatusSchema
>
export type RepositorySurfaceKind = Schema.Schema.Type<typeof repositorySurfaceKindSchema>
export type RepositoryWorkspaceClassification = Schema.Schema.Type<
  typeof repositoryWorkspaceClassificationSchema
>

export class RepositoryInvariantReportError extends Schema.TaggedErrorClass<RepositoryInvariantReportError>()(
  "RepositoryInvariantReportError",
  {
    cause: Schema.Defect,
    code: Schema.String,
    filePath: Schema.NullOr(Schema.String),
    message: Schema.String,
  }
) {
  constructor(args: {
    readonly cause?: unknown
    readonly code: string
    readonly filePath?: string | null
    readonly message: string
  }) {
    super({
      cause: args.cause ?? null,
      code: args.code,
      filePath: args.filePath ?? null,
      message: args.message,
    })
  }
}
