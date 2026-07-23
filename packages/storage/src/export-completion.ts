import { and, eq, exists, type SQL } from "drizzle-orm"

import { storageObject } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

export type ExportCompletionStorageObjectEligibilityInput = {
  readonly byteSize: number
  readonly checksumSha256: string
  readonly organizationId: string
  readonly storageObjectId: string
}

export type StorageObjectEligibilityDatabase = Pick<DatabaseRepositoryExecutor, "select">

/**
 * Builds the Storage-owned predicate for linking durable export bytes.
 *
 * Consumers embed this predicate in their own guarded lifecycle write so the
 * eligibility read and product transition share one SQL statement and database
 * transaction. This boundary performs no provider IO.
 */
export function createExportCompletionStorageObjectEligibilityPredicate(
  database: StorageObjectEligibilityDatabase,
  input: ExportCompletionStorageObjectEligibilityInput
): SQL {
  return exists(
    database
      .select({ id: storageObject.id })
      .from(storageObject)
      .where(
        and(
          eq(storageObject.id, input.storageObjectId),
          eq(storageObject.organizationId, input.organizationId),
          eq(storageObject.status, "available"),
          eq(storageObject.purpose, "export"),
          eq(storageObject.byteSize, input.byteSize),
          eq(storageObject.checksumSha256, input.checksumSha256)
        )
      )
  )
}
