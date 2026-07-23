import { PgDialect, QueryBuilder } from "drizzle-orm/pg-core"
import { describe, expect, it } from "vitest"

import {
  createExportCompletionStorageObjectEligibilityPredicate,
  type StorageObjectEligibilityDatabase,
} from "./export-completion.js"

describe("export completion storage object eligibility", () => {
  it("publishes the complete transaction-capable Storage predicate", () => {
    const queryBuilder = new QueryBuilder()
    const predicate = createExportCompletionStorageObjectEligibilityPredicate(
      queryBuilder as unknown as StorageObjectEligibilityDatabase,
      {
        byteSize: 1024,
        checksumSha256: "sha256:export",
        organizationId: "org_123",
        storageObjectId: "obj_123",
      }
    )

    const query = new PgDialect().sqlToQuery(predicate)

    expect(query.sql).toBe(
      'exists (select "id" from "storage_object" where ("storage_object"."id" = $1 and "storage_object"."organization_id" = $2 and "storage_object"."status" = $3 and "storage_object"."purpose" = $4 and "storage_object"."byte_size" = $5 and "storage_object"."checksum_sha256" = $6))'
    )
    expect(query.params).toEqual([
      "obj_123",
      "org_123",
      "available",
      "export",
      1024,
      "sha256:export",
    ])
  })
})
