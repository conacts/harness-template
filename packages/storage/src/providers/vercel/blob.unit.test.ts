import { assert, describe, it } from "@effect/vitest"
import { FilesError, type OperationOptions, type StoredFile, type UploadResult } from "files-sdk"
import { Effect } from "effect"
import { vi } from "vitest"

import {
  StorageBlobKeyError,
  StorageBlobNotFoundError,
  StorageBlobProviderError,
  StorageProviderConfigurationError,
} from "../../errors.js"
import {
  createVercelBlobClient,
  createVercelBlobProvider,
  type CreateVercelBlobClientOptions,
  type StorageBlobBody,
  type VercelBlobClient,
} from "./blob.js"

type VercelBlobMockPutCall = {
  readonly body: unknown
  readonly objectKey: string
  readonly options: Record<string, unknown>
}

type VercelBlobMockGetCall = {
  readonly objectKey: string
  readonly options: Record<string, unknown>
}

type VercelBlobMockHeadCall = {
  readonly objectKey: string
  readonly options?: Record<string, unknown>
}

type VercelBlobMock = {
  readonly createCalls: unknown[]
  readonly getCalls: VercelBlobMockGetCall[]
  readonly headCalls: VercelBlobMockHeadCall[]
  readonly putCalls: VercelBlobMockPutCall[]
}

const vercelBlobMock = vi.hoisted<VercelBlobMock>(() => ({
  createCalls: [],
  getCalls: [],
  headCalls: [],
  putCalls: [],
}))

vi.mock("files-sdk/vercel-blob", () => ({
  vercelBlob: (config: unknown) => {
    vercelBlobMock.createCalls.push(config)

    return {
      async delete() {},
      async download() {
        throw new Error("Missing test object")
      },
      name: "vercel-blob",
      raw: {
        async get(objectKey: string, options: Record<string, unknown>) {
          vercelBlobMock.getCalls.push({ objectKey, options })

          return null
        },
        async head(objectKey: string, options?: Record<string, unknown>) {
          vercelBlobMock.headCalls.push({ objectKey, options })

          return {
            cacheControl: "public, max-age=60",
            contentDisposition: "inline",
            contentType: "text/plain",
            downloadUrl: `https://blob.example/${objectKey}?download=1`,
            etag: "etag_1",
            pathname: objectKey,
            size: 5,
            uploadedAt: new Date("2026-05-20T00:00:00.000Z"),
            url: `https://blob.example/${objectKey}`,
          }
        },
        async put(objectKey: string, body: unknown, options: Record<string, unknown>) {
          vercelBlobMock.putCalls.push({
            body,
            objectKey,
            options,
          })

          return {
            contentDisposition: "inline",
            contentType:
              typeof options.contentType === "string"
                ? options.contentType
                : "application/octet-stream",
            downloadUrl: `https://blob.example/${objectKey}?download=1`,
            etag: "etag_raw",
            pathname: objectKey,
            url: `https://blob.example/${objectKey}`,
          }
        },
      },
      reportsUploadProgress: true,
      supportsCacheControl: true,
      async upload(key: string, body: StorageBlobBody, options?: FakeUploadOptions) {
        return {
          contentType: options?.contentType ?? "application/octet-stream",
          etag: "etag_1",
          key,
          lastModified: new Date("2026-05-20T00:00:00.000Z").getTime(),
          size: typeof body === "string" ? new TextEncoder().encode(body).byteLength : 5,
        }
      },
    }
  },
}))

describe("createVercelBlobClient", () => {
  it("routes multipart uploads through raw Vercel Blob put options", async () => {
    resetVercelBlobMock()
    const client = createVercelBlobClient({
      access: "private",
      token: "vercel_blob_rw_test",
    })

    const result = await client.upload("orgs/org_1/uploads/obj_1/file.txt", "hello", {
      cacheControl: "public, max-age=60",
      contentType: "text/plain",
      maximumSizeInBytes: 5,
      multipart: true,
    })
    const putCall = getOnlyRawPutCall(vercelBlobMock.putCalls)

    assert.strictEqual(putCall.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
    assert.strictEqual(putCall.body, "hello")
    assert.strictEqual(putCall.options.access, "private")
    assert.strictEqual(putCall.options.addRandomSuffix, false)
    assert.strictEqual(putCall.options.allowOverwrite, false)
    assert.strictEqual(putCall.options.cacheControlMaxAge, 60)
    assert.strictEqual(putCall.options.contentType, "text/plain")
    assert.strictEqual(putCall.options.maximumSizeInBytes, 5)
    assert.strictEqual(putCall.options.multipart, true)
    assert.strictEqual(putCall.options.token, "vercel_blob_rw_test")
    assert.strictEqual(result.key, "orgs/org_1/uploads/obj_1/file.txt")
    assert.strictEqual(result.size, 5)
  })

  it("rejects multipart tuning when raw Vercel Blob uploads cannot honor it", async () => {
    resetVercelBlobMock()
    const client = createVercelBlobClient({
      access: "private",
      token: "vercel_blob_rw_test",
    })

    const error = await getRejectedError(() =>
      client.upload("orgs/org_1/uploads/obj_1/file.txt", "hello", {
        multipart: {
          concurrency: 4,
          partSize: 5 * 1024 * 1024,
        },
      })
    )

    assert.instanceOf(error, FilesError)
    assert.match(String(error), /multipart tuning/u)
    assert.strictEqual(vercelBlobMock.putCalls.length, 0)
  })

  it("keeps explicit non-multipart uploads on the Files SDK path", async () => {
    resetVercelBlobMock()
    const client = createVercelBlobClient({
      access: "private",
      token: "vercel_blob_rw_test",
    })

    const result = await client.upload("orgs/org_1/uploads/obj_1/file.txt", "hello", {
      multipart: false,
    })

    assert.strictEqual(result.key, "orgs/org_1/uploads/obj_1/file.txt")
    assert.strictEqual(vercelBlobMock.putCalls.length, 0)
  })

  it("rejects cache reads that would silently ignore Files SDK download options", async () => {
    resetVercelBlobMock()
    const client = createVercelBlobClient({
      access: "private",
      token: "vercel_blob_rw_test",
    })

    const error = await getRejectedError(() =>
      client.download("orgs/org_1/uploads/obj_1/file.txt", {
        range: {
          end: 1,
          start: 0,
        },
        useCache: false,
      })
    )

    assert.instanceOf(error, FilesError)
    assert.match(String(error), /range downloads/u)
    assert.strictEqual(vercelBlobMock.getCalls.length, 0)
  })
})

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
      assert.strictEqual(uploadCall.options?.maximumSizeInBytes, undefined)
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

  it.effect("prefers explicit operation tokens over the environment fallback", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory({
        textByObjectKey: new Map([["orgs/org_1/uploads/obj_1/file.txt", "hello"]]),
      })
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => {
          throw new Error("Environment token resolution should not run.")
        },
      })
      const objectKey = "orgs/org_1/uploads/obj_1/file.txt"

      yield* service.uploadStorageObjectBlobEffect({
        body: "hello",
        objectKey,
        token: "vercel_blob_rw_operation",
      })
      yield* service.readStorageObjectBlobTextEffect({
        objectKey,
        token: "vercel_blob_rw_operation",
      })
      yield* service.deleteStorageObjectBlobEffect({
        objectKey,
        token: "vercel_blob_rw_operation",
      })

      assert.deepStrictEqual(
        fakeBlob.createClientCalls.map((call) => call.token),
        ["vercel_blob_rw_operation", "vercel_blob_rw_operation", "vercel_blob_rw_operation"]
      )
    })
  )

  it.effect("classifies a failed environment fallback as provider configuration", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClientFactory()
      const service = createVercelBlobProvider({
        createClient: fakeBlob.createClient,
        getToken: () => {
          throw new Error("BLOB_READ_WRITE_TOKEN is required for storage writes.")
        },
      })

      const error = yield* Effect.flip(
        service.readStorageObjectBlobTextEffect({
          objectKey: "orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageProviderConfigurationError)
      assert.strictEqual(error.operation, "resolveStorageBlobService")
      assert.strictEqual(error.provider, "vercel_blob")
      assert.isFalse(error.retryable)
      assert.strictEqual(fakeBlob.createClientCalls.length, 0)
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
      assert.strictEqual(downloadCall.options?.as, undefined)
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
  readonly options?: FakeUploadOptions
}

type DeleteCall = {
  readonly objectKey: string
  readonly options?: OperationOptions
}

type FakeDownloadOptions = NonNullable<Parameters<VercelBlobClient["download"]>[1]>
type FakeUploadOptions = NonNullable<Parameters<VercelBlobClient["upload"]>[2]>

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
    readonly deleteError?: Error
    readonly downloadError?: Error
    readonly textByObjectKey?: ReadonlyMap<string, string>
    readonly uploadError?: Error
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

      return createUploadResult(objectKey, body, uploadOptions)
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

function createUploadResult(
  objectKey: string,
  body: StorageBlobBody,
  options: FakeUploadOptions | undefined
): UploadResult {
  return {
    contentType: options?.contentType ?? "application/octet-stream",
    etag: "etag_1",
    key: objectKey,
    lastModified: new Date("2026-05-20T00:00:00.000Z").getTime(),
    size: getKnownTestBodySize(body) ?? 5,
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

function getOnlyRawPutCall(calls: VercelBlobMockPutCall[]): VercelBlobMockPutCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one raw put call.")
  }

  return call
}

function resetVercelBlobMock(): void {
  vercelBlobMock.createCalls.length = 0
  vercelBlobMock.getCalls.length = 0
  vercelBlobMock.headCalls.length = 0
  vercelBlobMock.putCalls.length = 0
}

async function getRejectedError(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run()
  } catch (error) {
    return error
  }

  throw new Error("Expected promise to reject.")
}

function getKnownTestBodySize(body: StorageBlobBody): number | null {
  if (typeof body === "string") {
    return new TextEncoder().encode(body).byteLength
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

function createTextStream(contentText: string): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(contentText))
      controller.close()
    },
  })
}
