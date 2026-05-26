import { Schema } from "effect"

export class ConnectorsInputError extends Schema.TaggedErrorClass<ConnectorsInputError>()(
  "ConnectorsInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly field: string; readonly message: string }) {
    super(args)
  }
}

export class ConnectorsRepositoryError extends Schema.TaggedErrorClass<ConnectorsRepositoryError>()(
  "ConnectorsRepositoryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Connectors repository operation failed: ${args.operation}.`,
    })
  }
}

export type ConnectorsServiceError = ConnectorsInputError | ConnectorsRepositoryError
