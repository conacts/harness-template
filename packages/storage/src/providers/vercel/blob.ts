import {
  Files,
  FilesError,
  createStoredFile,
  type Body,
  type DownloadOptions,
  type OperationOptions,
  type StoredFile,
  type UploadOptions,
  type UploadResult,
} from "files-sdk"
import { vercelBlob } from "files-sdk/vercel-blob"
import type { GetBlobResult } from "@vercel/blob"
import { Effect } from "effect"

import {
  StorageBlobNotFoundError,
  StorageBlobProviderError,
  type StorageBlobError,
} from "../../errors.js"
import { getBlobReadWriteToken, type BlobReadWriteToken } from "../../env.js"
import { assertStorageProviderObjectKeyEffect } from "../object-key.js"
import type {
  DeleteStorageProviderObjectInput,
  ReadStorageProviderObjectTextInput,
  StorageProviderAccess,
  StorageProviderService,
  StorageProviderTextResult,
  StorageProviderUploadResult,
  UploadStorageProviderObjectInput,
} from "../types.js"

export type StorageBlobBody = Body

export type UploadStorageObjectBlobInput = UploadStorageProviderObjectInput<
  StorageBlobBody,
  BlobReadWriteToken,
  StorageProviderAccess
>

export type DeleteStorageObjectBlobInput = DeleteStorageProviderObjectInput<BlobReadWriteToken>

export type ReadStorageObjectBlobTextInput = ReadStorageProviderObjectTextInput<
  BlobReadWriteToken,
  StorageProviderAccess
>

type VercelBlobDownloadOptions = DownloadOptions & {
  readonly useCache?: boolean
}

export type VercelBlobClient = {
  readonly delete: (objectKey: string, options?: OperationOptions) => Promise<void>
  readonly download: (objectKey: string, options?: VercelBlobDownloadOptions) => Promise<StoredFile>
  readonly upload: (
    objectKey: string,
    body: StorageBlobBody,
    options?: UploadOptions
  ) => Promise<UploadResult>
}

export type StorageBlobClient = VercelBlobClient

export type StorageBlobServiceEffect<T> = Effect.Effect<T, StorageBlobError>

export type VercelBlobProvider = StorageProviderService<
  UploadStorageObjectBlobInput,
  DeleteStorageObjectBlobInput,
  ReadStorageObjectBlobTextInput,
  StorageProviderUploadResult
> & {
  readonly deleteStorageObjectBlobEffect: (
    input: DeleteStorageObjectBlobInput
  ) => StorageBlobServiceEffect<void>
  readonly readStorageObjectBlobTextEffect: (
    input: ReadStorageObjectBlobTextInput
  ) => StorageBlobServiceEffect<StorageProviderTextResult>
  readonly uploadStorageObjectBlobEffect: (
    input: UploadStorageObjectBlobInput
  ) => StorageBlobServiceEffect<StorageProviderUploadResult>
}

export type StorageBlobService = VercelBlobProvider

export type CreateVercelBlobProviderOptions = {
  readonly client?: VercelBlobClient
  readonly createClient?: (options: CreateVercelBlobClientOptions) => VercelBlobClient
  readonly getToken?: () => BlobReadWriteToken
}

export type CreateStorageBlobServiceOptions = CreateVercelBlobProviderOptions

export type CreateVercelBlobClientOptions = {
  readonly access?: StorageProviderAccess
  readonly addRandomSuffix?: false
  readonly allowOverwrite?: false
  readonly token?: BlobReadWriteToken
}

type StorageBlobOperation =
  | "uploadStorageObjectBlob"
  | "deleteStorageObjectBlob"
  | "readStorageObjectBlobText"

export function createVercelBlobClient(
  options: CreateVercelBlobClientOptions = {}
): VercelBlobClient {
  const access = options.access ?? "private"
  const adapter = vercelBlob({
    access,
    addRandomSuffix: options.addRandomSuffix ?? false,
    allowOverwrite: options.allowOverwrite ?? false,
    token: options.token,
  })
  const files = new Files({
    adapter,
  })

  return {
    delete: (objectKey, operationOptions) => files.delete(objectKey, operationOptions),
    download: (objectKey, downloadOptions) => {
      if (downloadOptions?.useCache === undefined) {
        return files.download(objectKey, downloadOptions)
      }

      // Files SDK does not expose Vercel Blob's private-read cache option yet.
      return downloadVercelBlobWithCacheOption({
        access,
        objectKey,
        options: downloadOptions,
        rawGet: adapter.raw.get,
        token: options.token,
      })
    },
    upload: (objectKey, body, uploadOptions) => files.upload(objectKey, body, uploadOptions),
  }
}

export function createVercelBlobProvider(
  options: CreateVercelBlobProviderOptions = {}
): VercelBlobProvider {
  const createClient = options.createClient ?? createVercelBlobClient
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

  const resolveClientEffect = Effect.fn("storage.provider.vercelBlob.resolveClient")(
    function* (input: {
      readonly access: StorageProviderAccess
      readonly objectKey: string
      readonly operation: StorageBlobOperation
      readonly token?: BlobReadWriteToken
    }) {
      if (options.client) {
        return options.client
      }

      const token = yield* resolveTokenEffect({
        objectKey: input.objectKey,
        operation: input.operation,
        token: input.token,
      })

      return yield* Effect.try({
        try: () =>
          createClient({
            access: input.access,
            addRandomSuffix: false,
            allowOverwrite: false,
            token,
          }),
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
    yield* assertStorageBlobMaximumSizeEffect({
      body: input.body,
      maximumSizeInBytes: input.maximumSizeInBytes,
      objectKey: input.objectKey,
      operation: "uploadStorageObjectBlob",
    })
    const access = input.access ?? "private"
    const client = yield* resolveClientEffect({
      access,
      objectKey: input.objectKey,
      operation: "uploadStorageObjectBlob",
      token: input.token,
    })

    const result = yield* Effect.tryPromise({
      try: () =>
        client.upload(input.objectKey, input.body, {
          cacheControl: createCacheControlHeader(input.cacheControlMaxAge),
          contentType: input.contentType,
          multipart: input.multipart,
          signal: input.abortSignal,
        }),
      catch: (cause) =>
        new StorageBlobProviderError({
          cause,
          objectKey: input.objectKey,
          operation: "uploadStorageObjectBlob",
        }),
    })

    return createStorageUploadResult(result)
  })

  const readStorageObjectBlobTextEffect = Effect.fn("storage.provider.vercelBlob.readText")(
    function* (input: ReadStorageObjectBlobTextInput) {
      yield* assertStorageProviderObjectKeyEffect(input.objectKey)
      const access = input.access ?? "private"
      const client = yield* resolveClientEffect({
        access,
        objectKey: input.objectKey,
        operation: "readStorageObjectBlobText",
        token: input.token,
      })
      const result = yield* Effect.tryPromise({
        try: () =>
          client.download(input.objectKey, {
            as: "stream",
            signal: input.abortSignal,
            useCache: input.useCache ?? false,
          }),
        catch: (cause) =>
          createStorageBlobProviderError({
            cause,
            objectKey: input.objectKey,
            operation: "readStorageObjectBlobText",
          }),
      })

      const contentText = yield* Effect.tryPromise({
        try: () => result.text(),
        catch: (cause) =>
          new StorageBlobProviderError({
            cause,
            objectKey: input.objectKey,
            operation: "readStorageObjectBlobText",
          }),
      })

      return {
        byteSize: result.size,
        contentText,
        contentType: result.type,
        etag: result.etag ?? createStorageBlobReferenceEtag(input.objectKey),
      } satisfies StorageProviderTextResult
    }
  )

  const deleteStorageObjectBlobEffect = Effect.fn("storage.provider.vercelBlob.delete")(function* (
    input: DeleteStorageObjectBlobInput
  ) {
    yield* assertStorageProviderObjectKeyEffect(input.objectKey)
    const client = yield* resolveClientEffect({
      access: "private",
      objectKey: input.objectKey,
      operation: "deleteStorageObjectBlob",
      token: input.token,
    })

    return yield* Effect.tryPromise({
      try: () =>
        client.delete(input.objectKey, {
          signal: input.abortSignal,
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
    readStorageObjectBlobTextEffect,
    readStorageObjectTextEffect: readStorageObjectBlobTextEffect,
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

const assertStorageBlobMaximumSizeEffect = Effect.fn(
  "storage.provider.vercelBlob.assertMaximumSize"
)(function* (input: {
  readonly body: StorageBlobBody
  readonly maximumSizeInBytes?: number
  readonly objectKey: string
  readonly operation: StorageBlobOperation
}) {
  if (input.maximumSizeInBytes === undefined) {
    return
  }

  const byteSize = getKnownStorageBlobBodyByteSize(input.body)

  if (byteSize === null) {
    return yield* Effect.fail(
      new StorageBlobProviderError({
        cause: new Error(
          "Storage provider body must have a known byte size when a maximum upload size is required."
        ),
        objectKey: input.objectKey,
        operation: input.operation,
      })
    )
  }

  if (byteSize <= input.maximumSizeInBytes) {
    return
  }

  return yield* Effect.fail(
    new StorageBlobProviderError({
      cause: new Error(
        `Storage provider body exceeds the maximum size of ${input.maximumSizeInBytes} bytes.`
      ),
      objectKey: input.objectKey,
      operation: input.operation,
    })
  )
})

function getKnownStorageBlobBodyByteSize(body: StorageBlobBody): number | null {
  if (typeof body === "string") {
    return new TextEncoder().encode(body).byteLength
  }

  if (body instanceof Uint8Array) {
    return body.byteLength
  }

  if (body instanceof ArrayBuffer) {
    return body.byteLength
  }

  if (ArrayBuffer.isView(body)) {
    return body.byteLength
  }

  if (body instanceof Blob) {
    return body.size
  }

  return null
}

function createCacheControlHeader(cacheControlMaxAge: number | undefined): string | undefined {
  if (cacheControlMaxAge === undefined) {
    return undefined
  }

  return `public, max-age=${cacheControlMaxAge}`
}

function createStorageUploadResult(result: UploadResult): StorageProviderUploadResult {
  const referenceUrl = createStorageBlobReferenceUrl(result.key)

  return {
    contentDisposition: "inline",
    contentType: result.contentType,
    downloadUrl: referenceUrl,
    etag: result.etag ?? createStorageBlobReferenceEtag(result.key),
    pathname: result.key,
    url: referenceUrl,
  }
}

function createStorageBlobReferenceUrl(objectKey: string): string {
  const encodedPath = objectKey.split("/").map(encodeURIComponent).join("/")

  return `vercel-blob:///${encodedPath}`
}

function createStorageBlobReferenceEtag(objectKey: string): string {
  return `vercel-blob-${objectKey}`
}

function createStorageBlobProviderError(input: {
  readonly cause: unknown
  readonly objectKey: string
  readonly operation: StorageBlobOperation
}): StorageBlobError {
  if (hasFilesErrorCode(input.cause, "NotFound")) {
    return new StorageBlobNotFoundError({
      objectKey: input.objectKey,
    })
  }

  return new StorageBlobProviderError({
    cause: input.cause,
    objectKey: input.objectKey,
    operation: input.operation,
  })
}

async function downloadVercelBlobWithCacheOption(input: {
  readonly access: StorageProviderAccess
  readonly objectKey: string
  readonly options: VercelBlobDownloadOptions
  readonly rawGet: (
    objectKey: string,
    options: {
      readonly abortSignal?: AbortSignal
      readonly access: StorageProviderAccess
      readonly token?: BlobReadWriteToken
      readonly useCache?: boolean
    }
  ) => Promise<GetBlobResult | null>
  readonly token?: BlobReadWriteToken
}): Promise<StoredFile> {
  const result = await input.rawGet(input.objectKey, {
    access: input.access,
    token: input.token,
    useCache: input.options.useCache,
    ...(input.options.signal ? { abortSignal: input.options.signal } : {}),
  })

  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new FilesError("NotFound", `Storage Blob object ${input.objectKey} was not found.`)
  }

  return createStoredFile(
    {
      etag: result.blob.etag,
      key: result.blob.pathname,
      lastModified: result.blob.uploadedAt.getTime(),
      size: result.blob.size,
      type: result.blob.contentType,
    },
    {
      factory: () => result.stream,
      kind: "stream",
    }
  )
}

function hasFilesErrorCode(cause: unknown, expectedCode: string): boolean {
  let current: unknown = cause

  for (let depth = 0; depth < 5; depth += 1) {
    if (getFilesErrorCode(current) === expectedCode) {
      return true
    }

    const nestedCause = getErrorCause(current)

    if (nestedCause === null) {
      return false
    }

    current = nestedCause
  }

  return false
}

function getFilesErrorCode(cause: unknown): string | null {
  if (cause instanceof FilesError) {
    return cause.code
  }

  if (typeof cause !== "object" || cause === null || !("code" in cause)) {
    return null
  }

  const code = cause.code

  if (typeof code !== "string") {
    return null
  }

  return code
}

function getErrorCause(cause: unknown): unknown | null {
  if (typeof cause !== "object" || cause === null || !("cause" in cause)) {
    return null
  }

  const nestedCause = cause.cause

  return nestedCause === undefined ? null : nestedCause
}
