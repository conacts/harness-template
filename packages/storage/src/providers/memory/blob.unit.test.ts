import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { StorageBlobNotFoundError } from "../../errors.js"
import { createInMemoryStorageBlobService } from "./blob.js"

describe("createInMemoryStorageBlobService", () => {
  it("stores uploaded text for process-local reads and deletes", async () => {
    const service = createInMemoryStorageBlobService()

    const upload = await Effect.runPromise(
      service.uploadStorageObjectBlobEffect({
        body: "hello storage",
        contentType: "text/plain",
        objectKey: "orgs/org_123/documents/obj_123/source.txt",
      })
    )
    const read = await Effect.runPromise(
      service.readStorageObjectBlobTextEffect({
        objectKey: "orgs/org_123/documents/obj_123/source.txt",
      })
    )

    expect(upload).toMatchObject({
      contentType: "text/plain",
      pathname: "orgs/org_123/documents/obj_123/source.txt",
    })
    expect(read).toMatchObject({
      byteSize: 13,
      contentText: "hello storage",
      contentType: "text/plain",
    })

    await Effect.runPromise(
      service.deleteStorageObjectBlobEffect({
        objectKey: "orgs/org_123/documents/obj_123/source.txt",
      })
    )

    await expect(
      Effect.runPromise(
        service.readStorageObjectBlobTextEffect({
          objectKey: "orgs/org_123/documents/obj_123/source.txt",
        })
      )
    ).rejects.toBeInstanceOf(StorageBlobNotFoundError)
  })
})
