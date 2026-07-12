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

export class ExampleNotFoundError extends Schema.TaggedErrorClass<ExampleNotFoundError>()(
  "ExampleNotFoundError",
  {
    message: Schema.String,
    exampleName: Schema.String,
  }
) {
  constructor(args: { readonly exampleName: string }) {
    super({
      ...args,
      message: `Example ${args.exampleName} was not found.`,
    })
  }
}

export class ExampleExecutionError extends Schema.TaggedErrorClass<ExampleExecutionError>()(
  "ExampleExecutionError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    exampleName: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly exampleName: string }) {
    super({
      ...args,
      message: `Example ${args.exampleName} failed.`,
    })
  }
}

export class ResolvedExampleError extends Schema.TaggedErrorClass<ResolvedExampleError>()(
  "ResolvedExampleError",
  {
    resolvedExampleId: Schema.NullOr(Schema.String),
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly resolvedExampleId?: string | null; readonly reason: string }) {
    super({
      resolvedExampleId: args.resolvedExampleId ?? null,
      message: `Resolved example is invalid: ${args.reason}.`,
      reason: args.reason,
    })
  }
}

export class ExampleMaterializerTargetError extends Schema.TaggedErrorClass<ExampleMaterializerTargetError>()(
  "ExampleMaterializerTargetError",
  {
    code: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly code: string; readonly message: string }) {
    super(args)
  }
}

export class ExampleMaterializationProjectionError extends Schema.TaggedErrorClass<ExampleMaterializationProjectionError>()(
  "ExampleMaterializationProjectionError",
  {
    code: Schema.String,
    message: Schema.String,
    resourceKey: Schema.NullOr(Schema.String),
  }
) {
  constructor(args: {
    readonly code: string
    readonly message: string
    readonly resourceKey?: string | null
  }) {
    super({
      ...args,
      resourceKey: args.resourceKey ?? null,
    })
  }
}

export class ExampleCleanupInputError extends Schema.TaggedErrorClass<ExampleCleanupInputError>()(
  "ExampleCleanupInputError",
  {
    code: Schema.String,
    message: Schema.String,
    resourceKey: Schema.NullOr(Schema.String),
  }
) {
  constructor(args: {
    readonly code: string
    readonly message: string
    readonly resourceKey?: string | null
  }) {
    super({
      ...args,
      resourceKey: args.resourceKey ?? null,
    })
  }
}

export class ExampleCleanupResourceError extends Schema.TaggedErrorClass<ExampleCleanupResourceError>()(
  "ExampleCleanupResourceError",
  {
    cause: Schema.Defect,
    code: Schema.String,
    message: Schema.String,
    resourceKey: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly code: string
    readonly message: string
    readonly resourceKey: string
  }) {
    super(args)
  }
}

export type ExampleError =
  | ExampleCleanupInputError
  | ExampleCleanupResourceError
  | ExampleInputError
  | ExampleMaterializationProjectionError
  | ExampleMaterializerTargetError
  | ResolvedExampleError
  | ExampleExecutionError
  | ExampleNotFoundError
