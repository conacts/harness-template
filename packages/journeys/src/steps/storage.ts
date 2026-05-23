import { Effect } from "effect"

import { createStorageService } from "@repo/storage"

export type StorageObjectJourneyStep = {
  readonly byteSize: number
  readonly checksumSha256: string | null
  readonly contentType: string
  readonly id: string
  readonly objectKey: string
  readonly organizationId: string | null
  readonly purpose: string
  readonly status: string
}

export async function getStorageObjectStep(input: {
  readonly organizationId: string
  readonly storageObjectId: string
}): Promise<StorageObjectJourneyStep> {
  const storage = createStorageService()
  const storageObject = await Effect.runPromise(
    storage.getStorageObjectEffect({
      owner: {
        organizationId: input.organizationId,
        type: "organization",
      },
      storageObjectId: input.storageObjectId,
    })
  )

  return {
    byteSize: storageObject.byteSize,
    checksumSha256: storageObject.checksumSha256,
    contentType: storageObject.contentType,
    id: storageObject.id,
    objectKey: storageObject.objectKey,
    organizationId: storageObject.organizationId,
    purpose: storageObject.purpose,
    status: storageObject.status,
  }
}
