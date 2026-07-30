export type JsonExportValue =
  | null
  | boolean
  | number
  | string
  | JsonExportValue[]
  | {
      [key: string]: JsonExportValue
    }
export interface paths {
  "/health": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Check whether the API process is running. */
    get: operations["getHealth"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/ready": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Check whether the API can reach required dependencies. */
    get: operations["getReady"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/identity": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Describe the identity domain module. */
    get: operations["getIdentity"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/identity/api-key/context": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Return the normalized actor context for the current API key. */
    get: operations["getApiKeyContext"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/identity/session/context": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Return the normalized product actor for the current browser session. */
    get: operations["getSessionActorContext"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/identity/session/application-context": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Return signed-in application identity and authorized organization choices. */
    get: operations["getApplicationSessionContext"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/api-keys": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List active-organization API keys. */
    get: operations["listOrganizationApiKeys"]
    put?: never
    /** Create an active-organization API key. */
    post: operations["createOrganizationApiKey"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/api-keys/{keyId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    /** Update an active-organization API key. */
    patch: operations["updateOrganizationApiKey"]
    trace?: never
  }
  "/api-keys/{keyId}/revoke": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Revoke an active-organization API key. */
    post: operations["revokeOrganizationApiKey"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/workspaces": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List workspaces for an organization. */
    get: operations["listWorkspaces"]
    put?: never
    /** Create a workspace for an organization. */
    post: operations["createWorkspace"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/workspaces/{workspaceId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get a workspace by id. */
    get: operations["getWorkspace"]
    put?: never
    post?: never
    /** Delete a workspace. */
    delete: operations["deleteWorkspace"]
    options?: never
    head?: never
    /** Update a workspace. */
    patch: operations["updateWorkspace"]
    trace?: never
  }
  "/documents": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Create a document shell for pasted text. */
    post: operations["createDocument"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/{documentId}/versions/text": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Create a text document version. */
    post: operations["createTextDocumentVersion"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/{documentId}/versions/uploads/text/reserve": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Reserve storage metadata for an uploaded text, Markdown, or CSV document version. */
    post: operations["reserveTextDocumentUpload"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/{documentId}/versions/uploads/text": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Create a text, Markdown, or CSV document version backed by storage content. */
    post: operations["createUploadedTextDocumentVersion"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/{documentId}/versions/uploads/text/finalize": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Finalize an available uploaded text, Markdown, or CSV storage object as a document version. */
    post: operations["finalizeUploadedTextDocumentVersion"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/versions/{documentVersionId}/parse/text": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Parse a text document version. */
    post: operations["parseTextDocumentVersion"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/versions/{documentVersionId}/parse/uploaded-text": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Parse an upload-backed text, Markdown, or CSV document version. */
    post: operations["parseUploadedTextDocumentVersion"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/versions/{documentVersionId}/parse/storage-backed-text": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Parse a storage-backed upload or connector text, Markdown, or CSV document version. */
    post: operations["parseStorageBackedTextDocumentVersion"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/documents/versions/{documentVersionId}/chunks": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List chunks for a document version. */
    get: operations["listDocumentVersionChunks"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/evidence/claims": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List evidence claims. */
    get: operations["listEvidenceClaims"]
    put?: never
    /** Create an evidence claim. */
    post: operations["createEvidenceClaim"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/evidence/claims/{evidenceClaimId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get an evidence claim. */
    get: operations["getEvidenceClaim"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/evidence/claims/{evidenceClaimId}/bundle": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get an evidence claim with its citations. */
    get: operations["getEvidenceClaimBundle"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/evidence/claims/{evidenceClaimId}/citations": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List citations for an evidence claim. */
    get: operations["listEvidenceCitations"]
    put?: never
    /** Attach a citation to an evidence claim. */
    post: operations["attachEvidenceCitation"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/evidence/claims/{evidenceClaimId}/support-status": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    /** Update an evidence claim support status. */
    patch: operations["updateEvidenceSupportStatus"]
    trace?: never
  }
  "/exports": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List export artifacts. */
    get: operations["listExports"]
    put?: never
    /** Render and store a JSON or Markdown export artifact. */
    post: operations["createExport"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/exports/{exportId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get an export artifact. */
    get: operations["getExport"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/exports/{exportId}/complete": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Complete a pending export artifact. */
    post: operations["completeExport"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/exports/{exportId}/fail": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Mark a pending export artifact failed. */
    post: operations["failExport"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/profiles": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Create an agent profile for the API key organization. */
    post: operations["createAgentProfile"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List agent runs for the API key organization. */
    get: operations["listAgentRuns"]
    put?: never
    /** Start an agent run ledger. */
    post: operations["startAgentRun"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get an agent run by ID. */
    get: operations["getAgentRun"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/complete": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Complete an agent run. */
    post: operations["completeAgentRun"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/fail": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Fail an agent run. */
    post: operations["failAgentRun"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/cancel": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Cancel an agent run. */
    post: operations["cancelAgentRun"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/steps": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Record an agent run step. */
    post: operations["recordAgentStep"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/tool-invocations": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Record an agent tool invocation. */
    post: operations["recordAgentToolInvocation"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/artifacts": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Record an artifact produced by an agent run. */
    post: operations["recordAgentArtifact"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/approvals": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Request approval for an agent run or tool invocation. */
    post: operations["requestAgentApproval"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/runs/{agentRunId}/tool-approvals": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Record an approval-required tool call and request approval. */
    post: operations["requestAgentToolApproval"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/agents/approvals/{approvalRequestId}/resolve": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Resolve a pending agent approval request. */
    post: operations["resolveAgentApproval"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/ai/generations/text": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Generate text through the internal AI service boundary. */
    post: operations["generateAiText"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List chats for the API key organization. */
    get: operations["listChats"]
    put?: never
    /** Create an AI chat in the API key organization. */
    post: operations["createChat"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get a chat by ID. */
    get: operations["getChat"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/archive": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Archive a chat. */
    post: operations["archiveChat"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/participants": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Add a participant to a chat. */
    post: operations["addChatParticipant"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/messages": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List messages in transcript order. */
    get: operations["listChatMessages"]
    put?: never
    /** Post an immutable message to a chat. */
    post: operations["postChatMessage"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/attachments": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Attach a resource to a chat message. */
    post: operations["attachChatResource"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/citations": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Record a citation for a chat message. */
    post: operations["recordChatCitation"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/streams": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Start a mutable chat stream. */
    post: operations["startChatStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/streams/{streamId}/complete": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Complete a chat stream with an immutable assistant message. */
    post: operations["completeChatStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/streams/{streamId}/fail": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Fail a chat stream. */
    post: operations["failChatStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/chats/{chatId}/streams/{streamId}/cancel": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Cancel a chat stream. */
    post: operations["cancelChatStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/connections": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List connector connections. */
    get: operations["listConnectorConnections"]
    put?: never
    /** Create a connector connection. */
    post: operations["createConnectorConnection"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/connections/{connectionId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get a connector connection. */
    get: operations["getConnectorConnection"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/connections/{connectionId}/health-check": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Check connector connection health. */
    post: operations["checkConnectorConnectionHealth"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/connections/{connectionId}/sync": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Start a connector sync. */
    post: operations["startConnectorSync"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/resources": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List connector external resources. */
    get: operations["listConnectorExternalResources"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/resources/{externalResourceId}/artifact": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Fetch a connector external artifact. */
    post: operations["fetchConnectorArtifact"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/connectors/resources/{externalResourceId}/materialize": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Fetch a connector artifact and materialize it as a connector-backed document version. */
    post: operations["materializeConnectorArtifact"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/payments/checkout-sessions": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Create a Stripe-hosted subscription checkout session. */
    post: operations["createBillingCheckoutSession"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/payments/status": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get organization billing status. */
    get: operations["getBillingStatus"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/webhooks/stripe": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Sync a verified Stripe webhook event. */
    post: operations["syncStripeWebhook"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/dashboard": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get the current organization's dashboard. */
    get: operations["getDashboard"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
}
export type webhooks = Record<string, never>
export interface components {
  schemas: {
    HealthResponse: {
      /**
       * @example true
       * @enum {boolean}
       */
      ok: true
      /**
       * @example api
       * @enum {string}
       */
      service: "api"
    }
    ReadinessResponse: {
      database: components["schemas"]["ReadinessDependency"]
      /** @example true */
      ok: boolean
    }
    ReadinessDependency: {
      /** @example Database dependency is unavailable. */
      error?: string
      /** @example true */
      ok: boolean
    }
    IdentityOverviewResponse: {
      /** @example /api/auth */
      authBasePath: string
      /**
       * @example identity
       * @enum {string}
       */
      module: "identity"
      /**
       * @example better-auth
       * @enum {string}
       */
      provider: "better-auth"
      /**
       * @example [
       *       "user",
       *       "organization",
       *       "member",
       *       "apikey"
       *     ]
       */
      resources: components["schemas"]["IdentityResource"][]
    }
    /** @enum {string} */
    IdentityResource:
      | "user"
      | "account"
      | "session"
      | "verification"
      | "organization"
      | "member"
      | "invitation"
      | "apikey"
    ApiActorContextResponse: {
      /**
       * @example api_key
       * @enum {string}
       */
      actorType: "api_key"
      /** @example api-key-id */
      apiKeyId: string
      /** @example org_test */
      configId: string
      /**
       * @example test
       * @enum {string}
       */
      environment: "live" | "test" | "dev" | "internal"
      /** @example organization-id */
      organizationId: string | null
      permissions: components["schemas"]["ApiPermissionSet"]
    }
    /**
     * @example {
     *       "member": [
     *         "read"
     *       ],
     *       "organization": [
     *         "read"
     *       ]
     *     }
     */
    ApiPermissionSet: {
      [key: string]: string[]
    }
    ErrorResponse: {
      code: components["schemas"]["ApiErrorCode"]
      details?: components["schemas"]["ValidationIssue"][]
      /** @example Not found */
      error: string
    }
    /**
     * @example NOT_FOUND
     * @enum {string}
     */
    ApiErrorCode:
      | "API_KEY_FORBIDDEN"
      | "API_KEY_INVALID"
      | "API_KEY_MISSING"
      | "AI_ACCESS_DENIED"
      | "AI_ACCESS_INVALID"
      | "AI_ACCESS_READER_FAILED"
      | "AI_AUDIT_FAILED"
      | "AI_CONFIGURATION_FAILED"
      | "AI_GENERATION_NOT_FOUND"
      | "AI_NOT_IMPLEMENTED"
      | "AI_ORGANIZATION_FORBIDDEN"
      | "AI_OUTPUT_VALIDATION_FAILED"
      | "AI_PROVIDER_FAILED"
      | "AI_REPOSITORY_FAILED"
      | "AI_VALIDATION_FAILED"
      | "AGENT_AUDIT_FAILED"
      | "AGENT_ARTIFACT_LINK_NOT_FOUND"
      | "AGENT_ARTIFACT_LINK_VALIDATION_FAILED"
      | "AGENT_ACCESS_DENIED"
      | "AGENT_ACCESS_INVALID"
      | "AGENT_ACCESS_READER_FAILED"
      | "AGENT_CURSOR_INVALID"
      | "AGENT_INVALID_STATE"
      | "AGENT_LINK_MISMATCH"
      | "AGENT_ORGANIZATION_REQUIRED"
      | "AGENT_REPOSITORY_FAILED"
      | "AGENT_RESOURCE_NOT_FOUND"
      | "AGENT_SCOPE_MISMATCH"
      | "AGENT_TOOL_APPROVAL_REQUIRED"
      | "AGENT_TOOL_PERMISSION_DENIED"
      | "AGENT_TOOL_REGISTRY_FAILED"
      | "AGENT_VALIDATION_FAILED"
      | "CHAT_ACCESS_DENIED"
      | "CHAT_ACCESS_INVALID"
      | "CHAT_ACCESS_READER_FAILED"
      | "CHAT_AUDIT_FAILED"
      | "CHAT_CONFIGURATION_FAILED"
      | "CHAT_INVALID_STATE"
      | "CHAT_LINKED_RESOURCE_NOT_FOUND"
      | "CHAT_LINKED_RESOURCE_VALIDATION_FAILED"
      | "CHAT_ORGANIZATION_REQUIRED"
      | "CHAT_REPOSITORY_FAILED"
      | "CHAT_RESOURCE_NOT_FOUND"
      | "CHAT_SDK_FAILED"
      | "CHAT_VALIDATION_FAILED"
      | "CONNECTOR_AUDIT_RECORD_FAILED"
      | "CONNECTOR_CONFLICT"
      | "CONNECTOR_INVALID_STATE"
      | "CONNECTOR_MATERIALIZATION_FAILED"
      | "CONNECTOR_MATERIALIZATION_FORBIDDEN"
      | "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND"
      | "CONNECTOR_ORGANIZATION_FORBIDDEN"
      | "CONNECTOR_PROVIDER_FAILED"
      | "CONNECTOR_REPOSITORY_FAILED"
      | "CONNECTOR_RESOURCE_NOT_FOUND"
      | "CONNECTOR_VALIDATION_FAILED"
      | "CRON_SECRET_MISSING"
      | "CRON_UNAUTHORIZED"
      | "CRON_WORKFLOW_START_FAILED"
      | "CRON_WORKFLOW_STARTER_MISSING"
      | "DOCUMENT_ACCESS_DENIED"
      | "DOCUMENT_ACCESS_INVALID"
      | "DOCUMENT_ACCESS_READER_FAILED"
      | "DOCUMENT_AUDIT_FAILED"
      | "DOCUMENT_ORGANIZATION_FORBIDDEN"
      | "DOCUMENT_PARSE_RESULT_INVALID"
      | "DOCUMENT_PARSE_RUN_STATE"
      | "DOCUMENT_PARSER_FAILED"
      | "DOCUMENT_REPOSITORY_FAILED"
      | "DOCUMENT_RESOURCE_NOT_FOUND"
      | "DOCUMENT_STORAGE_OBJECT_FAILED"
      | "DOCUMENT_STORAGE_OBJECT_NOT_FOUND"
      | "DOCUMENT_VALIDATION_FAILED"
      | "DOCUMENT_VERSION_CONTENT_MISMATCH"
      | "DOCUMENT_VERSION_STATE"
      | "EVIDENCE_AUDIT_RECORD_FAILED"
      | "EVIDENCE_ACCESS_DENIED"
      | "EVIDENCE_ACCESS_INVALID"
      | "EVIDENCE_ACCESS_READER_FAILED"
      | "EVIDENCE_CLAIM_UNCHANGED"
      | "EVIDENCE_CITATION_CONFLICT"
      | "EVIDENCE_ORGANIZATION_FORBIDDEN"
      | "EVIDENCE_REPOSITORY_FAILED"
      | "EVIDENCE_RESOURCE_NOT_FOUND"
      | "EVIDENCE_VALIDATION_FAILED"
      | "EXPORT_ACCESS_DENIED"
      | "EXPORT_ACCESS_INVALID"
      | "EXPORT_ACCESS_READER_FAILED"
      | "EXPORT_AUDIT_RECORD_FAILED"
      | "EXPORT_INVALID_STATE"
      | "EXPORT_NOT_FOUND"
      | "EXPORT_RENDER_FAILED"
      | "EXPORT_REPOSITORY_FAILED"
      | "EXPORT_STORAGE_FAILED"
      | "EXPORT_SOURCE_RESOURCE_NOT_FOUND"
      | "EXPORT_SOURCE_RESOURCE_VALIDATION_FAILED"
      | "EXPORT_VALIDATION_FAILED"
      | "EXPORTS_ORGANIZATION_FORBIDDEN"
      | "HTTP_ERROR"
      | "INGRESS_RATE_LIMIT_UNAVAILABLE"
      | "INTERNAL_SERVER_ERROR"
      | "NOT_FOUND"
      | "ORGANIZATION_API_KEY_AUDIT_FAILED"
      | "ORGANIZATION_API_KEY_NOT_FOUND"
      | "ORGANIZATION_API_KEY_OPERATION_FAILED"
      | "ORGANIZATION_API_KEY_PERMISSION_DENIED"
      | "ORGANIZATION_API_KEY_VALIDATION_FAILED"
      | "PAYMENTS_ACCESS_DENIED"
      | "PAYMENTS_ACCESS_INVALID"
      | "PAYMENTS_ACCESS_READER_FAILED"
      | "PAYMENTS_AUDIT_RECORD_FAILED"
      | "PAYMENTS_INVALID_STATE"
      | "PAYMENTS_LINK_MISMATCH"
      | "PAYMENTS_ORGANIZATION_FORBIDDEN"
      | "PAYMENTS_PROVIDER_FAILED"
      | "PAYMENTS_REPOSITORY_FAILED"
      | "PAYMENTS_RESOURCE_NOT_FOUND"
      | "PAYMENTS_VALIDATION_FAILED"
      | "PAYMENTS_WEBHOOK_INVALID"
      | "RATE_LIMITED"
      | "SESSION_MEMBERSHIP_INACTIVE"
      | "SESSION_ORGANIZATION_MISMATCH"
      | "SESSION_ORGANIZATION_REQUIRED"
      | "SESSION_ORIGIN_DENIED"
      | "SESSION_PERMISSION_DENIED"
      | "SESSION_RESOLUTION_FAILED"
      | "SESSION_UNAUTHENTICATED"
      | "WORKSPACE_ACCESS_DENIED"
      | "WORKSPACE_ACCESS_INVALID"
      | "WORKSPACE_ACCESS_READER_FAILED"
      | "WORKSPACE_AUDIT_RECORD_FAILED"
      | "WORKSPACE_OUTBOX_EVENT_NOT_FOUND"
      | "WORKSPACE_OUTBOX_PAYLOAD_INVALID"
      | "WORKSPACE_OUTBOX_REPOSITORY_FAILED"
      | "WORKSPACE_QUEUE_PUBLISH_FAILED"
      | "WORKSPACE_NOT_FOUND"
      | "WORKSPACE_ORGANIZATION_FORBIDDEN"
      | "WORKSPACE_ORGANIZATION_REQUIRED"
      | "WORKSPACE_REPOSITORY_FAILED"
      | "WORKSPACE_SLUG_CONFLICT"
      | "WORKSPACE_UPDATE_EMPTY"
      | "DASHBOARD_ORGANIZATION_REQUIRED"
      | "DASHBOARD_READ_FAILED"
      | "VALIDATION_FAILED"
    ValidationIssue: {
      /** @example Expected a valid email address. */
      message: string
      /**
       * @example [
       *       "email"
       *     ]
       */
      path: (string | number)[]
    }
    SessionActorContextResponse: {
      /**
       * @example user
       * @enum {string}
       */
      actorType: "user"
      membership: {
        /** @example member-id */
        id: string
        /** @example member */
        role: string
      }
      /** @example organization-id */
      organizationId: string
      permissions: components["schemas"]["ApiPermissionSet"]
      /** @example user-id */
      userId: string
    }
    ApplicationSessionContextResponse: {
      actor: {
        /**
         * @example user
         * @enum {string}
         */
        actorType: "user"
        membership: {
          /** @example member-id */
          id: string
          /** @example member */
          role: string
        }
        /** @example organization-id */
        organizationId: string
        permissions: components["schemas"]["ApiPermissionSet"]
        /** @example user-id */
        userId: string
      } | null
      activeOrganization: {
        id: string
        logo: string | null
        name: string
        slug: string
      } | null
      organizations: {
        id: string
        logo: string | null
        name: string
        slug: string
      }[]
      user: {
        /** Format: email */
        email: string
        id: string
        image: string | null
        name: string
      }
    }
    OrganizationApiKeyListResponse: {
      apiKeys: components["schemas"]["OrganizationApiKeyResponse"][]
      total: number
    }
    OrganizationApiKeyResponse: {
      /** @enum {string} */
      configId: "org_live" | "org_test"
      /** Format: date-time */
      createdAt: string
      enabled: boolean
      /** Format: date-time */
      expiresAt: string | null
      id: string
      /** Format: date-time */
      lastRequest: string | null
      name: string | null
      permissions: {
        [key: string]: string[]
      } | null
      prefix: string | null
      /** Format: date-time */
      updatedAt: string
    }
    CreatedOrganizationApiKeyResponse: components["schemas"]["OrganizationApiKeyResponse"] & {
      key: string
    }
    CreateOrganizationApiKeyRequest: {
      /** @enum {string} */
      configId: "org_live" | "org_test"
      expiresIn: number
      name: string
      permissions: {
        member?: "read"[]
        organization?: ("read" | "write")[]
        workspace?: ("create" | "delete" | "read" | "update")[]
      }
    }
    UpdateOrganizationApiKeyRequest: {
      expiresIn?: number
      name?: string
      permissions?: {
        member?: "read"[]
        organization?: ("read" | "write")[]
        workspace?: ("create" | "delete" | "read" | "update")[]
      }
    }
    WorkspaceListResponse: {
      workspaces: components["schemas"]["Workspace"][]
      /** @example 1 */
      total: number
    }
    Workspace: {
      /**
       * Format: date-time
       * @example 2026-05-19T00:00:00.000Z
       */
      createdAt: string
      /** @example Internal control plane work. */
      description: string | null
      /** @example workspace_123 */
      id: string
      /** @example Control Plane */
      name: string
      /** @example org_123 */
      organizationId: string
      /** @example control-plane */
      slug: string
      /**
       * Format: date-time
       * @example 2026-05-19T00:00:00.000Z
       */
      updatedAt: string
    }
    CreateWorkspaceRequest: {
      /** @example Internal control plane work. */
      description?: string | null
      /** @example Control Plane */
      name: string
      /** @example org_123 */
      organizationId: string
      /** @example control-plane */
      slug: string
    }
    UpdateWorkspaceRequest: {
      /** @example Updated workspace description. */
      description?: string | null
      /** @example Control Plane */
      name?: string
      /** @example control-plane */
      slug?: string
    }
    DeleteWorkspaceResponse: {
      /**
       * @example true
       * @enum {boolean}
       */
      deleted: true
      /** @example workspace_123 */
      workspaceId: string
    }
    Document: {
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example user_123 */
      createdByUserId: string | null
      /** @example Security policy source text. */
      description: string | null
      /** @example doc_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /**
       * @example pasted_text
       * @enum {string}
       */
      sourceType: "upload" | "pasted_text" | "fixture" | "connector" | "generated"
      /**
       * @example active
       * @enum {string}
       */
      status: "active" | "archived" | "deleted"
      /** @example Security Policy */
      title: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
    }
    CreateDocumentRequest: {
      /** @example Pasted policy text. */
      description?: string | null
      /** @example org_123 */
      organizationId: string
      /** @example Security Policy */
      title: string
    }
    DocumentVersion: {
      /** @example 1024 */
      byteSize: number
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      checksumSha256: string | null
      /** @example text/plain */
      contentType: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example doc_123 */
      documentId: string
      /** @example docver_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example security-policy.txt */
      originalFilename: string | null
      /**
       * @example pasted_text
       * @enum {string}
       */
      sourceType: "upload" | "pasted_text" | "fixture" | "connector" | "generated"
      /**
       * @example available
       * @enum {string}
       */
      status: "pending" | "available" | "failed" | "deleted"
      /** @example null */
      storageObjectId: string | null
      /** @example 1 */
      versionNumber: number
    }
    CreateTextDocumentVersionRequest: {
      /** @example This is a pasted text document. */
      contentText: string
      /** @example org_123 */
      organizationId: string
      /** @example policy.txt */
      originalFilename?: string | null
    }
    ReserveTextDocumentUploadResponse: {
      storageObject: components["schemas"]["DocumentStorageObject"]
    }
    DocumentStorageObject: {
      /** @example 1024 */
      byteSize: number
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      checksumSha256: string | null
      /** @example text/plain */
      contentType: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example obj_123 */
      id: string
      /** @example orgs/org_123/documents/obj_123/security-policy.txt */
      objectKey: string
      /** @example org_123 */
      organizationId: string | null
      /** @example security-policy.txt */
      originalFilename: string | null
      /**
       * @example available
       * @enum {string}
       */
      status: "pending" | "available" | "deleted" | "quarantined" | "failed"
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
    }
    ReserveTextDocumentUploadRequest: {
      /** @example 1024 */
      byteSize: number
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      checksumSha256?: string | null
      /**
       * @description Text-family content type supported by uploaded document parsing.
       * @example text/plain
       * @enum {string}
       */
      contentType?:
        | "text/plain"
        | "text/markdown"
        | "text/x-markdown"
        | "text/md"
        | "application/markdown"
        | "text/csv"
        | "application/csv"
      /** @example org_123 */
      organizationId: string
      /** @example policy.txt */
      originalFilename?: string | null
    }
    UploadedTextDocumentVersionResponse: {
      storageObject: components["schemas"]["DocumentStorageObject"]
      version: components["schemas"]["DocumentVersion"]
    }
    CreateUploadedTextDocumentVersionRequest: {
      /** @example This is uploaded text content. */
      contentText: string
      /**
       * @description Text-family content type supported by uploaded document parsing.
       * @example text/plain
       * @enum {string}
       */
      contentType?:
        | "text/plain"
        | "text/markdown"
        | "text/x-markdown"
        | "text/md"
        | "application/markdown"
        | "text/csv"
        | "application/csv"
      /** @example org_123 */
      organizationId: string
      /** @example policy.txt */
      originalFilename?: string | null
    }
    FinalizeUploadedTextDocumentVersionRequest: {
      /** @example org_123 */
      organizationId: string
      /** @example obj_123 */
      storageObjectId: string
    }
    ParseTextDocumentVersionResponse: {
      chunks: components["schemas"]["DocumentChunk"][]
      parseRun: components["schemas"]["DocumentParseRun"]
      sourceSpans: components["schemas"]["DocumentSourceSpan"][]
    }
    DocumentChunk: {
      /** @example 0 */
      chunkIndex: number
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      contentHash: string | null
      /** @example This is the first parsed chunk. */
      contentText: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example doc_123 */
      documentId: string
      /** @example docparse_123 */
      documentParseRunId: string
      /** @example docver_123 */
      documentVersionId: string
      /** @example docchunk_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example 8 */
      tokenCount: number | null
    }
    DocumentParseRun: {
      /** @example 2 */
      chunkCount: number
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      completedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example doc_123 */
      documentId: string
      /** @example docver_123 */
      documentVersionId: string
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example docparse_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example plain_text */
      parserType: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt: string | null
      /**
       * @example completed
       * @enum {string}
       */
      status: "pending" | "running" | "completed" | "failed"
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
    }
    DocumentSourceSpan: {
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example docchunk_123 */
      documentChunkId: string
      /** @example doc_123 */
      documentId: string
      /** @example docver_123 */
      documentVersionId: string
      /** @example 42 */
      endOffset: number | null
      /** @example docspan_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example null */
      pageNumber: number | null
      /**
       * @example text_offset
       * @enum {string}
       */
      spanKind: "text_offset" | "page" | "row" | "cell" | "bounding_box"
      /** @example 0 */
      startOffset: number | null
    }
    ParseTextDocumentVersionRequest: {
      /** @example This is a pasted text document. */
      contentText: string
      /** @example 2000 */
      maxChunkCharacters?: number
      /** @example org_123 */
      organizationId: string
    }
    ParseUploadedTextDocumentVersionRequest: {
      /** @example 2000 */
      maxChunkCharacters?: number
      /** @example org_123 */
      organizationId: string
    }
    ParseStorageBackedTextDocumentVersionRequest: {
      /** @example 2000 */
      maxChunkCharacters?: number
      /** @example org_123 */
      organizationId: string
    }
    DocumentChunkListResponse: {
      chunks: components["schemas"]["DocumentChunk"][]
      /** @example 1 */
      total: number
    }
    EvidenceClaim: {
      /** @example aigen_123 */
      aiGenerationId: string | null
      /** @example answer.1 */
      claimKey: string | null
      /** @example Vendor encrypts customer data at rest. */
      claimText: string
      /** @example 90 */
      confidenceScore: number | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example user_123 */
      createdByUserId: string | null
      /** @example eclaim_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      sourceResource: components["schemas"]["EvidenceSourceResource"]
      /**
       * @example unassessed
       * @enum {string}
       */
      supportStatus:
        | "unassessed"
        | "supported"
        | "partially_supported"
        | "unsupported"
        | "contradicted"
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
      /** @example workspace_123 */
      workspaceId: string | null
    }
    EvidenceSourceResource: {
      /** @example answer_123 */
      id: string
      /** @example sec1_answer */
      type: string
    } | null
    CreateEvidenceClaimRequest: {
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /** @example answer.1 */
      claimKey?: string | null
      /** @example Vendor encrypts customer data at rest. */
      claimText: string
      /** @example 80 */
      confidenceScore?: number | null
      /** @example org_123 */
      organizationId: string
      sourceResource?: components["schemas"]["EvidenceSourceResource"]
      /**
       * @example unassessed
       * @enum {string}
       */
      supportStatus?:
        | "unassessed"
        | "supported"
        | "partially_supported"
        | "unsupported"
        | "contradicted"
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    EvidenceClaimListResponse: {
      claims: components["schemas"]["EvidenceClaim"][]
      /** @example 1 */
      total: number
    }
    EvidenceClaimBundle: {
      /** @example 1 */
      citationCount: number
      citations: components["schemas"]["EvidenceCitation"][]
      claim: components["schemas"]["EvidenceClaim"]
      sourceResource: components["schemas"]["EvidenceSourceResource"]
      /**
       * @example supported
       * @enum {string}
       */
      supportStatus:
        | "unassessed"
        | "supported"
        | "partially_supported"
        | "unsupported"
        | "contradicted"
    }
    EvidenceCitation: {
      /** @example aigen_123 */
      aiGenerationId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example eclaim_123 */
      evidenceClaimId: string
      /** @example ecite_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example sha256:quote */
      quoteHash: string | null
      /** @example Customer data is encrypted at rest. */
      quoteText: string | null
      /**
       * @example supports
       * @enum {string}
       */
      relation: "supports" | "contradicts" | "related"
      source: components["schemas"]["EvidenceCitationSource"]
      /** @example workspace_123 */
      workspaceId: string | null
    }
    EvidenceCitationSource: {
      /** @example docchunk_123 */
      documentChunkId: string
      /** @example doc_123 */
      documentId: string
      /** @example docspan_123 */
      documentSourceSpanId: string | null
      /** @example docver_123 */
      documentVersionId: string
    }
    AttachEvidenceCitationRequest: {
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /** @example org_123 */
      organizationId: string
      /** @example sha256:quote */
      quoteHash?: string | null
      /** @example Customer data is encrypted at rest. */
      quoteText?: string | null
      /**
       * @example supports
       * @enum {string}
       */
      relation: "supports" | "contradicts" | "related"
      source: components["schemas"]["EvidenceCitationSource"]
    }
    EvidenceCitationListResponse: {
      citations: components["schemas"]["EvidenceCitation"][]
      /** @example 1 */
      total: number
    }
    UpdateEvidenceSupportStatusRequest: {
      /** @example 95 */
      confidenceScore?: number | null
      /** @example org_123 */
      organizationId: string
      /**
       * @example supported
       * @enum {string}
       */
      supportStatus:
        | "unassessed"
        | "supported"
        | "partially_supported"
        | "unsupported"
        | "contradicted"
    }
    ExportArtifact: {
      /** @example 4096 */
      byteSize: number | null
      /** @example 9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a */
      checksumSha256: string | null
      /**
       * Format: date-time
       * @example 2026-05-23T00:00:00.000Z
       */
      completedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-23T00:00:00.000Z
       */
      createdAt: string
      /** @example user_123 */
      createdByUserId: string | null
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example evidence-packet.md */
      fileName: string
      /**
       * @example markdown
       * @enum {string}
       */
      format: "json" | "markdown"
      /** @example export_123 */
      id: string
      /**
       * @example {
       *       "source": "journey"
       *     }
       */
      metadataJson: {
        [key: string]: unknown
      } | null
      /** @example text/markdown */
      mimeType: string
      /** @example org_123 */
      organizationId: string
      sourceResource: components["schemas"]["ExportSourceResource"]
      /**
       * @example completed
       * @enum {string}
       */
      status: "pending" | "completed" | "failed"
      /** @example obj_123 */
      storageObjectId: string | null
      /** @example Evidence Packet */
      title: string
      /**
       * Format: date-time
       * @example 2026-05-23T00:00:00.000Z
       */
      updatedAt: string
      /** @example workspace_123 */
      workspaceId: string | null
    }
    ExportSourceResource: {
      /** @example eclaim_123 */
      id: string
      /** @example evidence_claim */
      type: string
    }
    CreateExportRequest:
      | {
          /** @example user_123 */
          createdByUserId?: string | null
          /** @example evidence-packet.md */
          fileName?: string
          /**
           * @example {
           *       "source": "journey"
           *     }
           */
          metadataJson?: {
            [key: string]: unknown
          } | null
          /** @example org_123 */
          organizationId: string
          sourceResource: components["schemas"]["ExportSourceResource"]
          /** @example Evidence Packet */
          title: string
          /** @example workspace_123 */
          workspaceId?: string | null
          /**
           * @example json
           * @enum {string}
           */
          format: "json"
          input: components["schemas"]["JsonExportInput"]
        }
      | {
          /** @example user_123 */
          createdByUserId?: string | null
          /** @example evidence-packet.md */
          fileName?: string
          /**
           * @example {
           *       "source": "journey"
           *     }
           */
          metadataJson?: {
            [key: string]: unknown
          } | null
          /** @example org_123 */
          organizationId: string
          sourceResource: components["schemas"]["ExportSourceResource"]
          /** @example Evidence Packet */
          title: string
          /** @example workspace_123 */
          workspaceId?: string | null
          /**
           * @example markdown
           * @enum {string}
           */
          format: "markdown"
          input: components["schemas"]["MarkdownExportInput"]
        }
    /**
     * @example {
     *       "claims": [
     *         {
     *           "id": "eclaim_123",
     *           "supportStatus": "supported"
     *         }
     *       ]
     *     }
     */
    JsonExportInput: JsonExportValue
    MarkdownExportInput: {
      /**
       * @example ## Summary
       *
       *     The control is supported by cited evidence.
       */
      body: string
      /** @example Evidence Packet */
      title?: string | null
    }
    ExportListResponse: {
      exports: components["schemas"]["ExportArtifact"][]
      /** @example 1 */
      total: number
    }
    CompleteExportRequest: {
      /** @example 4096 */
      byteSize: number
      /** @example 9eeef7d737a82d2e57f1ec2c7f2206986b82f38dfb8285091eb365b0d5f94b6a */
      checksumSha256: string
      /**
       * Format: date-time
       * @example 2026-05-23T00:00:00.000Z
       */
      completedAt?: string
      /** @example org_123 */
      organizationId: string
      /** @example obj_123 */
      storageObjectId: string
    }
    FailExportRequest: {
      /** @example EXPORT_RENDER_FAILED */
      errorCode?: string | null
      /** @example Export rendering failed. */
      errorMessage: string
      /**
       * Format: date-time
       * @example 2026-05-23T00:00:00.000Z
       */
      failedAt?: string
      /** @example org_123 */
      organizationId: string
    }
    AgentProfile: {
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example fast */
      defaultModelProfile: string
      /** @example Handles questionnaire preparation. */
      description: string | null
      /** @example agent_profile_123 */
      id: string
      /** @example v1 */
      instructionsVersion: string | null
      /**
       * @example {
       *       "owner": "security"
       *     }
       */
      metadataJson: {
        [key: string]: unknown
      } | null
      /** @example Questionnaire Assistant */
      name: string
      /** @example org_123 */
      organizationId: string | null
      /** @example questionnaire-assistant */
      slug: string
      /**
       * @example active
       * @enum {string}
       */
      status: "active" | "archived"
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
    }
    CreateAgentProfileRequest: {
      /** @example fast */
      defaultModelProfile: string
      /** @example Handles questionnaire preparation. */
      description?: string | null
      /** @example v1 */
      instructionsVersion?: string | null
      /**
       * @example {
       *       "owner": "security"
       *     }
       */
      metadataJson?: {
        [key: string]: unknown
      } | null
      /** @example Questionnaire Assistant */
      name: string
      /** @example questionnaire-assistant */
      slug: string
    }
    StartAgentRunResponse: {
      permissionSnapshot: components["schemas"]["AgentPermissionSnapshot"]
      run: components["schemas"]["AgentRun"]
    }
    AgentPermissionSnapshot: {
      actor: components["schemas"]["AgentActor"]
      /** @example agent_run_123 */
      agentRunId: string
      /**
       * @example [
       *       "documents.parse"
       *     ]
       */
      allowedToolIdsJson: string[]
      /**
       * @example {
       *       "requireApprovalForWrites": true
       *     }
       */
      approvalPolicyJson: {
        [key: string]: unknown
      } | null
      /**
       * @example {
       *       "maxSteps": 8
       *     }
       */
      budgetJson: {
        [key: string]: unknown
      } | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example agent_perm_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /**
       * @example [
       *       "documents:read"
       *     ]
       */
      permissionsJson: string[]
      /** @example workspace_123 */
      workspaceId: string | null
    }
    AgentActor: {
      /** @example key_123 */
      id: string | null
      /**
       * @example api_key
       * @enum {string}
       */
      type: "user" | "api_key" | "agent" | "system" | "workflow"
    }
    AgentRun: {
      /** @example agent_profile_123 */
      agentProfileId: string | null
      /**
       * @example [
       *       "documents.parse"
       *     ]
       */
      allowedToolIdsJson: string[]
      /**
       * @example {
       *       "maxSteps": 8
       *     }
       */
      budgetJson: {
        [key: string]: unknown
      } | null
      /**
       * Format: date-time
       * @example null
       */
      canceledAt: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt: string | null
      /** @example chat_123 */
      chatId: string | null
      /** @example chatstream_123 */
      chatStreamId: string | null
      /** @example corr_123 */
      correlationId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example agent_run_123 */
      id: string
      /** @example request_123 */
      idempotencyKey: string | null
      initiatingActor: components["schemas"]["AgentActor"]
      /** @example fast */
      modelProfile: string
      /** @example Draft questionnaire answers. */
      objective: string
      /** @example org_123 */
      organizationId: string
      /**
       * @example api
       * @enum {string}
       */
      origin: "chat" | "workflow" | "cron" | "api" | "system"
      /**
       * @example {
       *       "requireApprovalForWrites": true
       *     }
       */
      policyJson: {
        [key: string]: unknown
      } | null
      /** @example req_123 */
      requestId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt: string | null
      /**
       * @example running
       * @enum {string}
       */
      status: "pending" | "running" | "waiting_for_approval" | "completed" | "failed" | "canceled"
      /** @example chatmsg_123 */
      triggerMessageId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
      /** @example null */
      workflowRunId: string | null
      /** @example workspace_123 */
      workspaceId: string | null
    }
    StartAgentRunRequest: {
      /** @example agent_profile_123 */
      agentProfileId?: string | null
      /**
       * @example [
       *       "documents.parse"
       *     ]
       */
      allowedToolIds?: string[]
      /**
       * @example {
       *       "requireApprovalForWrites": true
       *     }
       */
      approvalPolicyJson?: {
        [key: string]: unknown
      } | null
      /**
       * @example {
       *       "maxSteps": 8
       *     }
       */
      budgetJson?: {
        [key: string]: unknown
      } | null
      /** @example chat_123 */
      chatId?: string | null
      /** @example chatstream_123 */
      chatStreamId?: string | null
      /** @example corr_123 */
      correlationId?: string | null
      /** @example request_123 */
      idempotencyKey?: string | null
      /** @example fast */
      modelProfile?: string | null
      /** @example Draft questionnaire answers. */
      objective: string
      /**
       * @example api
       * @enum {string}
       */
      origin: "chat" | "workflow" | "cron" | "api" | "system"
      /**
       * @example [
       *       "documents:read"
       *     ]
       */
      permissions?: string[]
      /**
       * @example {
       *       "mode": "read_only"
       *     }
       */
      policyJson?: {
        [key: string]: unknown
      } | null
      /** @example req_123 */
      requestId?: string | null
      /** @example chatmsg_123 */
      triggerMessageId?: string | null
      /** @example null */
      workflowRunId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    AgentRunListResponse: {
      /** @example null */
      nextCursor: string | null
      runs: components["schemas"]["AgentRun"][]
      /** @example 1 */
      total: number
    }
    FailAgentRunRequest: {
      /** @example provider_error */
      errorCode?: string | null
      /** @example Provider failed. */
      errorMessage: string
    }
    CancelAgentRunRequest: {
      /** @example user_canceled */
      errorCode?: string | null
      /** @example User canceled run. */
      errorMessage?: string | null
    }
    AgentRunStep: {
      /** @example agent_run_123 */
      agentRunId: string
      /** @example aigen_123 */
      aiGenerationId: string | null
      /** @example null */
      approvalRequestId: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example agent_step_123 */
      id: string
      /**
       * @example tool_call
       * @enum {string}
       */
      kind:
        | "model_call"
        | "tool_call"
        | "tool_result"
        | "approval"
        | "artifact"
        | "message"
        | "system"
      /**
       * @example {
       *       "provider": "fake"
       *     }
       */
      metadataJson: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /** @example 1 */
      sequence: number
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt: string | null
      /**
       * @example completed
       * @enum {string}
       */
      status: "pending" | "running" | "completed" | "failed" | "skipped"
      /** @example Fetched document chunks. */
      summary: string | null
      /** @example Fetch evidence */
      title: string
      /** @example agent_tool_123 */
      toolInvocationId: string | null
      /** @example workspace_123 */
      workspaceId: string | null
    }
    RecordAgentStepRequest: {
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /** @example null */
      approvalRequestId?: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt?: string | null
      /** @example null */
      errorCode?: string | null
      /** @example null */
      errorMessage?: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt?: string | null
      /**
       * @example tool_call
       * @enum {string}
       */
      kind:
        | "model_call"
        | "tool_call"
        | "tool_result"
        | "approval"
        | "artifact"
        | "message"
        | "system"
      /**
       * @example {
       *       "provider": "fake"
       *     }
       */
      metadataJson?: {
        [key: string]: unknown
      } | null
      /** @example 1 */
      sequence: number
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt?: string | null
      /**
       * @example completed
       * @enum {string}
       */
      status: "pending" | "running" | "completed" | "failed" | "skipped"
      /** @example Fetched document chunks. */
      summary?: string | null
      /** @example Fetch evidence */
      title: string
      /** @example agent_tool_123 */
      toolInvocationId?: string | null
    }
    AgentToolInvocation: {
      /** @example agent_run_123 */
      agentRunId: string
      /** @example aigen_123 */
      aiGenerationId: string | null
      /** @example true */
      approvalRequired: boolean
      /**
       * Format: date-time
       * @example null
       */
      canceledAt: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /**
       * Format: date-time
       * @example null
       */
      deniedAt: string | null
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example agent_tool_123 */
      id: string
      /** @example sha256:input */
      inputHash: string | null
      /** @example org_123 */
      organizationId: string
      /** @example sha256:output */
      outputHash: string | null
      /**
       * @example {
       *       "documentId": "doc_123"
       *     }
       */
      redactedInputJson: {
        [key: string]: unknown
      } | null
      /** @example null */
      redactedOutputJson: {
        [key: string]: unknown
      } | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt: string | null
      /**
       * @example waiting_for_approval
       * @enum {string}
       */
      status:
        | "pending"
        | "waiting_for_approval"
        | "running"
        | "completed"
        | "failed"
        | "denied"
        | "canceled"
      /** @example call_123 */
      toolCallId: string | null
      /** @example documents.parse */
      toolId: string
      /** @example parseDocument */
      toolName: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
      /** @example workspace_123 */
      workspaceId: string | null
    }
    RecordAgentToolInvocationRequest: {
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /** @example true */
      approvalRequired?: boolean
      /**
       * Format: date-time
       * @example null
       */
      canceledAt?: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt?: string | null
      /**
       * Format: date-time
       * @example null
       */
      deniedAt?: string | null
      /** @example null */
      errorCode?: string | null
      /** @example null */
      errorMessage?: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt?: string | null
      /**
       * @example {
       *       "documentId": "doc_123"
       *     }
       */
      input?: unknown
      /** @example sha256:input */
      inputHash?: string | null
      /**
       * @example {
       *       "ok": true
       *     }
       */
      output?: unknown
      /** @example sha256:output */
      outputHash?: string | null
      /**
       * @example {
       *       "documentId": "doc_123"
       *     }
       */
      redactedInputJson?: {
        [key: string]: unknown
      } | null
      /** @example null */
      redactedOutputJson?: {
        [key: string]: unknown
      } | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt?: string | null
      /**
       * @example waiting_for_approval
       * @enum {string}
       */
      status?:
        | "pending"
        | "waiting_for_approval"
        | "running"
        | "completed"
        | "failed"
        | "denied"
        | "canceled"
      /** @example call_123 */
      toolCallId?: string | null
      /** @example documents.parse */
      toolId: string
      /** @example parseDocument */
      toolName?: string
    }
    AgentArtifact: {
      /** @example agent_run_123 */
      agentRunId: string
      /** @example document_summary */
      artifactType: string
      /** @example chatmsg_123 */
      chatMessageId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example doc_123 */
      documentId: string | null
      /** @example agent_artifact_123 */
      id: string
      /** @example Draft answers */
      label: string | null
      /**
       * @example {
       *       "source": "agent"
       *     }
       */
      metadataJson: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /** @example doc_123 */
      resourceId: string
      /** @example document */
      resourceType: string
      /** @example stobj_123 */
      storageObjectId: string | null
      /** @example workspace_123 */
      workspaceId: string | null
    }
    RecordAgentArtifactRequest: {
      /** @example document_summary */
      artifactType: string
      /** @example chatmsg_123 */
      chatMessageId?: string | null
      /** @example doc_123 */
      documentId?: string | null
      /** @example Draft answers */
      label?: string | null
      /**
       * @example {
       *       "source": "agent"
       *     }
       */
      metadataJson?: {
        [key: string]: unknown
      } | null
      /** @example doc_123 */
      resourceId: string
      /** @example document */
      resourceType: string
      /** @example stobj_123 */
      storageObjectId?: string | null
    }
    AgentApprovalRequest: {
      /** @example agent_run_123 */
      agentRunId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /**
       * Format: date-time
       * @example null
       */
      expiresAt: string | null
      /** @example agent_approval_123 */
      id: string
      /**
       * @example {
       *       "channel": "api"
       *     }
       */
      metadataJson: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /** @example Tool modifies external state. */
      reason: string
      requestedByActor: components["schemas"]["AgentActor"]
      /**
       * Format: date-time
       * @example null
       */
      resolvedAt: string | null
      /** @example null */
      resolvedByUserId: string | null
      /**
       * @example pending
       * @enum {string}
       */
      status: "pending" | "approved" | "denied" | "expired" | "canceled"
      /** @example agent_tool_123 */
      toolInvocationId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
      /** @example workspace_123 */
      workspaceId: string | null
    }
    RequestAgentApprovalRequest: {
      /**
       * Format: date-time
       * @example null
       */
      expiresAt?: string | null
      /**
       * @example {
       *       "channel": "api"
       *     }
       */
      metadataJson?: {
        [key: string]: unknown
      } | null
      /** @example Tool modifies external state. */
      reason: string
      /** @example agent_tool_123 */
      toolInvocationId?: string | null
    }
    RequestAgentToolApprovalResponse: {
      approval: components["schemas"]["AgentApprovalRequest"]
      toolInvocation: components["schemas"]["AgentToolInvocation"]
    }
    RequestAgentToolApprovalRequest: {
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /**
       * Format: date-time
       * @example null
       */
      expiresAt?: string | null
      /**
       * @example {
       *       "documentId": "doc_123"
       *     }
       */
      input?: unknown
      /** @example sha256:input */
      inputHash?: string | null
      /**
       * @example {
       *       "channel": "api"
       *     }
       */
      metadataJson?: {
        [key: string]: unknown
      } | null
      /** @example Tool modifies external state. */
      reason: string
      /**
       * @example {
       *       "documentId": "doc_123"
       *     }
       */
      redactedInputJson?: {
        [key: string]: unknown
      } | null
      /** @example call_123 */
      toolCallId: string
      /** @example documents.parse */
      toolId: string
      /** @example parseDocument */
      toolName?: string
    }
    ResolveAgentApprovalRequest: {
      /** @example user_123 */
      resolvedByUserId?: string | null
      /**
       * @example approved
       * @enum {string}
       */
      status: "approved" | "denied" | "expired" | "canceled"
    }
    GenerateAiTextResponse: {
      generation: components["schemas"]["AiGeneration"]
      /** @example Generated response text. */
      text: string
    }
    AiGeneration: {
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      completedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example aigen_123 */
      id: string
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      inputHash: string | null
      /** @example 12 */
      inputTokens: number | null
      /** @example 128 */
      latencyMs: number | null
      /**
       * @example fake
       * @enum {string}
       */
      mode: "fake" | "recorded" | "live"
      /** @example fake-model */
      model: string
      /** @example default */
      modelProfile: string
      /**
       * @example generate_text
       * @enum {string}
       */
      operationKind: "generate_text" | "generate_object"
      /** @example org_123 */
      organizationId: string
      /** @example 018944b200e48d3acd1a5fb0f9e0a0ff1d8641579c636e84839fc78f30ce2c2e */
      outputHash: string | null
      /** @example 8 */
      outputTokens: number | null
      /** @example fake */
      provider: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt: string | null
      /**
       * @example completed
       * @enum {string}
       */
      status: "pending" | "completed" | "failed"
      /** @example 20 */
      totalTokens: number | null
      /** @example workspace_123 */
      workspaceId: string | null
    }
    GenerateAiTextRequest: {
      /** @example corr_123 */
      correlationId?: string | null
      /** @example default */
      modelProfile?: string
      /** @example org_123 */
      organizationId: string
      /** @example Summarize this evidence packet in one sentence. */
      prompt: string
      /** @example req_123 */
      requestId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    Chat: {
      /**
       * Format: date-time
       * @example null
       */
      archivedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      createdByActor: components["schemas"]["ChatActor"]
      /** @example null */
      forkedFromChatId: string | null
      /** @example chat_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /**
       * @example user
       * @enum {string}
       */
      origin: "user" | "agent" | "workflow" | "system"
      /** @example user_123 */
      ownerUserId: string
      /**
       * @example active
       * @enum {string}
       */
      status: "active" | "archived"
      /** @example Questionnaire intake */
      title: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
      /**
       * @example private
       * @enum {string}
       */
      visibility: "private" | "organization"
      /** @example workspace_123 */
      workspaceId: string | null
    }
    ChatActor: {
      /** @example key_123 */
      id: string | null
      /**
       * @example api_key
       * @enum {string}
       */
      type: "user" | "api_key" | "agent" | "system" | "workflow"
    }
    CreateChatRequest: {
      /** @example null */
      forkedFromChatId?: string | null
      /**
       * @example user
       * @enum {string}
       */
      origin?: "user" | "agent" | "workflow" | "system"
      /** @example user_123 */
      ownerUserId: string
      /** @example Questionnaire intake */
      title: string
      /**
       * @description Visibility for the created chat. Organization-scoped API-key calls default to organization visibility when omitted.
       * @example organization
       * @enum {string}
       */
      visibility?: "private" | "organization"
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    ChatListResponse: {
      chats: components["schemas"]["Chat"][]
      /** @example 1 */
      total: number
    }
    ChatParticipant: {
      /** @example agent_profile_123 */
      agentProfileId: string | null
      /** @example chat_123 */
      chatId: string
      /** @example Review assistant */
      displayName: string | null
      /** @example chatpart_123 */
      id: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      joinedAt: string
      /**
       * Format: date-time
       * @example null
       */
      leftAt: string | null
      /** @example org_123 */
      organizationId: string
      /**
       * @example user
       * @enum {string}
       */
      participantType: "user" | "assistant" | "agent" | "system"
      /** @example user_123 */
      userId: string | null
      /** @example workspace_123 */
      workspaceId: string | null
    }
    AddChatParticipantRequest: {
      /** @example agent_profile_123 */
      agentProfileId?: string | null
      /** @example Review assistant */
      displayName?: string | null
      /**
       * @example user
       * @enum {string}
       */
      participantType: "user" | "assistant" | "agent" | "system"
      /** @example user_123 */
      userId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    ChatMessage: {
      /** @example null */
      agentRunId: string | null
      /** @example aigen_123 */
      aiGenerationId: string | null
      /** @example chat_123 */
      chatId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      createdByActor: components["schemas"]["ChatActor"]
      /** @example chatmsg_123 */
      id: string
      /**
       * @example {
       *       "channel": "api"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /**
       * @example [
       *       {
       *         "text": "Summarize this document.",
       *         "type": "text"
       *       }
       *     ]
       */
      parts: ({
        /** @example text */
        type: string
      } & {
        [key: string]: unknown
      })[]
      /**
       * @example user
       * @enum {string}
       */
      role: "user" | "assistant" | "system" | "agent" | "tool"
      /**
       * @example human
       * @enum {string}
       */
      source: "human" | "ai" | "agent" | "system" | "tool"
      /** @example workspace_123 */
      workspaceId: string | null
    }
    PostChatMessageRequest: {
      /** @example null */
      agentRunId?: string | null
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /**
       * @example {
       *       "channel": "api"
       *     }
       */
      metadata?: {
        [key: string]: unknown
      } | null
      /**
       * @example [
       *       {
       *         "text": "Summarize this document.",
       *         "type": "text"
       *       }
       *     ]
       */
      parts: ({
        /** @example text */
        type: string
      } & {
        [key: string]: unknown
      })[]
      /**
       * @example user
       * @enum {string}
       */
      role: "user" | "assistant" | "system" | "agent" | "tool"
      /**
       * @example human
       * @enum {string}
       */
      source: "human" | "ai" | "agent" | "system" | "tool"
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    ChatMessageListResponse: {
      messages: components["schemas"]["ChatMessage"][]
      /** @example 1 */
      total: number
    }
    ChatAttachment: {
      /** @example chat_123 */
      chatId: string
      /** @example chatmsg_123 */
      chatMessageId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example chatatt_123 */
      id: string
      /** @example Policy */
      label: string | null
      /**
       * @example {
       *       "source": "upload"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /** @example doc_123 */
      resourceId: string
      /** @example document */
      resourceType: string
      /** @example stobj_123 */
      storageObjectId: string | null
      /** @example workspace_123 */
      workspaceId: string | null
    }
    AttachChatResourceRequest: {
      /** @example chatmsg_123 */
      chatMessageId: string
      /** @example Policy */
      label?: string | null
      /**
       * @example {
       *       "source": "upload"
       *     }
       */
      metadata?: {
        [key: string]: unknown
      } | null
      /** @example doc_123 */
      resourceId: string
      /** @example document */
      resourceType: string
      /** @example stobj_123 */
      storageObjectId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    ChatCitation: {
      /** @example chat_123 */
      chatId: string
      /** @example chatmsg_123 */
      chatMessageId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example docchunk_123 */
      documentChunkId: string | null
      /** @example doc_123 */
      documentId: string | null
      /** @example docspan_123 */
      documentSourceSpanId: string | null
      /** @example chatcite_123 */
      id: string
      /**
       * @example {
       *       "confidence": "high"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /** @example 0 */
      partIndex: number | null
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      quoteHash: string | null
      /** @example docchunk_123 */
      resourceId: string
      /** @example document_chunk */
      resourceType: string
      /** @example workspace_123 */
      workspaceId: string | null
    }
    RecordChatCitationRequest: {
      /** @example chatmsg_123 */
      chatMessageId: string
      /** @example docchunk_123 */
      documentChunkId?: string | null
      /** @example doc_123 */
      documentId?: string | null
      /** @example docspan_123 */
      documentSourceSpanId?: string | null
      /**
       * @example {
       *       "confidence": "high"
       *     }
       */
      metadata?: {
        [key: string]: unknown
      } | null
      /** @example 0 */
      partIndex?: number | null
      /** @example ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1 */
      quoteHash?: string | null
      /** @example docchunk_123 */
      resourceId: string
      /** @example document_chunk */
      resourceType: string
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    ChatStream: {
      /** @example agent_run_123 */
      agentRunId: string | null
      /** @example aigen_123 */
      aiGenerationId: string | null
      /**
       * Format: date-time
       * @example null
       */
      canceledAt: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt: string | null
      /** @example chat_123 */
      chatId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example chatstream_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example chatmsg_123 */
      responseMessageId: string | null
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      startedAt: string | null
      /**
       * @example streaming
       * @enum {string}
       */
      status: "pending" | "streaming" | "completed" | "failed" | "canceled"
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      updatedAt: string
      /** @example workspace_123 */
      workspaceId: string | null
    }
    StartChatStreamRequest: {
      /** @example agent_run_123 */
      agentRunId?: string | null
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    CompleteChatStreamRequest: {
      /** @example chatmsg_123 */
      responseMessageId: string
    }
    FailChatStreamRequest: {
      /** @example provider_error */
      errorCode?: string | null
      /** @example Provider failed. */
      errorMessage: string
    }
    ConnectorConnection: {
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      createdAt: string
      /** @example user_123 */
      createdByUserId: string | null
      credentialRef: components["schemas"]["ConnectorCredentialRef"]
      /** @example Security Drive */
      displayName: string
      /** @example mock_account */
      externalAccountId: string | null
      /** @example Mock connector fixture provider is reachable. */
      healthMessage: string | null
      /**
       * @example healthy
       * @enum {string}
       */
      healthStatus: "unknown" | "healthy" | "unhealthy"
      /** @example conn_123 */
      id: string
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      lastHealthCheckedAt: string | null
      /**
       * @example {
       *       "fixtureVersion": "mock-fixture-v1"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /**
       * @example mock
       * @enum {string}
       */
      providerId: "mock" | "google_drive"
      /**
       * @example active
       * @enum {string}
       */
      status: "pending" | "active" | "unhealthy" | "disabled" | "deleted"
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      updatedAt: string
    }
    ConnectorCredentialRef: {
      /** @example mock_fixture */
      id: string
      /**
       * @example test_fixture
       * @enum {string}
       */
      type: "better_auth_account" | "credential_vault" | "test_fixture"
    }
    CreateConnectorConnectionRequest: {
      credentialRef: components["schemas"]["ConnectorCredentialRef"]
      /** @example Security Drive */
      displayName: string
      /** @example mock_account */
      externalAccountId?: string | null
      /**
       * @example {
       *       "fixtureVersion": "mock-fixture-v1"
       *     }
       */
      metadata?: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /**
       * @example mock
       * @enum {string}
       */
      providerId: "mock" | "google_drive"
    }
    ConnectorConnectionListResponse: {
      connections: components["schemas"]["ConnectorConnection"][]
      /** @example 1 */
      total: number
    }
    CheckConnectorConnectionHealthRequest: {
      /** @example org_123 */
      organizationId: string
    }
    ConnectorSyncJob: {
      /** @example 0 */
      artifactCount: number
      /**
       * Format: date-time
       * @example null
       */
      canceledAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      completedAt: string | null
      /** @example conn_123 */
      connectionId: string
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      createdAt: string
      /** @example mock_fixture_cursor */
      cursorKey: string | null
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /**
       * Format: date-time
       * @example null
       */
      failedAt: string | null
      /** @example connsync_123 */
      id: string
      /**
       * @example {
       *       "fixtureVersion": "mock-fixture-v1"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /**
       * @example incremental
       * @enum {string}
       */
      mode: "incremental" | "full"
      /** @example org_123 */
      organizationId: string
      /**
       * @example mock
       * @enum {string}
       */
      providerId: "mock" | "google_drive"
      /** @example 2 */
      resourceCount: number
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      startedAt: string
      /**
       * @example completed
       * @enum {string}
       */
      status: "running" | "completed" | "failed" | "canceled"
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      updatedAt: string
    }
    StartConnectorSyncRequest: {
      /** @example mock_fixture_cursor */
      cursorKey?: string | null
      /**
       * @example {
       *       "fixtureVersion": "mock-fixture-v1"
       *     }
       */
      metadata?: {
        [key: string]: unknown
      } | null
      /**
       * @example incremental
       * @enum {string}
       */
      mode: "incremental" | "full"
      /** @example org_123 */
      organizationId: string
    }
    ConnectorExternalResourceListResponse: {
      resources: components["schemas"]["ConnectorExternalResource"][]
      /** @example 2 */
      total: number
    }
    ConnectorExternalResource: {
      /** @example 512 */
      byteSize: number | null
      /** @example sha256:fixture */
      checksumSha256: string | null
      /** @example conn_123 */
      connectionId: string
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      createdAt: string
      /** @example Security Policy.md */
      displayName: string
      /** @example connres_123 */
      id: string
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      lastSeenAt: string
      /**
       * @example {
       *       "fixtureVersion": "mock-fixture-v1"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /** @example text/markdown */
      mimeType: string | null
      /** @example org_123 */
      organizationId: string
      /** @example null */
      parentProviderResourceId: string | null
      /**
       * @example mock
       * @enum {string}
       */
      providerId: "mock" | "google_drive"
      /**
       * Format: date-time
       * @example 2026-01-15T12:00:00.000Z
       */
      providerModifiedAt: string | null
      /** @example mock_file_security_policy */
      providerResourceId: string
      /** @example rev_001 */
      providerVersion: string | null
      /** @example file */
      resourceType: string
      /**
       * @example active
       * @enum {string}
       */
      status: "active" | "deleted" | "unavailable"
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      updatedAt: string
      /** @example https://mock.connectors.local/resources/mock_file_security_policy */
      webUrl: string | null
    }
    FetchConnectorArtifactResponse: {
      artifact: components["schemas"]["ConnectorExternalArtifact"]
      /** @example null */
      contentBase64: string | null
      /**
       * @example # Security Policy
       *
       *     All customer data is encrypted.
       */
      contentText: string | null
    }
    ConnectorExternalArtifact: {
      /** @example 512 */
      byteSize: number
      /** @example sha256:fixture */
      checksumSha256: string | null
      /** @example conn_123 */
      connectionId: string
      /** @example text/markdown */
      contentType: string
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      createdAt: string
      /** @example null */
      errorCode: string | null
      /** @example null */
      errorMessage: string | null
      /** @example connres_123 */
      externalResourceId: string
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      fetchedAt: string
      /** @example connart_123 */
      id: string
      /**
       * @example source
       * @enum {string}
       */
      kind: "source" | "export" | "metadata"
      /**
       * @example {
       *       "fixtureVersion": "mock-fixture-v1"
       *     }
       */
      metadata: {
        [key: string]: unknown
      } | null
      /** @example org_123 */
      organizationId: string
      /** @example Security Policy.md */
      originalFilename: string | null
      /**
       * @example mock
       * @enum {string}
       */
      providerId: "mock" | "google_drive"
      /** @example rev_001 */
      providerVersion: string | null
      /**
       * @example available
       * @enum {string}
       */
      status: "available" | "failed" | "deleted"
      /** @example connsync_123 */
      syncJobId: string | null
      /**
       * Format: date-time
       * @example 2026-05-26T00:00:00.000Z
       */
      updatedAt: string
    }
    FetchConnectorArtifactRequest: {
      /**
       * @example source
       * @enum {string}
       */
      kind?: "source" | "export" | "metadata"
      /** @example org_123 */
      organizationId: string
      /** @example connsync_123 */
      syncJobId?: string | null
    }
    MaterializeConnectorArtifactResponse: {
      artifact: components["schemas"]["ConnectorExternalArtifact"]
      documentVersion: components["schemas"]["DocumentVersion"]
      storageObject: components["schemas"]["DocumentStorageObject"]
    }
    ConnectorMaterializationErrorResponse:
      | components["schemas"]["ErrorResponse"]
      | {
          /**
           * @example CONNECTOR_MATERIALIZATION_FAILED
           * @enum {string}
           */
          code:
            | "CONNECTOR_MATERIALIZATION_FAILED"
            | "CONNECTOR_MATERIALIZATION_FORBIDDEN"
            | "CONNECTOR_MATERIALIZATION_TARGET_NOT_FOUND"
          details: components["schemas"]["ConnectorMaterializationErrorDetails"]
          /** @example Connector materialization failed: uploadStorageObject. */
          error: string
        }
    ConnectorMaterializationErrorDetails: {
      /**
       * @description The reserved storage object that must be reconciled before retrying the materialization.
       * @example obj_123
       */
      storageObjectId: string
    }
    MaterializeConnectorArtifactRequest: {
      /** @example doc_123 */
      documentId: string
      /**
       * @example source
       * @enum {string}
       */
      kind?: "source" | "export" | "metadata"
      /** @example org_123 */
      organizationId: string
      /** @example connsync_123 */
      syncJobId?: string | null
    }
    BillingCheckoutSession: {
      /** @example billing_customer_123 */
      billingCustomerId: string
      /**
       * Format: uri
       * @example https://app.example.com/billing/cancel
       */
      cancelUrl: string
      /**
       * Format: uri
       * @example https://checkout.stripe.com/c/pay/cs_test_123
       */
      checkoutUrl: string | null
      /**
       * Format: date-time
       * @example null
       */
      completedAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-22T00:00:00.000Z
       */
      createdAt: string
      /**
       * Format: date-time
       * @example null
       */
      expiresAt: string | null
      /** @example billing_checkout_123 */
      id: string
      /** @example harness:billing.checkout_session.create:org_123:billing_checkout_123 */
      idempotencyKey: string | null
      /**
       * @example subscription
       * @enum {string}
       */
      mode: "payment" | "subscription" | "setup"
      /** @example org_123 */
      organizationId: string
      /**
       * @example stripe
       * @enum {string}
       */
      provider: "stripe"
      /** @example cs_test_123 */
      providerCheckoutSessionId: string | null
      /**
       * @example pending
       * @enum {string}
       */
      status: "pending" | "completed" | "expired" | "canceled" | "failed"
      /**
       * Format: uri
       * @example https://app.example.com/billing/success
       */
      successUrl: string
      /**
       * Format: date-time
       * @example 2026-05-22T00:00:00.000Z
       */
      updatedAt: string
    }
    CreateBillingCheckoutSessionRequest: {
      /**
       * Format: uri
       * @example https://app.example.com/billing/cancel
       */
      cancelUrl: string
      /**
       * Format: email
       * @example billing@example.com
       */
      customerEmail?: string | null
      /** @example Example Inc. */
      customerName?: string | null
      /** @example org_123 */
      organizationId: string
      /**
       * Format: uri
       * @example https://app.example.com/billing/success
       */
      successUrl: string
    }
    BillingStatus: {
      access: {
        /** @example true */
        active: boolean
        /**
         * @example active_subscription
         * @enum {string}
         */
        reason: "active_subscription" | "inactive_subscription" | "no_subscription"
      }
      customer: components["schemas"]["BillingCustomer"]
      subscription: components["schemas"]["BillingSubscription"]
    }
    BillingCustomer: {
      /**
       * Format: date-time
       * @example 2026-05-22T00:00:00.000Z
       */
      createdAt: string
      /** @example billing@example.com */
      email: string | null
      /** @example billing_customer_123 */
      id: string
      /** @example Example Inc. */
      name: string | null
      /** @example org_123 */
      organizationId: string
      /**
       * @example stripe
       * @enum {string}
       */
      provider: "stripe"
      /** @example cus_123 */
      providerCustomerId: string
      /**
       * @example active
       * @enum {string}
       */
      status: "active" | "archived"
      /**
       * Format: date-time
       * @example 2026-05-22T00:00:00.000Z
       */
      updatedAt: string
    } | null
    BillingSubscription: {
      /** @example billing_customer_123 */
      billingCustomerId: string | null
      /** @example false */
      cancelAtPeriodEnd: boolean
      /**
       * Format: date-time
       * @example null
       */
      canceledAt: string | null
      /**
       * Format: date-time
       * @example 2026-05-22T00:00:00.000Z
       */
      createdAt: string
      /**
       * Format: date-time
       * @example 2026-07-01T00:00:00.000Z
       */
      currentPeriodEnd: string | null
      /**
       * Format: date-time
       * @example 2026-06-01T00:00:00.000Z
       */
      currentPeriodStart: string | null
      /** @example billing_subscription_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /**
       * @example stripe
       * @enum {string}
       */
      provider: "stripe"
      /** @example price_123 */
      providerPriceId: string | null
      /** @example sub_123 */
      providerSubscriptionId: string
      /**
       * @example active
       * @enum {string}
       */
      status:
        | "incomplete"
        | "incomplete_expired"
        | "trialing"
        | "active"
        | "past_due"
        | "canceled"
        | "unpaid"
        | "paused"
      /**
       * Format: date-time
       * @example null
       */
      trialEnd: string | null
      /**
       * Format: date-time
       * @example null
       */
      trialStart: string | null
      /**
       * Format: date-time
       * @example 2026-05-22T00:00:00.000Z
       */
      updatedAt: string
    } | null
    StripeWebhookSync: {
      /** @example evt_123 */
      eventId: string
      /** @example checkout.session.completed */
      eventType: string
      /** @example true */
      handled: boolean
      /**
       * @example true
       * @enum {boolean}
       */
      received: true
    }
    Dashboard: {
      membershipRole: string | null
      organizationId: string
      recentActivity: components["schemas"]["DashboardActivity"][]
      /** @enum {string} */
      setupState: "needs_workspace" | "workspace_ready"
      workspaces: {
        recent: components["schemas"]["DashboardWorkspace"][]
        total: number
      }
    }
    DashboardActivity: {
      action: string
      id: string
      /** Format: date-time */
      occurredAt: string
      /** @enum {string} */
      outcome: "success" | "failure" | "denied" | "skipped"
      resourceId: string
      resourceType: string
    }
    DashboardWorkspace: {
      id: string
      name: string
      slug: string
      /** Format: date-time */
      updatedAt: string
    }
  }
  responses: never
  parameters: never
  requestBodies: never
  headers: never
  pathItems: never
}
export type $defs = Record<string, never>
export interface operations {
  getHealth: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The API process is healthy. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["HealthResponse"]
        }
      }
    }
  }
  getReady: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The API is ready to serve requests. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ReadinessResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getIdentity: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Identity module metadata. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["IdentityOverviewResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getApiKeyContext: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The verified API key actor context. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ApiActorContextResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getSessionActorContext: {
    parameters: {
      query?: {
        /** @description Require the session's active organization to match this organization id. */
        organizationId?: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The validated browser session actor context. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["SessionActorContextResponse"]
        }
      }
      /** @description The request has no valid browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The session has no active membership in the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The browser session could not be resolved. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getApplicationSessionContext: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The signed-in application identity and organization context. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ApplicationSessionContextResponse"]
        }
      }
      /** @description The request has no valid browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The session is not authorized for its active organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The application session context could not be resolved. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listOrganizationApiKeys: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Redacted API keys for the active organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["OrganizationApiKeyListResponse"]
        }
      }
      /** @description A valid browser session is required. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The membership cannot read API keys. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description API key settings are unavailable. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createOrganizationApiKey: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: {
      content: {
        "application/json": components["schemas"]["CreateOrganizationApiKeyRequest"]
      }
    }
    responses: {
      /** @description Created API key with its one-time raw secret. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["CreatedOrganizationApiKeyResponse"]
        }
      }
      /** @description The API key request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description A valid browser session is required. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The membership cannot create API keys. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description API key creation failed. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  updateOrganizationApiKey: {
    parameters: {
      query?: never
      header?: never
      path: {
        keyId: string
      }
      cookie?: never
    }
    requestBody?: {
      content: {
        "application/json": components["schemas"]["UpdateOrganizationApiKeyRequest"]
      }
    }
    responses: {
      /** @description Updated API key metadata. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["OrganizationApiKeyResponse"]
        }
      }
      /** @description The API key update is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description A valid browser session is required. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The membership cannot update API keys. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key does not belong to the active organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description API key update failed. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  revokeOrganizationApiKey: {
    parameters: {
      query?: never
      header?: never
      path: {
        keyId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Revoked API key metadata. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["OrganizationApiKeyResponse"]
        }
      }
      /** @description A valid browser session is required. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The membership cannot revoke API keys. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key does not belong to the active organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description API key revocation failed. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listWorkspaces: {
    parameters: {
      query?: {
        organizationId?: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Workspaces for the current organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["WorkspaceListResponse"]
        }
      }
      /** @description The request is missing a valid API key or browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createWorkspace: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateWorkspaceRequest"]
      }
    }
    responses: {
      /** @description The created workspace. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Workspace"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key or browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot create workspaces for the organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getWorkspace: {
    parameters: {
      query?: never
      header?: never
      path: {
        workspaceId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested workspace. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Workspace"]
        }
      }
      /** @description The request is missing a valid API key or browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  deleteWorkspace: {
    parameters: {
      query?: never
      header?: never
      path: {
        workspaceId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The workspace was deleted. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["DeleteWorkspaceResponse"]
        }
      }
      /** @description The request is missing a valid API key or browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot delete workspaces for the organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  updateWorkspace: {
    parameters: {
      query?: never
      header?: never
      path: {
        workspaceId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["UpdateWorkspaceRequest"]
      }
    }
    responses: {
      /** @description The updated workspace. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Workspace"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key or browser session. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot update workspaces for the organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The workspace operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createDocument: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateDocumentRequest"]
      }
    }
    responses: {
      /** @description The created document. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Document"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createTextDocumentVersion: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateTextDocumentVersionRequest"]
      }
    }
    responses: {
      /** @description The created text document version. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["DocumentVersion"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  reserveTextDocumentUpload: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["ReserveTextDocumentUploadRequest"]
      }
    }
    responses: {
      /** @description The reserved text-family upload storage object. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ReserveTextDocumentUploadResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createUploadedTextDocumentVersion: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateUploadedTextDocumentVersionRequest"]
      }
    }
    responses: {
      /** @description The created upload-backed text-family document version. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["UploadedTextDocumentVersionResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  finalizeUploadedTextDocumentVersion: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["FinalizeUploadedTextDocumentVersionRequest"]
      }
    }
    responses: {
      /** @description The finalized upload-backed text-family document version. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["UploadedTextDocumentVersionResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  parseTextDocumentVersion: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentVersionId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["ParseTextDocumentVersionRequest"]
      }
    }
    responses: {
      /** @description The completed parse run and chunks. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ParseTextDocumentVersionResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document transition conflicts with current document state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  parseUploadedTextDocumentVersion: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentVersionId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["ParseUploadedTextDocumentVersionRequest"]
      }
    }
    responses: {
      /** @description The completed uploaded text-family parse run and chunks. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ParseTextDocumentVersionResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document transition conflicts with current document state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  parseStorageBackedTextDocumentVersion: {
    parameters: {
      query?: never
      header?: never
      path: {
        documentVersionId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["ParseStorageBackedTextDocumentVersionRequest"]
      }
    }
    responses: {
      /** @description The completed storage-backed text-family parse run and chunks. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ParseTextDocumentVersionResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document transition conflicts with current document state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listDocumentVersionChunks: {
    parameters: {
      query: {
        limit?: number
        organizationId: string
      }
      header?: never
      path: {
        documentVersionId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Chunks for a document version. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["DocumentChunkListResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested document or storage resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The document operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listEvidenceClaims: {
    parameters: {
      query: {
        limit?: number
        organizationId: string
        sourceResourceId?: string
        sourceResourceType?: string
        supportStatus?:
          | "unassessed"
          | "supported"
          | "partially_supported"
          | "unsupported"
          | "contradicted"
        workspaceId?: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Evidence claims for the organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceClaimListResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createEvidenceClaim: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateEvidenceClaimRequest"]
      }
    }
    responses: {
      /** @description The created evidence claim. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceClaim"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getEvidenceClaim: {
    parameters: {
      query: {
        organizationId: string
      }
      header?: never
      path: {
        evidenceClaimId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested evidence claim. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceClaim"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested evidence resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getEvidenceClaimBundle: {
    parameters: {
      query: {
        organizationId: string
      }
      header?: never
      path: {
        evidenceClaimId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested evidence claim bundle. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceClaimBundle"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested evidence resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listEvidenceCitations: {
    parameters: {
      query: {
        organizationId: string
        limit?: number
      }
      header?: never
      path: {
        evidenceClaimId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Evidence citations for the claim. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceCitationListResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested evidence resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  attachEvidenceCitation: {
    parameters: {
      query?: never
      header?: never
      path: {
        evidenceClaimId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["AttachEvidenceCitationRequest"]
      }
    }
    responses: {
      /** @description The attached evidence citation. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceCitation"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested evidence resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  updateEvidenceSupportStatus: {
    parameters: {
      query?: never
      header?: never
      path: {
        evidenceClaimId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["UpdateEvidenceSupportStatusRequest"]
      }
    }
    responses: {
      /** @description The updated evidence claim. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["EvidenceClaim"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested evidence resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The evidence operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listExports: {
    parameters: {
      query: {
        limit?: number
        organizationId: string
        workspaceId?: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Export artifacts for the organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ExportListResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createExport: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateExportRequest"]
      }
    }
    responses: {
      /** @description The created export artifact. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ExportArtifact"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested export source resource does not exist for the current organization or workspace. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export storage operation failed. */
      502: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getExport: {
    parameters: {
      query: {
        organizationId: string
      }
      header?: never
      path: {
        exportId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested export artifact. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ExportArtifact"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested export artifact does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  completeExport: {
    parameters: {
      query?: never
      header?: never
      path: {
        exportId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CompleteExportRequest"]
      }
    }
    responses: {
      /** @description The completed export artifact. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ExportArtifact"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested export artifact does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation conflicts with the current export state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  failExport: {
    parameters: {
      query?: never
      header?: never
      path: {
        exportId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["FailExportRequest"]
      }
    }
    responses: {
      /** @description The failed export artifact. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ExportArtifact"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested export artifact does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation conflicts with the current export state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The export operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createAgentProfile: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateAgentProfileRequest"]
      }
    }
    responses: {
      /** @description The created agent profile. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentProfile"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listAgentRuns: {
    parameters: {
      query?: {
        cursor?: string
        limit?: number
        status?:
          | "pending"
          | "running"
          | "waiting_for_approval"
          | "completed"
          | "failed"
          | "canceled"
        workspaceId?: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Agent runs for the API key organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentRunListResponse"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  startAgentRun: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartAgentRunRequest"]
      }
    }
    responses: {
      /** @description The started agent run. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["StartAgentRunResponse"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getAgentRun: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested agent run. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentRun"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  completeAgentRun: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The completed agent run. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentRun"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  failAgentRun: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["FailAgentRunRequest"]
      }
    }
    responses: {
      /** @description The failed agent run. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentRun"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  cancelAgentRun: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CancelAgentRunRequest"]
      }
    }
    responses: {
      /** @description The canceled agent run. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentRun"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  recordAgentStep: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RecordAgentStepRequest"]
      }
    }
    responses: {
      /** @description The recorded agent run step. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentRunStep"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  recordAgentToolInvocation: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RecordAgentToolInvocationRequest"]
      }
    }
    responses: {
      /** @description The recorded agent tool invocation. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentToolInvocation"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  recordAgentArtifact: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RecordAgentArtifactRequest"]
      }
    }
    responses: {
      /** @description The recorded agent artifact. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentArtifact"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  requestAgentApproval: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RequestAgentApprovalRequest"]
      }
    }
    responses: {
      /** @description The requested agent approval. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentApprovalRequest"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  requestAgentToolApproval: {
    parameters: {
      query?: never
      header?: never
      path: {
        agentRunId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RequestAgentToolApprovalRequest"]
      }
    }
    responses: {
      /** @description The requested agent tool approval. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["RequestAgentToolApprovalResponse"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  resolveAgentApproval: {
    parameters: {
      query?: never
      header?: never
      path: {
        approvalRequestId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["ResolveAgentApprovalRequest"]
      }
    }
    responses: {
      /** @description The resolved agent approval. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["AgentApprovalRequest"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped agents. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested agent transition conflicts with current agent state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The agent operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  generateAiText: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["GenerateAiTextRequest"]
      }
    }
    responses: {
      /** @description The completed AI text generation. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["GenerateAiTextResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested AI generation resource does not exist. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The AI operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The AI provider operation failed. */
      502: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listChats: {
    parameters: {
      query?: {
        limit?: number
        ownerUserId?: string
        status?: "active" | "archived"
        visibility?: "private" | "organization"
        workspaceId?: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Chats for the API key organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatListResponse"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createChat: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateChatRequest"]
      }
    }
    responses: {
      /** @description The created chat. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Chat"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getChat: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested chat. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Chat"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  archiveChat: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The archived chat. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Chat"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  addChatParticipant: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["AddChatParticipantRequest"]
      }
    }
    responses: {
      /** @description The added chat participant. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatParticipant"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listChatMessages: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Messages for the requested chat. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatMessageListResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  postChatMessage: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["PostChatMessageRequest"]
      }
    }
    responses: {
      /** @description The posted chat message. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatMessage"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  attachChatResource: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["AttachChatResourceRequest"]
      }
    }
    responses: {
      /** @description The attached chat resource. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatAttachment"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  recordChatCitation: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RecordChatCitationRequest"]
      }
    }
    responses: {
      /** @description The recorded message citation. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatCitation"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  startChatStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartChatStreamRequest"]
      }
    }
    responses: {
      /** @description The started chat stream. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatStream"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  completeChatStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
        streamId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CompleteChatStreamRequest"]
      }
    }
    responses: {
      /** @description The completed chat stream. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatStream"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  failChatStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
        streamId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["FailChatStreamRequest"]
      }
    }
    responses: {
      /** @description The failed chat stream. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatStream"]
        }
      }
      /** @description The request is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  cancelChatStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        chatId: string
        streamId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The canceled chat stream. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ChatStream"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access organization-scoped chats. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested chat transition conflicts with current chat state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The chat operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listConnectorConnections: {
    parameters: {
      query: {
        limit?: number
        organizationId: string
        providerId?: "mock" | "google_drive"
        status?: "pending" | "active" | "unhealthy" | "disabled" | "deleted"
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Connector connections for the organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorConnectionListResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createConnectorConnection: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateConnectorConnectionRequest"]
      }
    }
    responses: {
      /** @description The created connector connection. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorConnection"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getConnectorConnection: {
    parameters: {
      query: {
        organizationId: string
      }
      header?: never
      path: {
        connectionId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested connector connection. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorConnection"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested connector resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  checkConnectorConnectionHealth: {
    parameters: {
      query?: never
      header?: never
      path: {
        connectionId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CheckConnectorConnectionHealthRequest"]
      }
    }
    responses: {
      /** @description The checked connector connection. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorConnection"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested connector resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector provider operation failed. */
      502: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  startConnectorSync: {
    parameters: {
      query?: never
      header?: never
      path: {
        connectionId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartConnectorSyncRequest"]
      }
    }
    responses: {
      /** @description The completed connector sync job. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorSyncJob"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested connector resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector provider operation failed. */
      502: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listConnectorExternalResources: {
    parameters: {
      query: {
        connectionId?: string
        limit?: number
        organizationId: string
        providerId?: "mock" | "google_drive"
        status?: "active" | "deleted" | "unavailable"
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Connector external resources for the organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorExternalResourceListResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  fetchConnectorArtifact: {
    parameters: {
      query?: never
      header?: never
      path: {
        externalResourceId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["FetchConnectorArtifactRequest"]
      }
    }
    responses: {
      /** @description The fetched connector artifact. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["FetchConnectorArtifactResponse"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested connector resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector provider operation failed. */
      502: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  materializeConnectorArtifact: {
    parameters: {
      query?: never
      header?: never
      path: {
        externalResourceId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["MaterializeConnectorArtifactRequest"]
      }
    }
    responses: {
      /** @description The materialized connector artifact. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["MaterializeConnectorArtifactResponse"]
        }
      }
      /** @description The connector materialization failed. A recovery object id is returned when reconciliation is required. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorMaterializationErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector materialization failed. A recovery object id is returned when reconciliation is required. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorMaterializationErrorResponse"]
        }
      }
      /** @description The connector materialization failed. A recovery object id is returned when reconciliation is required. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorMaterializationErrorResponse"]
        }
      }
      /** @description The connector operation conflicts with the current resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The connector materialization failed. A recovery object id is returned when reconciliation is required. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConnectorMaterializationErrorResponse"]
        }
      }
      /** @description The connector provider operation failed. */
      502: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createBillingCheckoutSession: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateBillingCheckoutSessionRequest"]
      }
    }
    responses: {
      /** @description The created Stripe-hosted billing checkout-session. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["BillingCheckoutSession"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot access the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested billing resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The payments operation conflicts with the current billing resource state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The payments operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getBillingStatus: {
    parameters: {
      query: {
        organizationId: string
      }
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The current billing status. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["BillingStatus"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description A valid API key or browser session is required. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot access billing status for the requested organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The payments operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  syncStripeWebhook: {
    parameters: {
      query?: never
      header: {
        "stripe-signature": string
      }
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": {
          [key: string]: unknown
        }
      }
    }
    responses: {
      /** @description The Stripe webhook sync result. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["StripeWebhookSync"]
        }
      }
      /** @description The request body is invalid. */
      400: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The payments operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getDashboard: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Organization-scoped dashboard read model. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Dashboard"]
        }
      }
      /** @description A valid API key or browser session is required. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The actor cannot read this organization dashboard. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The ingress rate limit was exceeded. */
      429: {
        headers: {
          /** @description Maximum requests allowed in the current window. */
          "RateLimit-Limit"?: number
          /** @description Requests remaining in the current window. */
          "RateLimit-Remaining"?: number
          /** @description Seconds until the current window resets. */
          "RateLimit-Reset"?: number
          /** @description Seconds to wait before retrying the request. */
          "Retry-After"?: number
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description Dashboard data could not be read. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The shared ingress rate-limit store is temporarily unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
}
