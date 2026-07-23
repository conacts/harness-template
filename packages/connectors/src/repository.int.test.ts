import { afterEach, beforeAll, describe, it } from "vitest"

import { organization } from "@repo/db/schema"
import {
  assertTestDatabaseReady,
  buildOrganization,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { createDrizzleConnectorsRepository } from "./repository/index.js"
import { runConnectorsRepositoryContract } from "./testing/index.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await assertTestDatabaseReady(dbClient.pool)
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("connectors Drizzle repository", () => {
  it("satisfies the shared repository contract", async () => {
    const organizationRecord = await createTestOrganization("repo")
    const suffix = crypto.randomUUID().slice(0, 8)

    await runConnectorsRepositoryContract({
      idPrefix: `drizzle_contract_${suffix}`,
      organizationId: organizationRecord.id,
      repository: createDrizzleConnectorsRepository(dbClient.db),
    })
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_connectors_${label}_${runId}`,
    slug: `connectors-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}
