import {
  del,
  put,
  type BlobAccessType,
  type DeleteCommandOptions,
  type PutBlobResult,
  type PutCommandOptions,
} from "@vercel/blob"
import { Effect } from "effect"

import { StorageBlobKeyError, StorageBlobProviderError, type StorageBlobError } from "./errors.js"
import { getBlobReadWriteToken, type BlobReadWriteToken } from "./env.js"

export type StorageBlobBody = Parameters<typeof put>[1]

export type UploadStorageObjectBlobInput = {
  readonly abortSignal?: AbortSignal
  readonly access?: BlobAccessType
  readonly body: StorageBlobBody
  readonly cacheControlMaxAge?: number
  readonly contentType?: string
  readonly maximumSizeInBytes?: number
  readonly multipart?: boolean
  readonly objectKey: string
  readonly token?: BlobReadWriteToken
}

export type DeleteStorageObjectBlobInput = {
  readonly abortSignal?: AbortSignal
  readonly objectKey: string
  readonly token?: BlobReadWriteToken
}

export type StorageBlobClient = {
  readonly delete: (objectKey: string, options: DeleteCommandOptions) => Promise<void>
  readonly put: (
    objectKey: string,
    body: StorageBlobBody,
    options: PutCommandOptions
  ) => Promise<PutBlobResult>
}

export type StorageBlobServiceEffect<T> = Effect.Effect<T, StorageBlobError>

export type StorageBlobService = {
  readonly deleteStorageObjectBlobEffect: (
    input: DeleteStorageObjectBlobInput
  ) => StorageBlobServiceEffect<void>
  readonly uploadStorageObjectBlobEffect: (
    input: UploadStorageObjectBlobInput
  ) => StorageBlobServiceEffect<PutBlobResult>
}

export type CreateStorageBlobServiceOptions = {
  readonly client?: StorageBlobClient
  readonly getToken?: () => BlobReadWriteToken
}

type StorageBlobOperation = "uploadStorageObjectBlob" | "deleteStorageObjectBlob"

export function createVercelBlobClient(): StorageBlobClient {
  return {
    delete: (objectKey, options) => del(objectKey, options),
    put: (objectKey, body, options) => put(objectKey, body, options),
  }
}

export function createStorageBlobService(
  options: CreateStorageBlobServiceOptions = {}
): StorageBlobService {
  const client = options.client ?? createVercelBlobClient()
  const getToken = options.getToken ?? getBlobReadWriteToken

  const resolveTokenEffect = Effect.fn("storage.blob.resolveToken")(function* (input: {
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
  })

  const uploadStorageObjectBlobEffect = Effect.fn("storage.blob.upload")(function* (
    input: UploadStorageObjectBlobInput
  ) {
    yield* assertStorageObjectBlobKeyEffect(input.objectKey)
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

  const deleteStorageObjectBlobEffect = Effect.fn("storage.blob.delete")(function* (
    input: DeleteStorageObjectBlobInput
  ) {
    yield* assertStorageObjectBlobKeyEffect(input.objectKey)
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
    deleteStorageObjectBlobEffect,
    uploadStorageObjectBlobEffect,
  }
}

export const assertStorageObjectBlobKeyEffect = Effect.fn("storage.blob.assertObjectKey")(
  function* (objectKey: string) {
    if (!objectKey.trim()) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage Blob operations require a non-empty object key.",
          objectKey,
        })
      )
    }

    if (objectKey !== objectKey.trim()) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage Blob object keys cannot start or end with whitespace.",
          objectKey,
        })
      )
    }

    if (objectKey.startsWith("/") || objectKey.endsWith("/")) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage Blob object keys cannot start or end with a slash.",
          objectKey,
        })
      )
    }

    if (objectKey.includes("\\") || objectKey.includes("//")) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage Blob object keys must use normalized forward-slash paths.",
          objectKey,
        })
      )
    }

    if (objectKey.split("/").includes("..")) {
      return yield* Effect.fail(
        new StorageBlobKeyError({
          field: "objectKey",
          message: "Storage Blob object keys cannot contain parent-directory segments.",
          objectKey,
        })
      )
    }
  }
)
