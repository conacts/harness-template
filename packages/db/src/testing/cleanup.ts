type Queryable = {
  query: (sql: string, values: unknown[]) => Promise<unknown>
}

export type CleanupTestDatabaseResourcesInput = {
  aiGenerationIds?: string[]
  auditEventIds?: string[]
  apiKeyIds?: string[]
  conversationAttachmentIds?: string[]
  conversationCitationIds?: string[]
  conversationIds?: string[]
  conversationMessageIds?: string[]
  conversationParticipantIds?: string[]
  conversationStreamIds?: string[]
  documentChunkIds?: string[]
  documentIds?: string[]
  documentParseRunIds?: string[]
  documentSourceSpanIds?: string[]
  documentVersionIds?: string[]
  organizationIds?: string[]
  workspaceIds?: string[]
  storageObjectIds?: string[]
  userIds?: string[]
}

export async function cleanupTestDatabaseResources(
  database: Queryable,
  input: CleanupTestDatabaseResourcesInput
): Promise<void> {
  const auditEventIds = unique(input.auditEventIds)
  const aiGenerationIds = unique(input.aiGenerationIds)
  const apiKeyIds = unique(input.apiKeyIds)
  const conversationAttachmentIds = unique(input.conversationAttachmentIds)
  const conversationCitationIds = unique(input.conversationCitationIds)
  const conversationIds = unique(input.conversationIds)
  const conversationMessageIds = unique(input.conversationMessageIds)
  const conversationParticipantIds = unique(input.conversationParticipantIds)
  const conversationStreamIds = unique(input.conversationStreamIds)
  const documentChunkIds = unique(input.documentChunkIds)
  const documentIds = unique(input.documentIds)
  const documentParseRunIds = unique(input.documentParseRunIds)
  const documentSourceSpanIds = unique(input.documentSourceSpanIds)
  const documentVersionIds = unique(input.documentVersionIds)
  const organizationIds = unique(input.organizationIds)
  const workspaceIds = unique(input.workspaceIds)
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
    'delete from "ai_generations" where "id" = any($1::text[])',
    aiGenerationIds
  )
  await deleteWhereAny(
    database,
    'delete from "ai_generations" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "ai_generations" where "workspace_id" = any($1::text[])',
    workspaceIds
  )
  await deleteWhereAny(
    database,
    'delete from "ai_generations" where "created_by_user_id" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message_attachment" where "id" = any($1::text[])',
    conversationAttachmentIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message_attachment" where "conversation_id" = any($1::text[])',
    conversationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message_attachment" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message_citation" where "id" = any($1::text[])',
    conversationCitationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message_citation" where "conversation_id" = any($1::text[])',
    conversationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message_citation" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_stream" where "id" = any($1::text[])',
    conversationStreamIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_stream" where "conversation_id" = any($1::text[])',
    conversationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_stream" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_participant" where "id" = any($1::text[])',
    conversationParticipantIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_participant" where "conversation_id" = any($1::text[])',
    conversationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_participant" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message" where "id" = any($1::text[])',
    conversationMessageIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message" where "conversation_id" = any($1::text[])',
    conversationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation_message" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation" where "id" = any($1::text[])',
    conversationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "conversation" where "owner_user_id" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_source_span" where "id" = any($1::text[])',
    documentSourceSpanIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_source_span" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_chunk" where "id" = any($1::text[])',
    documentChunkIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_chunk" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_parse_run" where "id" = any($1::text[])',
    documentParseRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_parse_run" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_version" where "id" = any($1::text[])',
    documentVersionIds
  )
  await deleteWhereAny(
    database,
    'delete from "document_version" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(database, 'delete from "document" where "id" = any($1::text[])', documentIds)
  await deleteWhereAny(
    database,
    'delete from "document" where "organization_id" = any($1::text[])',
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
  await deleteWhereAny(
    database,
    'delete from "workspace" where "id" = any($1::text[])',
    workspaceIds
  )
  await deleteWhereAny(
    database,
    'delete from "workspace" where "organization_id" = any($1::text[])',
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
