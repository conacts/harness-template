type Queryable = {
  query: (sql: string, values: unknown[]) => Promise<unknown>
}

export type CleanupTestDatabaseResourcesInput = {
  agentApprovalRequestIds?: string[]
  agentArtifactIds?: string[]
  agentPermissionSnapshotIds?: string[]
  agentProfileIds?: string[]
  agentRunIds?: string[]
  agentRunStepIds?: string[]
  agentToolInvocationIds?: string[]
  aiGenerationIds?: string[]
  auditEventIds?: string[]
  apiKeyIds?: string[]
  billingCheckoutSessionIds?: string[]
  billingCustomerIds?: string[]
  billingSubscriptionIds?: string[]
  chatAttachmentIds?: string[]
  chatCitationIds?: string[]
  chatIds?: string[]
  chatMessageIds?: string[]
  chatParticipantIds?: string[]
  chatStreamIds?: string[]
  documentChunkIds?: string[]
  documentIds?: string[]
  documentParseRunIds?: string[]
  documentSourceSpanIds?: string[]
  documentVersionIds?: string[]
  evidenceCitationIds?: string[]
  evidenceClaimIds?: string[]
  exportArtifactIds?: string[]
  exportStorageCleanupRequestIds?: string[]
  organizationIds?: string[]
  workspaceIds?: string[]
  storageObjectIds?: string[]
  userIds?: string[]
}

export async function cleanupTestDatabaseResources(
  database: Queryable,
  input: CleanupTestDatabaseResourcesInput
): Promise<void> {
  const agentApprovalRequestIds = unique(input.agentApprovalRequestIds)
  const agentArtifactIds = unique(input.agentArtifactIds)
  const agentPermissionSnapshotIds = unique(input.agentPermissionSnapshotIds)
  const agentProfileIds = unique(input.agentProfileIds)
  const agentRunIds = unique(input.agentRunIds)
  const agentRunStepIds = unique(input.agentRunStepIds)
  const agentToolInvocationIds = unique(input.agentToolInvocationIds)
  const auditEventIds = unique(input.auditEventIds)
  const aiGenerationIds = unique(input.aiGenerationIds)
  const apiKeyIds = unique(input.apiKeyIds)
  const billingCheckoutSessionIds = unique(input.billingCheckoutSessionIds)
  const billingCustomerIds = unique(input.billingCustomerIds)
  const billingSubscriptionIds = unique(input.billingSubscriptionIds)
  const chatAttachmentIds = unique(input.chatAttachmentIds)
  const chatCitationIds = unique(input.chatCitationIds)
  const chatIds = unique(input.chatIds)
  const chatMessageIds = unique(input.chatMessageIds)
  const chatParticipantIds = unique(input.chatParticipantIds)
  const chatStreamIds = unique(input.chatStreamIds)
  const documentChunkIds = unique(input.documentChunkIds)
  const documentIds = unique(input.documentIds)
  const documentParseRunIds = unique(input.documentParseRunIds)
  const documentSourceSpanIds = unique(input.documentSourceSpanIds)
  const documentVersionIds = unique(input.documentVersionIds)
  const evidenceCitationIds = unique(input.evidenceCitationIds)
  const evidenceClaimIds = unique(input.evidenceClaimIds)
  const exportArtifactIds = unique(input.exportArtifactIds)
  const exportStorageCleanupRequestIds = unique(input.exportStorageCleanupRequestIds)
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
    'delete from "agent_artifact" where "id" = any($1::text[])',
    agentArtifactIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_artifact" where "agent_run_id" = any($1::text[])',
    agentRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_artifact" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_run_step" where "id" = any($1::text[])',
    agentRunStepIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_run_step" where "agent_run_id" = any($1::text[])',
    agentRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_run_step" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_approval_request" where "id" = any($1::text[])',
    agentApprovalRequestIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_approval_request" where "agent_run_id" = any($1::text[])',
    agentRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_approval_request" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_tool_invocation" where "id" = any($1::text[])',
    agentToolInvocationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_tool_invocation" where "agent_run_id" = any($1::text[])',
    agentRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_tool_invocation" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_permission_snapshot" where "id" = any($1::text[])',
    agentPermissionSnapshotIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_permission_snapshot" where "agent_run_id" = any($1::text[])',
    agentRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_permission_snapshot" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_run" where "id" = any($1::text[])',
    agentRunIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_run" where "agent_profile_id" = any($1::text[])',
    agentProfileIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_run" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_profile" where "id" = any($1::text[])',
    agentProfileIds
  )
  await deleteWhereAny(
    database,
    'delete from "agent_profile" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message_attachment" where "id" = any($1::text[])',
    chatAttachmentIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message_attachment" where "chat_id" = any($1::text[])',
    chatIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message_attachment" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message_citation" where "id" = any($1::text[])',
    chatCitationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message_citation" where "chat_id" = any($1::text[])',
    chatIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message_citation" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_stream" where "id" = any($1::text[])',
    chatStreamIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_stream" where "chat_id" = any($1::text[])',
    chatIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_stream" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_participant" where "id" = any($1::text[])',
    chatParticipantIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_participant" where "chat_id" = any($1::text[])',
    chatIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_participant" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message" where "id" = any($1::text[])',
    chatMessageIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message" where "chat_id" = any($1::text[])',
    chatIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat_message" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(database, 'delete from "chat" where "id" = any($1::text[])', chatIds)
  await deleteWhereAny(
    database,
    'delete from "chat" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "chat" where "owner_user_id" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_subscription" where "id" = any($1::text[])',
    billingSubscriptionIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_subscription" where "billing_customer_id" = any($1::text[])',
    billingCustomerIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_subscription" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_checkout_session" where "id" = any($1::text[])',
    billingCheckoutSessionIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_checkout_session" where "billing_customer_id" = any($1::text[])',
    billingCustomerIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_checkout_session" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_customer" where "id" = any($1::text[])',
    billingCustomerIds
  )
  await deleteWhereAny(
    database,
    'delete from "billing_customer" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_storage_cleanup_request" where "id" = any($1::text[])',
    exportStorageCleanupRequestIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_storage_cleanup_request" where "export_artifact_id" = any($1::text[])',
    exportArtifactIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_storage_cleanup_request" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_storage_cleanup_request" where "storage_object_id" = any($1::text[])',
    storageObjectIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_artifact" where "id" = any($1::text[])',
    exportArtifactIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_artifact" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_artifact" where "workspace_id" = any($1::text[])',
    workspaceIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_artifact" where "created_by_user_id" = any($1::text[])',
    userIds
  )
  await deleteWhereAny(
    database,
    'delete from "export_artifact" where "storage_object_id" = any($1::text[])',
    storageObjectIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_citation" where "id" = any($1::text[])',
    evidenceCitationIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_citation" where "evidence_claim_id" = any($1::text[])',
    evidenceClaimIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_citation" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_citation" where "workspace_id" = any($1::text[])',
    workspaceIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_claim" where "id" = any($1::text[])',
    evidenceClaimIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_claim" where "organization_id" = any($1::text[])',
    organizationIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_claim" where "workspace_id" = any($1::text[])',
    workspaceIds
  )
  await deleteWhereAny(
    database,
    'delete from "evidence_claim" where "created_by_user_id" = any($1::text[])',
    userIds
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
