import {
  del,
  put,
  type BlobAccessType,
  type DeleteCommandOptions,
  type PutBlobResult,
  type PutCommandOptions,
} from "@vercel/blob"
import { Effect } from "effect"

import { StorageBlobProviderError, type StorageBlobError } from "../../errors.js"
import { getBlobReadWriteToken, type BlobReadWriteToken } from "../../env.js"
import { assertStorageProviderObjectKeyEffect } from "../object-key.js"
import type {
  DeleteStorageProviderObjectInput,
  StorageProviderService,
  StorageProviderUploadResult,
  UploadStorageProviderObjectInput,
} from "../types.js"

export type StorageBlobBody = Parameters<typeof put>[1]

export type UploadStorageObjectBlobInput = UploadStorageProviderObjectInput<
  StorageBlobBody,
  BlobReadWriteToken,
  BlobAccessType
>

export type DeleteStorageObjectBlobInput = DeleteStorageProviderObjectInput<BlobReadWriteToken>

export type VercelBlobClient = {
  readonly delete: (objectKey: string, options: DeleteCommandOptions) => Promise<void>
  readonly put: (
    objectKey: string,
    body: StorageBlobBody,
    options: PutCommandOptions
  ) => Promise<PutBlobResult>
}

export type StorageBlobClient = VercelBlobClient

export type StorageBlobServiceEffect<T> = Effect.Effect<T, StorageBlobError>

export type VercelBlobProvider = StorageProviderService<
  UploadStorageObjectBlobInput,
  DeleteStorageObjectBlobInput,
  StorageProviderUploadResult
> & {
  readonly deleteStorageObjectBlobEffect: (
    input: DeleteStorageObjectBlobInput
  ) => StorageBlobServiceEffect<void>
  readonly uploadStorageObjectBlobEffect: (
    input: UploadStorageObjectBlobInput
  ) => StorageBlobServiceEffect<StorageProviderUploadResult>
}

export type StorageBlobService = VercelBlobProvider

export type CreateVercelBlobProviderOptions = {
  readonly client?: VercelBlobClient
  readonly getToken?: () => BlobReadWriteToken
}

export type CreateStorageBlobServiceOptions = CreateVercelBlobProviderOptions

type StorageBlobOperation = "uploadStorageObjectBlob" | "deleteStorageObjectBlob"

export function createVercelBlobClient(): VercelBlobClient {
  return {
    delete: (objectKey, options) => del(objectKey, options),
    put: (objectKey, body, options) => put(objectKey, body, options),
  }
}

export function createVercelBlobProvider(
  options: CreateVercelBlobProviderOptions = {}
): VercelBlobProvider {
  const client = options.client ?? createVercelBlobClient()
  const getToken = options.getToken ?? getBlobReadWriteToken

  const resolveTokenEffect = Effect.fn("storage.provider.vercelBlob.resolveToken")(
    function* (input: {
      readonly objectKey: string
      readonly operation: StorageBlobOperation
      readonly token?: BlobReadWriteToken
    }) {
      if (input.token) {
        return input.token
      }

      return yield* Effect.try({
        try: () => getToken(),
        catch: (cause) =>
          new StorageBlobProviderError({
            cause,
            objectKey: input.objectKey,
            operation: input.operation,
          }),
      })
    }
  )

  const uploadStorageObjectBlobEffect = Effect.fn("storage.provider.vercelBlob.upload")(function* (
    input: UploadStorageObjectBlobInput
  ) {
    yield* assertStorageProviderObjectKeyEffect(input.objectKey)
    const token = yield* resolveTokenEffect({
      objectKey: input.objectKey,
      operation: "uploadStorageObjectBlob",
      token: input.token,
    })

    return yield* Effect.tryPromise({
      try: () =>
        client.put(input.objectKey, input.body, {
          abortSignal: input.abortSignal,
          access: input.access ?? "private",
          addRandomSuffix: false,
          allowOverwrite: false,
          cacheControlMaxAge: input.cacheControlMaxAge,
          contentType: input.contentType,
          maximumSizeInBytes: input.maximumSizeInBytes,
          multipart: input.multipart,
          token,
        }),
      catch: (cause) =>
        new StorageBlobProviderError({
          cause,
          objectKey: input.objectKey,
          operation: "uploadStorageObjectBlob",
        }),
    })
  })

  const deleteStorageObjectBlobEffect = Effect.fn("storage.provider.vercelBlob.delete")(function* (
    input: DeleteStorageObjectBlobInput
  ) {
    yield* assertStorageProviderObjectKeyEffect(input.objectKey)
    const token = yield* resolveTokenEffect({
      objectKey: input.objectKey,
      operation: "deleteStorageObjectBlob",
      token: input.token,
    })

    return yield* Effect.tryPromise({
      try: () =>
        client.delete(input.objectKey, {
          abortSignal: input.abortSignal,
          token,
        }),
      catch: (cause) =>
        new StorageBlobProviderError({
          cause,
          objectKey: input.objectKey,
          operation: "deleteStorageObjectBlob",
        }),
    })
  })

  return {
    deleteStorageObjectEffect: deleteStorageObjectBlobEffect,
    deleteStorageObjectBlobEffect,
    uploadStorageObjectEffect: uploadStorageObjectBlobEffect,
    uploadStorageObjectBlobEffect,
  }
}

export function createStorageBlobService(
  options: CreateStorageBlobServiceOptions = {}
): StorageBlobService {
  return createVercelBlobProvider(options)
}

export const assertStorageObjectBlobKeyEffect = assertStorageProviderObjectKeyEffect
