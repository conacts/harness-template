import type { Effect } from "effect"
import type { Body as FilesBody } from "files-sdk"

import type { StorageProviderError } from "../errors.js"

export type StorageProviderAccess = "private" | "public"
export type StorageProviderBody = FilesBody

export type StorageProviderUploadResult = {
  readonly contentDisposition: string
  readonly contentType: string
  readonly downloadUrl: string
  readonly etag: string
  readonly pathname: string
  readonly url: string
}

export type UploadStorageProviderObjectInput<
  Body,
  Token extends string = string,
  Access extends StorageProviderAccess = StorageProviderAccess,
> = {
  readonly abortSignal?: AbortSignal
  readonly access?: Access
  readonly body: Body
  readonly cacheControlMaxAge?: number
  readonly contentType?: string
  readonly maximumSizeInBytes?: number
  readonly multipart?: boolean
  readonly objectKey: string
  readonly token?: Token
}

export type DeleteStorageProviderObjectInput<Token extends string = string> = {
  readonly abortSignal?: AbortSignal
  readonly objectKey: string
  readonly token?: Token
}

export type ReadStorageProviderObjectTextInput<
  Token extends string = string,
  Access extends StorageProviderAccess = StorageProviderAccess,
> = {
  readonly abortSignal?: AbortSignal
  readonly access?: Access
  readonly objectKey: string
  readonly token?: Token
  readonly useCache?: boolean
}

export type StorageProviderTextResult = {
  readonly byteSize: number
  readonly contentText: string
  readonly contentType: string
  readonly etag: string
}

export type StorageProviderEffect<T> = Effect.Effect<T, StorageProviderError>

export type StorageProviderService<UploadInput, DeleteInput, ReadInput, UploadResult> = {
  readonly deleteStorageObjectEffect: (input: DeleteInput) => StorageProviderEffect<void>
  readonly readStorageObjectTextEffect: (
    input: ReadInput
  ) => StorageProviderEffect<StorageProviderTextResult>
  readonly uploadStorageObjectEffect: (input: UploadInput) => StorageProviderEffect<UploadResult>
}

export type StorageLifecycleProviderService = StorageProviderService<
  UploadStorageProviderObjectInput<StorageProviderBody>,
  DeleteStorageProviderObjectInput,
  ReadStorageProviderObjectTextInput,
  StorageProviderUploadResult
>
