import { Data } from "effect"

export class StorageObjectInputError extends Data.TaggedError("StorageObjectInputError")<{
  readonly field: string
  readonly message: string
}> {}

export class StorageObjectNotFoundError extends Data.TaggedError("StorageObjectNotFoundError")<{
  readonly message: string
  readonly storageObjectId: string
}> {
  constructor(args: { readonly storageObjectId: string }) {
    super({
      ...args,
      message: `Storage object ${args.storageObjectId} was not found.`,
    })
  }
}

export class StorageObjectRepositoryError extends Data.TaggedError("StorageObjectRepositoryError")<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Storage object repository operation failed: ${args.operation}.`,
    })
  }
}

export type StorageObjectError =
  | StorageObjectInputError
  | StorageObjectNotFoundError
  | StorageObjectRepositoryError
