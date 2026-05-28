export type QueueAccessActorInput = {
  readonly agentProfileId?: string | null
  readonly agentRunId?: string | null
  readonly apiKeyId?: string | null
  readonly configId?: string | null
  readonly environment?: string | null
  readonly organizationId?: string | null
  readonly systemId?: string | null
  readonly type: string
  readonly userId?: string | null
  readonly workflowId?: string | null
  readonly workflowRunId?: string | null
  readonly workspaceId?: string | null
}

export type QueueAccessPermissionGrant = {
  readonly permissions: readonly string[]
  readonly resource: string
}

export type QueueAccessAuthorization = {
  readonly actor: QueueAccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly QueueAccessPermissionGrant[]
}

export type QueueAccessHandoff = {
  readonly authorization: QueueAccessAuthorization
  readonly organizationId: string
  readonly workspaceId?: string | null
}
