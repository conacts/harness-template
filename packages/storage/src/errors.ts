import { Schema } from "effect"

export class StorageObjectInputError extends Schema.TaggedErrorClass<StorageObjectInputError>()(
  "StorageObjectInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {}

export class StorageObjectNotFoundError extends Schema.TaggedErrorClass<StorageObjectNotFoundError>()(
  "StorageObjectNotFoundError",
  {
    message: Schema.String,
    storageObjectId: Schema.String,
  }
) {
  constructor(args: { readonly storageObjectId: string }) {
    super({
      ...args,
      message: `Storage object ${args.storageObjectId} was not found.`,
    })
  }
}

export class StorageObjectRepositoryError extends Schema.TaggedErrorClass<StorageObjectRepositoryError>()(
  "StorageObjectRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Storage object repository operation failed: ${args.operation}.`,
    })
  }
}

export class StorageBlobKeyError extends Schema.TaggedErrorClass<StorageBlobKeyError>()(
  "StorageBlobKeyError",
  {
    field: Schema.String,
    message: Schema.String,
    objectKey: Schema.String,
  }
) {}

export class StorageBlobNotFoundError extends Schema.TaggedErrorClass<StorageBlobNotFoundError>()(
  "StorageBlobNotFoundError",
  {
    message: Schema.String,
    objectKey: Schema.String,
  }
) {
  constructor(args: { readonly objectKey: string }) {
    super({
      ...args,
      message: `Storage Blob object ${args.objectKey} was not found.`,
    })
  }
}

export class StorageProviderConfigurationError extends Schema.TaggedErrorClass<StorageProviderConfigurationError>()(
  "StorageProviderConfigurationError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.Literals(["resolveStorageBlobService"]),
    provider: Schema.Literals(["vercel_blob"]),
    retryable: Schema.Boolean,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Storage provider configuration failed: vercel_blob.resolveStorageBlobService.",
      operation: "resolveStorageBlobService",
      provider: "vercel_blob",
      retryable: false,
    })
  }
}

export class StorageProviderResolutionError extends Schema.TaggedErrorClass<StorageProviderResolutionError>()(
  "StorageProviderResolutionError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.Literals(["resolveStorageProviderService"]),
    retryable: Schema.Boolean,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Storage provider resolution failed: resolveStorageProviderService.",
      operation: "resolveStorageProviderService",
      retryable: false,
    })
  }
}

export class StorageBlobProviderError extends Schema.TaggedErrorClass<StorageBlobProviderError>()(
  "StorageBlobProviderError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    objectKey: Schema.String,
    operation: Schema.Literals([
      "uploadStorageObjectBlob",
      "deleteStorageObjectBlob",
      "readStorageObjectBlobText",
    ]),
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly objectKey: string
    readonly operation:
      | "uploadStorageObjectBlob"
      | "deleteStorageObjectBlob"
      | "readStorageObjectBlobText"
  }) {
    super({
      ...args,
      message: `Storage Blob provider operation failed: ${args.operation}.`,
    })
  }
}

export type StorageObjectError =
  | StorageObjectInputError
  | StorageObjectNotFoundError
  | StorageObjectRepositoryError

export type StorageBlobError =
  | StorageBlobKeyError
  | StorageBlobNotFoundError
  | StorageBlobProviderError
  | StorageProviderConfigurationError
  | StorageProviderResolutionError

export type StorageProviderError = StorageBlobError

export type StorageError = StorageBlobError | StorageObjectError
