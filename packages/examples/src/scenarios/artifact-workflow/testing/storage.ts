import { Effect } from "effect"

import {
  createStorageService,
  StorageBlobNotFoundError,
  type StorageBlobBody,
  type StorageBlobService,
  type StorageProviderTextResult,
  type StorageProviderUploadResult,
  type StorageService,
} from "@repo/storage"

import { createSequenceIdFactory, sha256 } from "./utilities.js"

export function createArtifactWorkflowStorageService(runId: string): StorageService {
  const storageBlobService = createMemoryStorageBlobService()

  return createStorageService({
    createId: createSequenceIdFactory(`obj_examples_int_${runId}`),
    getBlobService: () => storageBlobService,
  })
}

export function createMemoryStorageBlobService(): StorageBlobService {
  const objects = new Map<string, { readonly contentText: string; readonly contentType: string }>()

  const uploadEffect: StorageBlobService["uploadStorageObjectBlobEffect"] = (input) =>
    Effect.gen(function* () {
      const contentText = yield* storageBlobBodyToTextEffect(input.body)

      objects.set(input.objectKey, {
        contentText,
        contentType: input.contentType ?? "application/octet-stream",
      })

      return createStorageUploadResult(input.objectKey, input.contentType)
    })
  const readEffect: StorageBlobService["readStorageObjectBlobTextEffect"] = (input) =>
    Effect.gen(function* () {
      const object = objects.get(input.objectKey)

      if (!object) {
        return yield* Effect.fail(
          new StorageBlobNotFoundError({
            objectKey: input.objectKey,
          })
        )
      }

      return createStorageTextResult(input.objectKey, object)
    })
  const deleteEffect: StorageBlobService["deleteStorageObjectBlobEffect"] = (input) =>
    Effect.sync(() => {
      objects.delete(input.objectKey)
    })

  return {
    deleteStorageObjectBlobEffect: deleteEffect,
    deleteStorageObjectEffect: deleteEffect,
    readStorageObjectBlobTextEffect: readEffect,
    readStorageObjectTextEffect: readEffect,
    uploadStorageObjectBlobEffect: uploadEffect,
    uploadStorageObjectEffect: uploadEffect,
  }
}

export const reserveAndUploadTextEffect = Effect.fn(
  "examples.local.reserveAndUploadArtifactWorkflowText"
)(function* (input: {
  readonly body: string
  readonly contentType: string
  readonly createdByUserId: string
  readonly originalFilename: string
  readonly organizationId: string
  readonly purpose: "document" | "export"
  readonly storageService: StorageService
}) {
  const checksumSha256 = sha256(input.body)
  const storageObject = yield* input.storageService.reserveStorageObjectEffect({
    byteSize: new TextEncoder().encode(input.body).byteLength,
    checksumSha256,
    contentType: input.contentType,
    createdByUserId: input.createdByUserId,
    originalFilename: input.originalFilename,
    owner: {
      organizationId: input.organizationId,
      type: "organization",
    },
    purpose: input.purpose,
    visibility: "private",
  })
  const uploaded = yield* input.storageService.uploadReservedStorageObjectEffect({
    body: input.body,
    checksumSha256,
    owner: {
      organizationId: input.organizationId,
      type: "organization",
    },
    storageObjectId: storageObject.id,
  })

  return uploaded.storageObject
})

function storageBlobBodyToTextEffect(body: StorageBlobBody): Effect.Effect<string> {
  if (typeof body === "string") {
    return Effect.succeed(body)
  }

  if (body instanceof Uint8Array) {
    return Effect.succeed(new TextDecoder().decode(body))
  }

  if (body instanceof ArrayBuffer) {
    return Effect.succeed(new TextDecoder().decode(body))
  }

  if (ArrayBuffer.isView(body)) {
    return Effect.succeed(
      new TextDecoder().decode(new Uint8Array(body.buffer, body.byteOffset, body.byteLength))
    )
  }

  if (body instanceof Blob) {
    return Effect.promise(() => body.text())
  }

  return Effect.promise(() => new Response(body).text())
}

function createStorageTextResult(
  objectKey: string,
  object: { readonly contentText: string; readonly contentType: string }
): StorageProviderTextResult {
  return {
    byteSize: new TextEncoder().encode(object.contentText).byteLength,
    contentText: object.contentText,
    contentType: object.contentType,
    etag: `etag_${objectKey}`,
  }
}

function createStorageUploadResult(
  objectKey: string,
  contentType = "application/octet-stream"
): StorageProviderUploadResult {
  return {
    contentDisposition: "inline",
    contentType,
    downloadUrl: `https://example.invalid/${objectKey}?download=1`,
    etag: `etag_${objectKey}`,
    pathname: objectKey,
    url: `https://example.invalid/${objectKey}`,
  }
}
