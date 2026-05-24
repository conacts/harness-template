import { Schema } from "effect"

export class DemoDataInputError extends Schema.TaggedErrorClass<DemoDataInputError>()(
  "DemoDataInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly field: string; readonly message: string }) {
    super(args)
  }
}

export class DemoDataScenarioNotFoundError extends Schema.TaggedErrorClass<DemoDataScenarioNotFoundError>()(
  "DemoDataScenarioNotFoundError",
  {
    message: Schema.String,
    scenarioName: Schema.String,
  }
) {
  constructor(args: { readonly scenarioName: string }) {
    super({
      ...args,
      message: `Demo scenario ${args.scenarioName} was not found.`,
    })
  }
}

export class DemoDataScenarioExecutionError extends Schema.TaggedErrorClass<DemoDataScenarioExecutionError>()(
  "DemoDataScenarioExecutionError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    scenarioName: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly scenarioName: string }) {
    super({
      ...args,
      message: `Demo scenario ${args.scenarioName} failed.`,
    })
  }
}

export class DemoDataManifestError extends Schema.TaggedErrorClass<DemoDataManifestError>()(
  "DemoDataManifestError",
  {
    manifestId: Schema.NullOr(Schema.String),
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly manifestId?: string | null; readonly reason: string }) {
    super({
      manifestId: args.manifestId ?? null,
      message: `Demo scenario manifest is invalid: ${args.reason}.`,
      reason: args.reason,
    })
  }
}

export class DemoDataSeedEnvironmentError extends Schema.TaggedErrorClass<DemoDataSeedEnvironmentError>()(
  "DemoDataSeedEnvironmentError",
  {
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly reason: string }) {
    super({
      ...args,
      message: `Demo data seed is not allowed: ${args.reason}.`,
    })
  }
}

export class DemoDataSeedFileError extends Schema.TaggedErrorClass<DemoDataSeedFileError>()(
  "DemoDataSeedFileError",
  {
    cause: Schema.Unknown,
    filePath: Schema.String,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly filePath: string
    readonly operation: string
  }) {
    super({
      ...args,
      message: `${args.operation} failed for demo data seed file ${args.filePath}.`,
    })
  }
}

export type DemoDataError =
  | DemoDataInputError
  | DemoDataManifestError
  | DemoDataSeedEnvironmentError
  | DemoDataSeedFileError
  | DemoDataScenarioExecutionError
  | DemoDataScenarioNotFoundError
