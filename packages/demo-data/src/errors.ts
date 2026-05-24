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

export type DemoDataError =
  | DemoDataInputError
  | DemoDataManifestError
  | DemoDataScenarioExecutionError
  | DemoDataScenarioNotFoundError
