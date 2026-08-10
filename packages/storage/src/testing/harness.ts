import type { StorageObjectRecord, StorageObjectRepository } from "../repository.js"
import { createStorageService, type StorageRepairService } from "../service.js"
import { createInMemoryStorageBlobService } from "../providers/memory/blob.js"
import { createMemoryStorageObjectRepository } from "./repository.js"
import { storageTestDate } from "./types.js"

export type CreateStorageTestHarnessOptions = {
  readonly createId?: () => string
  readonly now?: () => Date
  readonly records?: readonly StorageObjectRecord[]
}

export type StorageTestHarness = {
  readonly storageBlobService: ReturnType<typeof createInMemoryStorageBlobService>
  readonly storageRepository: StorageObjectRepository
  readonly storageService: StorageRepairService
}

export function createStorageTestHarness(
  options: CreateStorageTestHarnessOptions = {}
): StorageTestHarness {
  const now = options.now ?? (() => new Date(storageTestDate.getTime()))
  const createId = options.createId ?? createStorageTestIdSequence(options.records)
  const storageBlobService = createInMemoryStorageBlobService()
  const storageRepository = createMemoryStorageObjectRepository({
    now,
    records: options.records,
  })
  const storageService = createStorageService({
    createId,
    getBlobService: (provider) => {
      if (provider !== "vercel_blob") {
        throw new Error(
          `Storage test harness supports the vercel_blob lifecycle, not provider ${provider}.`
        )
      }

      return storageBlobService
    },
    getRepository: () => storageRepository,
    now,
  })

  return {
    storageBlobService,
    storageRepository,
    storageService,
  }
}

function createStorageTestIdSequence(records: readonly StorageObjectRecord[] = []): () => string {
  let index = 0n

  for (const record of records) {
    const seededIndex = parseStorageTestIdIndex(record.id)

    if (seededIndex !== null && seededIndex > index) {
      index = seededIndex
    }
  }

  return () => {
    index += 1n

    return `obj_storage_test_${index}`
  }
}

function parseStorageTestIdIndex(id: string): bigint | null {
  const match = /^obj_storage_test_([1-9]\d*)$/.exec(id)
  const indexText = match?.[1]

  if (indexText === undefined) {
    return null
  }

  return BigInt(indexText)
}
