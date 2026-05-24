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

export type ExampleError =
  | ExampleInputError
  | ExampleManifestError
  | ExampleScenarioExecutionError
  | ExampleScenarioNotFoundError
