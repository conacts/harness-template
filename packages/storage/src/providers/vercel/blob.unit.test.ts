import { assert, describe, it } from "@effect/vitest"
import type { DeleteCommandOptions, PutBlobResult, PutCommandOptions } from "@vercel/blob"
import { Effect } from "effect"

import { StorageBlobKeyError, StorageBlobProviderError } from "../../errors.js"
import { createVercelBlobProvider, type StorageBlobBody, type VercelBlobClient } from "./blob.js"

describe("createVercelBlobProvider", () => {
  it.effect("uploads with deterministic Vercel Blob write options", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClient()
      const service = createVercelBlobProvider({
        client: fakeBlob.client,
        getToken: () => "vercel_blob_rw_test",
      })

      const result = yield* service.uploadStorageObjectBlobEffect({
        body: "hello",
        cacheControlMaxAge: 60,
        contentType: "text/plain",
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
      })
      const call = getOnlyPutCall(fakeBlob.putCalls)

      assert.strictEqual(result.pathname, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(call.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(call.body, "hello")
      assert.strictEqual(call.options.access, "private")
      assert.strictEqual(call.options.addRandomSuffix, false)
      assert.strictEqual(call.options.allowOverwrite, false)
      assert.strictEqual(call.options.cacheControlMaxAge, 60)
      assert.strictEqual(call.options.contentType, "text/plain")
      assert.strictEqual(call.options.token, "vercel_blob_rw_test")
    })
  )

  it.effect("deletes by object key", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClient()
      const service = createVercelBlobProvider({
        client: fakeBlob.client,
        getToken: () => "vercel_blob_rw_test",
      })

      yield* service.deleteStorageObjectBlobEffect({
        objectKey: "orgs/org_1/uploads/obj_1/file.txt",
      })
      const call = getOnlyDeleteCall(fakeBlob.deleteCalls)

      assert.strictEqual(call.objectKey, "orgs/org_1/uploads/obj_1/file.txt")
      assert.strictEqual(call.options.token, "vercel_blob_rw_test")
    })
  )

  it.effect("rejects unsafe object keys before calling the provider", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClient()
      const service = createVercelBlobProvider({
        client: fakeBlob.client,
        getToken: () => "vercel_blob_rw_test",
      })
      const error = yield* Effect.flip(
        service.uploadStorageObjectBlobEffect({
          body: "hello",
          objectKey: "/orgs/org_1/uploads/obj_1/file.txt",
        })
      )

      assert.instanceOf(error, StorageBlobKeyError)
      assert.strictEqual(fakeBlob.putCalls.length, 0)
    })
  )

  it.effect("wraps provider failures as typed errors", () =>
    Effect.gen(function* () {
      const fakeBlob = createFakeStorageBlobClient({
        putError: new Error("provider unavailable"),
      })
      const service = createVercelBlobProvider({
        client: fakeBlob.client,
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

type PutCall = {
  readonly body: StorageBlobBody
  readonly objectKey: string
  readonly options: PutCommandOptions
}

type DeleteCall = {
  readonly objectKey: string
  readonly options: DeleteCommandOptions
}

type FakeStorageBlobClient = {
  readonly client: VercelBlobClient
  readonly deleteCalls: DeleteCall[]
  readonly putCalls: PutCall[]
}

function createFakeStorageBlobClient(
  options: {
    readonly deleteError?: unknown
    readonly putError?: unknown
  } = {}
): FakeStorageBlobClient {
  const putCalls: PutCall[] = []
  const deleteCalls: DeleteCall[] = []

  return {
    client: {
      delete: async (objectKey, deleteOptions) => {
        if (options.deleteError) {
          throw options.deleteError
        }

        deleteCalls.push({
          objectKey,
          options: deleteOptions,
        })
      },
      put: async (objectKey, body, putOptions) => {
        if (options.putError) {
          throw options.putError
        }

        putCalls.push({
          body,
          objectKey,
          options: putOptions,
        })

        return createPutBlobResult(objectKey, putOptions)
      },
    },
    deleteCalls,
    putCalls,
  }
}

function createPutBlobResult(objectKey: string, options: PutCommandOptions): PutBlobResult {
  return {
    contentDisposition: "inline",
    contentType: options.contentType ?? "application/octet-stream",
    downloadUrl: `https://blob.example/${objectKey}?download=1`,
    etag: "etag_1",
    pathname: objectKey,
    url: `https://blob.example/${objectKey}`,
  }
}

function getOnlyPutCall(calls: PutCall[]): PutCall {
  assert.strictEqual(calls.length, 1)
  const call = calls[0]

  if (!call) {
    throw new Error("Expected one put call.")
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
