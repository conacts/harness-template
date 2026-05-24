import { Schema } from "effect"

export class ExampleInputError extends Schema.TaggedErrorClass<ExampleInputError>()(
  "ExampleInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly field: string; readonly message: string }) {
    super(args)
  }
}

export class ExampleScenarioNotFoundError extends Schema.TaggedErrorClass<ExampleScenarioNotFoundError>()(
  "ExampleScenarioNotFoundError",
  {
    message: Schema.String,
    scenarioName: Schema.String,
  }
) {
  constructor(args: { readonly scenarioName: string }) {
    super({
      ...args,
      message: `Example scenario ${args.scenarioName} was not found.`,
    })
  }
}

export class ExampleScenarioExecutionError extends Schema.TaggedErrorClass<ExampleScenarioExecutionError>()(
  "ExampleScenarioExecutionError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    scenarioName: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly scenarioName: string }) {
    super({
      ...args,
      message: `Example scenario ${args.scenarioName} failed.`,
    })
  }
}

export class ExampleManifestError extends Schema.TaggedErrorClass<ExampleManifestError>()(
  "ExampleManifestError",
  {
    manifestId: Schema.NullOr(Schema.String),
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly manifestId?: string | null; readonly reason: string }) {
    super({
      manifestId: args.manifestId ?? null,
      message: `Example scenario manifest is invalid: ${args.reason}.`,
      reason: args.reason,
    })
  }
}

export class ExampleSeedEnvironmentError extends Schema.TaggedErrorClass<ExampleSeedEnvironmentError>()(
  "ExampleSeedEnvironmentError",
  {
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly reason: string }) {
    super({
      ...args,
      message: `Example seed is not allowed: ${args.reason}.`,
    })
  }
}

export class ExampleSeedFileError extends Schema.TaggedErrorClass<ExampleSeedFileError>()(
  "ExampleSeedFileError",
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
      message: `${args.operation} failed for example seed file ${args.filePath}.`,
    })
  }
}

export type ExampleError =
  | ExampleInputError
  | ExampleManifestError
  | ExampleSeedEnvironmentError
  | ExampleSeedFileError
  | ExampleScenarioExecutionError
  | ExampleScenarioNotFoundError
