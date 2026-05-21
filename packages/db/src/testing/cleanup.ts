type Queryable = {
  query: (sql: string, values: unknown[]) => Promise<unknown>
}

export type CleanupTestDatabaseResourcesInput = {
  auditEventIds?: string[]
  apiKeyIds?: string[]
  organizationIds?: string[]
  projectIds?: string[]
  storageObjectIds?: string[]
  userIds?: string[]
}

export async function cleanupTestDatabaseResources(
  database: Queryable,
  input: CleanupTestDatabaseResourcesInput
): Promise<void> {
  const auditEventIds = unique(input.auditEventIds)
  const apiKeyIds = unique(input.apiKeyIds)
  const organizationIds = unique(input.organizationIds)
  const projectIds = unique(input.projectIds)
  const storageObjectIds = unique(input.storageObjectIds)
  const userIds = unique(input.userIds)
  const apiKeyReferenceIds = [...organizationIds, ...userIds]

  await deleteWhereAny(
    database,
    'delete from "audit_event" where "id" = any($1::text[])',
    auditEventIds
  )
  await deleteWhereAny(
    database,
    'delete from "audit_event" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "storage_object" where "id" = any($1::text[])',
    storageObjectIds
  )
  await deleteWhereAny(
    database,
    'delete from "storage_object" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "storage_object" where "created_by_user_id" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(database, 'delete from "project" where "id" = any($1::text[])', projectIds)
  await deleteWhereAny(
    database,
    'delete from "project" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(database, 'delete from "apikey" where "id" = any($1::text[])', apiKeyIds)
  await deleteWhereAny(
    database,
    'delete from "apikey" where "reference_id" = any($1::text[])',
    apiKeyReferenceIds
  )
  await deleteWhereAny(
    database,
    'delete from "invitation" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "invitation" where "inviter_id" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(
    database,
    'delete from "member" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(database, 'delete from "member" where "user_id" = any($1::text[])', userIds)
  await deleteWhereAny(
    database,
    'delete from "session" where "active_organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(database, 'delete from "session" where "user_id" = any($1::text[])', userIds)
  await deleteWhereAny(
    database,
    'delete from "session" where "impersonated_by" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(database, 'delete from "account" where "user_id" = any($1::text[])', userIds)
  await deleteWhereAny(
    database,
    'delete from "organization" where "id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(database, 'delete from "user" where "id" = any($1::text[])', userIds)
}

function unique(values: string[] | undefined): string[] {
  return [...new Set(values ?? [])]
}

async function deleteWhereAny(database: Queryable, sql: string, ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return
  }

  await database.query(sql, [ids])
}
