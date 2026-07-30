import { Effect } from "effect"

import { StorageBlobNotFoundError } from "../../errors.js"
import type {
  DeleteStorageObjectBlobInput,
  ReadStorageObjectBlobTextInput,
  StorageBlobBody,
  StorageBlobService,
  UploadStorageObjectBlobInput,
} from "../vercel/blob.js"
import type {
  StorageLifecycleProviderService,
  StorageProviderTextResult,
  StorageProviderUploadResult,
} from "../types.js"

type StoredBlob = {
  readonly bytes: Uint8Array
  readonly contentType: string
}

export function createInMemoryStorageBlobService(): StorageBlobService {
  const blobs = new Map<string, StoredBlob>()

  const uploadStorageObjectBlobEffect: StorageBlobService["uploadStorageObjectBlobEffect"] = (
    input
  ) =>
    Effect.gen(function* () {
      const bytes = yield* storageBlobBodyToBytesEffect(input.body)
      const contentType = input.contentType ?? "application/octet-stream"

      blobs.set(input.objectKey, {
        bytes,
        contentType,
      })

      return createStorageUploadResult(input, contentType)
    })

  const readStorageObjectBlobTextEffect: StorageBlobService["readStorageObjectBlobTextEffect"] = (
    input
  ) =>
    Effect.gen(function* () {
      const blob = blobs.get(input.objectKey)

      if (!blob) {
        return yield* Effect.fail(
          new StorageBlobNotFoundError({
            objectKey: input.objectKey,
          })
        )
      }

      return createStorageTextResult(input, blob)
    })

  const deleteStorageObjectBlobEffect: StorageBlobService["deleteStorageObjectBlobEffect"] = (
    input
  ) =>
    Effect.sync(() => {
      blobs.delete(input.objectKey)
    })
  const uploadStorageObjectEffect: StorageLifecycleProviderService["uploadStorageObjectEffect"] = (
    input
  ) => uploadStorageObjectBlobEffect(input as UploadStorageObjectBlobInput)
  const readStorageObjectTextEffect: StorageLifecycleProviderService["readStorageObjectTextEffect"] =
    (input) => readStorageObjectBlobTextEffect(input as ReadStorageObjectBlobTextInput)
  const deleteStorageObjectEffect: StorageLifecycleProviderService["deleteStorageObjectEffect"] = (
    input
  ) => deleteStorageObjectBlobEffect(input as DeleteStorageObjectBlobInput)

  return {
    deleteStorageObjectBlobEffect,
    deleteStorageObjectEffect,
    readStorageObjectBlobTextEffect,
    readStorageObjectTextEffect,
    uploadStorageObjectBlobEffect,
    uploadStorageObjectEffect,
  }
}

function storageBlobBodyToBytesEffect(body: StorageBlobBody): Effect.Effect<Uint8Array> {
  if (typeof body === "string") {
    return Effect.succeed(new TextEncoder().encode(body))
  }

  if (body instanceof Uint8Array) {
    return Effect.succeed(body)
  }

  if (body instanceof ArrayBuffer) {
    return Effect.succeed(new Uint8Array(body))
  }

  if (ArrayBuffer.isView(body)) {
    return Effect.succeed(new Uint8Array(body.buffer, body.byteOffset, body.byteLength))
  }

  if (body instanceof Blob) {
    return Effect.promise(async () => new Uint8Array(await body.arrayBuffer()))
  }

  if (body instanceof ReadableStream) {
    return readStreamBytesEffect(body)
  }

  return Effect.succeed(new TextEncoder().encode(String(body)))
}

function readStreamBytesEffect(stream: ReadableStream<Uint8Array>): Effect.Effect<Uint8Array> {
  return Effect.promise(async () => {
    const reader = stream.getReader()
    const chunks: Uint8Array[] = []
    let byteLength = 0

    for (;;) {
      const result = await reader.read()

      if (result.done) {
        break
      }

      chunks.push(result.value)
      byteLength += result.value.byteLength
    }

    const bytes = new Uint8Array(byteLength)
    let offset = 0

    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }

    return bytes
  })
}

function createStorageTextResult(
  input: ReadStorageObjectBlobTextInput,
  blob: StoredBlob
): StorageProviderTextResult {
  return {
    byteSize: blob.bytes.byteLength,
    contentText: new TextDecoder().decode(blob.bytes),
    contentType: blob.contentType,
    etag: `memory-${input.objectKey}`,
  }
}

function createStorageUploadResult(
  input: UploadStorageObjectBlobInput,
  contentType: string
): StorageProviderUploadResult {
  return {
    contentDisposition: "inline",
    contentType,
    downloadUrl: `memory://${input.objectKey}?download=1`,
    etag: `memory-${input.objectKey}`,
    pathname: input.objectKey,
    url: `memory://${input.objectKey}`,
  }
}
