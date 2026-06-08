import { assert, describe, it } from "@effect/vitest"
import {
  FilesError,
  type OperationOptions,
  type StoredFile,
  type UploadOptions,
  type UploadResult,
} from "files-sdk"
import { Effect } from "effect"

import {
  StorageBlobKeyError,
  StorageBlobNotFoundError,
  StorageBlobProviderError,
} from "../../errors.js"
import {
  createVercelBlobProvider,
  type CreateVercelBlobClientOptions,
  type StorageBlobBody,
  type VercelBlobClient,
} from "./blob.js"

describe("createVercelBlobProvider", () => {
  it.effect("uploads with deterministic Files SDK Vercel Blob options", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })

      const result = yield* service.uploadStorageObjectBlobEffect({
        body: "hello",
        cacheControlMaxAge: 60,
        contentType: "text/plain",
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
      })
      const createClientCall = getOnlyCreateClientCall(fakeBlob.createClientCalls)
      const uploadCall = getOnlyUploadCall(fakeBlob.uploadCalls)

      assert.strictEqual(result.pathname, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(createClientCall.access, "private")
      assert.strictEqual(createClientCall.addRandomSuffix, false)
      assert.strictEqual(createClientCall.allowOverwrite, false)
      assert.strictEqual(createClientCall.token, "vercel_blob_rw_test")
      assert.strictEqual(uploadCall.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(uploadCall.body, "hello")
      assert.strictEqual(uploadCall.options?.cacheControl, "public, max-age=60")
      assert.strictEqual(uploadCall.options?.contentType, "text/plain")
    })
  )

  it.effect("deletes by object key", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })

      yield* service.deleteStorageObjectBlobEffect({
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
      })
      const createClientCall = getOnlyCreateClientCall(fakeBlob.createClientCalls)
      const deleteCall = getOnlyDeleteCall(fakeBlob.deleteCalls)

      assert.strictEqual(createClientCall.access, "private")
      assert.strictEqual(createClientCall.token, "vercel_blob_rw_test")
      assert.strictEqual(deleteCall.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
    })
  )

  it.effect("uses preconfigured clients without resolving a Blob token", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        client: fakeBlob.client,
        getToken: () => {
          throw new Error("Token resolution should not run for injected clients.")
        },
      })

      const result = yield* service.uploadStorageObjectBlobEffect({
        body: "hello",
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
      })

      assert.strictEqual(result.pathname, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(fakeBlob.createClientCalls.length, 0)
      assert.strictEqual(fakeBlob.uploadCalls.length, 1)
    })
  )

  it.effect("reads text by object key", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory({
        textByObjectKey: new Map([["orgs/org_1/uploads/obj_1/file.txt", "hello\nworld"]]),
      })
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })

      const result = yield* service.readStorageObjectBlobTextEffect({
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
      })
      const createClientCall = getOnlyCreateClientCall(fakeBlob.createClientCalls)
      const downloadCall = getOnlyDownloadCall(fakeBlob.downloadCalls)

      assert.strictEqual(createClientCall.access, "private")
      assert.strictEqual(createClientCall.token, "vercel_blob_rw_test")
      assert.strictEqual(downloadCall.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(downloadCall.options?.as, "stream")
      assert.strictEqual(downloadCall.options?.useCache, false)
      assert.strictEqual(result.contentText, "hello\nworld")
      assert.strictEqual(result.contentType, "text/plain")
    })
  )

  it.effect("passes explicit Blob cache preferences when reading text", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory({
        textByObjectKey: new Map([["orgs/org_1/uploads/obj_1/file.txt", "hello"]]),
      })
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })

      yield* service.readStorageObjectBlobTextEffect({
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        useCache: true,
      })
      const downloadCall = getOnlyDownloadCall(fakeBlob.downloadCalls)

      assert.strictEqual(downloadCall.options?.useCache, true)
    })
  )

  it.effect("returns a typed error when Blob text is missing", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })

      const error = yield* Effect.flip(
        service.readStorageObjectBlobTextEffect({
          objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobNotFoundError)
    })
  )

  it.effect("returns a typed not-found error when Files SDK wraps adapter errors", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory({
        downloadError: new FilesError(
          "Provider",
          "Files SDK wrapped provider failure",
          new FilesError("NotFound", "Missing adapter object")
        ),
      })
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })

      const error = yield* Effect.flip(
        service.readStorageObjectBlobTextEffect({
          objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobNotFoundError)
    })
  )

  it.effect("rejects unsafe object keys before calling the provider", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })
      const error = yield* Effect.flip(
        service.uploadStorageObjectBlobEffect({
          body: "hello",
          objectKey: "/orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobKeyError)
      assert.strictEqual(fakeBlob.createClientCalls.length, 0)
      assert.strictEqual(fakeBlob.uploadCalls.length, 0)
    })
  )

  it.effect("rejects known bodies that exceed the maximum upload size before upload", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })
      const error = yield* Effect.flip(
        service.uploadStorageObjectBlobEffect({
          body: "hello",
          maximumSizeInBytes: 4,
          objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(fakeBlob.createClientCalls.length, 0)
      assert.strictEqual(fakeBlob.uploadCalls.length, 0)
    })
  )

  it.effect("rejects unknown-size bodies when a maximum upload size is required", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })
      const error = yield* Effect.flip(
        service.uploadStorageObjectBlobEffect({
          body: createTextStream("hello"),
          maximumSizeInBytes: 1024,
          objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(fakeBlob.createClientCalls.length, 0)
      assert.strictEqual(fakeBlob.uploadCalls.length, 0)
    })
  )

  it.effect("wraps provider failures as typed errors", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory({
        uploadError: new Error("provider unavailable"),
      })
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => "vercel_blob_rw_test",
      })
      const error = yield* Effect.flip(
        service.uploadStorageObjectBlobEffect({
          body: "hello",
          objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobProviderError)
      assert.strictEqual(error.operation, "uploadStorageObjectBlob")
      assert.strictEqual(error.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
    })
  )
})

type UploadCall = {
  readonly body: StorageBlobBody
  readonly objectKey: string
  readonly options?: UploadOptions
}

type DeleteCall = {
  readonly objectKey: string
  readonly options?: OperationOptions
}

type FakeDownloadOptions = NonNullable<Parameters<VercelBlobClient["download"]>[1]>

type DownloadCall = {
  readonly objectKey: string
  readonly options?: FakeDownloadOptions
}

type FakeStorageBlobClientFactory = {
  readonly client: VercelBlobClient
  readonly createClient: (options: CreateVercelBlobClientOptions) => VercelBlobClient
  readonly createClientCalls: CreateVercelBlobClientOptions[]
  readonly deleteCalls: DeleteCall[]
  readonly downloadCalls: DownloadCall[]
  readonly uploadCalls: UploadCall[]
}

function createFakeStorageBlobClientFactory(
  options: {
    readonly deleteError?: unknown
    readonly downloadError?: unknown
    readonly textByObjectKey?: ReadonlyMap<string, string>
    readonly uploadError?: unknown
  } = {}
): FakeStorageBlobClientFactory {
  const createClientCalls: CreateVercelBlobClientOptions[] = []
  const uploadCalls: UploadCall[] = []
  const deleteCalls: DeleteCall[] = []
  const downloadCalls: DownloadCall[] = []
  const client: VercelBlobClient = {
    delete: async (objectKey, deleteOptions) => {
      if (options.deleteError) {
        throw options.deleteError
      }

      deleteCalls.push({
        objectKey,
        options: deleteOptions,
      })
    },
    download: async (objectKey, downloadOptions) => {
      if (options.downloadError) {
        throw options.downloadError
      }

      downloadCalls.push({
        objectKey,
        options: downloadOptions,
      })

      const contentText = options.textByObjectKey?.get(objectKey)

      if (contentText === undefined) {
        throw new FilesError("NotFound", "Missing test object")
      }

      return createStoredFile(objectKey, contentText)
    },
    upload: async (objectKey, body, uploadOptions) => {
      if (options.uploadError) {
        throw options.uploadError
      }

      uploadCalls.push({
        body,
        objectKey,
        options: uploadOptions,
      })

      return createUploadResult(objectKey, uploadOptions)
    },
  }

  return {
    createClient: (createClientOptions) => {
      createClientCalls.push(createClientOptions)

      return client
    },
    client,
    createClientCalls,
    deleteCalls,
    downloadCalls,
    uploadCalls,
  }
}

function createUploadResult(objectKey: string, options: UploadOptions | undefined): UploadResult {
  return {
    contentType: options?.contentType ?? "application/octet-stream",
    etag: "etag_1",
    key: objectKey,
    lastModified: new Date("2026-05-20T00:00:00.000Z").getTime(),
    size: 5,
  }
}

function createStoredFile(objectKey: string, contentText: string): StoredFile {
  const bytes = new TextEncoder().encode(contentText)

  return {
    arrayBuffer: async () => copyBytesToArrayBuffer(bytes),
    blob: async () => new Blob([copyBytesToArrayBuffer(bytes)], { type: "text/plain" }),
    etag: "etag_1",
    key: objectKey,
    lastModified: new Date("2026-05-20T00:00:00.000Z").getTime(),
    name: objectKey.split("/").at(-1) ?? objectKey,
    size: bytes.byteLength,
    stream: () => createTextStream(contentText),
    text: async () => contentText,
    type: "text/plain",
  }
}

function copyBytesToArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)

  return buffer
}

function getOnlyCreateClientCall(
  calls: CreateVercelBlobClientOptions[]
): CreateVercelBlobClientOptions {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one create client call.")
  }

  return call
}

function getOnlyUploadCall(calls: UploadCall[]): UploadCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one upload call.")
  }

  return call
}

function getOnlyDownloadCall(calls: DownloadCall[]): DownloadCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one download call.")
  }

  return call
}

function getOnlyDeleteCall(calls: DeleteCall[]): DeleteCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one delete call.")
  }

  return call
}

function createTextStream(contentText: string): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(contentText))
      controller.close()
    },
  })
}
