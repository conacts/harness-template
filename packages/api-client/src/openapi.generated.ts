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
  "/api/cron/organization-digest": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Trigger the scheduled organization digest workflow. */
    get: operations["triggerOrganizationDigestCron"]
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
  "/conversations": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List conversations for the API key organization. */
    get: operations["listConversations"]
    put?: never
    /** Create an AI conversation in the API key organization. */
    post: operations["createConversation"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get a conversation by ID. */
    get: operations["getConversation"]
    put?: never
    post?: never
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/archive": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Archive a conversation. */
    post: operations["archiveConversation"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/participants": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Add a participant to a conversation. */
    post: operations["addConversationParticipant"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/messages": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List messages in transcript order. */
    get: operations["listConversationMessages"]
    put?: never
    /** Post an immutable message to a conversation. */
    post: operations["postConversationMessage"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/attachments": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Attach a resource to a conversation message. */
    post: operations["attachConversationResource"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/citations": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Record a citation for a conversation message. */
    post: operations["recordConversationCitation"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/streams": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Start a mutable conversation stream. */
    post: operations["startConversationStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/streams/{streamId}/complete": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Complete a conversation stream with an immutable assistant message. */
    post: operations["completeConversationStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/streams/{streamId}/fail": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Fail a conversation stream. */
    post: operations["failConversationStream"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/conversations/{conversationId}/streams/{streamId}/cancel": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    get?: never
    put?: never
    /** Cancel a conversation stream. */
    post: operations["cancelConversationStream"]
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
      /** @example database unavailable */
      error?: string
      /** @example true */
      ok: boolean
    }
    CronJobResponse: {
      /**
       * @example organization-digest
       * @enum {string}
       */
      job: "organization-digest"
      /**
       * @example true
       * @enum {boolean}
       */
      ok: true
      /**
       * @example started
       * @enum {string}
       */
      status: "started"
      /** @example run_123 */
      workflowRunId: string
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
      | "CHAT_AUDIT_FAILED"
      | "CHAT_CONFIGURATION_FAILED"
      | "CHAT_INVALID_STATE"
      | "CHAT_ORGANIZATION_REQUIRED"
      | "CHAT_REPOSITORY_FAILED"
      | "CHAT_RESOURCE_NOT_FOUND"
      | "CHAT_SDK_FAILED"
      | "CHAT_VALIDATION_FAILED"
      | "CRON_SECRET_MISSING"
      | "CRON_UNAUTHORIZED"
      | "CRON_WORKFLOW_START_FAILED"
      | "CRON_WORKFLOW_STARTER_MISSING"
      | "DOCUMENT_AUDIT_FAILED"
      | "DOCUMENT_ORGANIZATION_FORBIDDEN"
      | "DOCUMENT_PARSE_RESULT_INVALID"
      | "DOCUMENT_PARSE_RUN_STATE"
      | "DOCUMENT_PARSER_FAILED"
      | "DOCUMENT_REPOSITORY_FAILED"
      | "DOCUMENT_RESOURCE_NOT_FOUND"
      | "DOCUMENT_VALIDATION_FAILED"
      | "DOCUMENT_VERSION_CONTENT_MISMATCH"
      | "HTTP_ERROR"
      | "INTERNAL_SERVER_ERROR"
      | "NOT_FOUND"
      | "WORKSPACE_AUDIT_RECORD_FAILED"
      | "WORKSPACE_QUEUE_PUBLISH_FAILED"
      | "WORKSPACE_NOT_FOUND"
      | "WORKSPACE_ORGANIZATION_FORBIDDEN"
      | "WORKSPACE_ORGANIZATION_REQUIRED"
      | "WORKSPACE_REPOSITORY_FAILED"
      | "WORKSPACE_UPDATE_EMPTY"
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
    DocumentChunkListResponse: {
      chunks: components["schemas"]["DocumentChunk"][]
      /** @example 1 */
      total: number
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
      /** @example conv_123 */
      conversationId: string | null
      /** @example convstream_123 */
      conversationStreamId: string | null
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
      /** @example convmsg_123 */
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
      /** @example conv_123 */
      conversationId?: string | null
      /** @example convstream_123 */
      conversationStreamId?: string | null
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
      /** @example convmsg_123 */
      triggerMessageId?: string | null
      /** @example null */
      workflowRunId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    AgentRunListResponse: {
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
      /** @example convmsg_123 */
      conversationMessageId: string | null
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
      /** @example convmsg_123 */
      conversationMessageId?: string | null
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
    Conversation: {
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
      createdByActor: components["schemas"]["ConversationActor"]
      /** @example null */
      forkedFromConversationId: string | null
      /** @example conv_123 */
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
    ConversationActor: {
      /** @example key_123 */
      id: string | null
      /**
       * @example api_key
       * @enum {string}
       */
      type: "user" | "api_key" | "agent" | "system" | "workflow"
    }
    CreateConversationRequest: {
      /** @example null */
      forkedFromConversationId?: string | null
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
       * @example private
       * @enum {string}
       */
      visibility?: "private" | "organization"
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    ConversationListResponse: {
      conversations: components["schemas"]["Conversation"][]
      /** @example 1 */
      total: number
    }
    ConversationParticipant: {
      /** @example agent_profile_123 */
      agentProfileId: string | null
      /** @example conv_123 */
      conversationId: string
      /** @example Review assistant */
      displayName: string | null
      /** @example convpart_123 */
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
    AddConversationParticipantRequest: {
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
    ConversationMessage: {
      /** @example null */
      agentRunId: string | null
      /** @example aigen_123 */
      aiGenerationId: string | null
      /** @example conv_123 */
      conversationId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      createdByActor: components["schemas"]["ConversationActor"]
      /** @example convmsg_123 */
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
    PostConversationMessageRequest: {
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
    ConversationMessageListResponse: {
      messages: components["schemas"]["ConversationMessage"][]
      /** @example 1 */
      total: number
    }
    ConversationAttachment: {
      /** @example conv_123 */
      conversationId: string
      /** @example convmsg_123 */
      conversationMessageId: string
      /**
       * Format: date-time
       * @example 2026-05-21T00:00:00.000Z
       */
      createdAt: string
      /** @example convatt_123 */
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
    AttachConversationResourceRequest: {
      /** @example convmsg_123 */
      conversationMessageId: string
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
    ConversationCitation: {
      /** @example conv_123 */
      conversationId: string
      /** @example convmsg_123 */
      conversationMessageId: string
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
      /** @example convcite_123 */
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
    RecordConversationCitationRequest: {
      /** @example convmsg_123 */
      conversationMessageId: string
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
    ConversationStream: {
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
      /** @example conv_123 */
      conversationId: string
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
      /** @example convstream_123 */
      id: string
      /** @example org_123 */
      organizationId: string
      /** @example convmsg_123 */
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
    StartConversationStreamRequest: {
      /** @example agent_run_123 */
      agentRunId?: string | null
      /** @example aigen_123 */
      aiGenerationId?: string | null
      /** @example workspace_123 */
      workspaceId?: string | null
    }
    CompleteConversationStreamRequest: {
      /** @example convmsg_123 */
      responseMessageId: string
    }
    FailConversationStreamRequest: {
      /** @example provider_error */
      errorCode?: string | null
      /** @example Provider failed. */
      errorMessage: string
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
      /** @description The API process is running but a dependency is unavailable. */
      503: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ReadinessResponse"]
        }
      }
    }
  }
  triggerOrganizationDigestCron: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The organization digest cron trigger was accepted. */
      202: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["CronJobResponse"]
        }
      }
      /** @description The request is not an authorized cron invocation. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description Cron authentication is not configured. */
      500: {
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
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot create workspaces for the organization. */
      403: {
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
      /** @description The workspace does not exist for the current organization. */
      404: {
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
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot delete workspaces for the organization. */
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
      /** @description The request is missing a valid API key. */
      401: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The API key cannot update workspaces for the organization. */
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
      /** @description The document operation failed unexpectedly. */
      500: {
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
      /** @description The requested document resource does not exist for the current organization. */
      404: {
        headers: {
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
      /** @description The requested document resource does not exist for the current organization. */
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
      /** @description The document operation failed unexpectedly. */
      500: {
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
      /** @description The requested document resource does not exist for the current organization. */
      404: {
        headers: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
      /** @description The agent operation failed unexpectedly. */
      500: {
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
    }
  }
  listConversations: {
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
      /** @description Conversations for the API key organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationListResponse"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  createConversation: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateConversationRequest"]
      }
    }
    responses: {
      /** @description The created conversation. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Conversation"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  getConversation: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested conversation. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Conversation"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  archiveConversation: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The archived conversation. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Conversation"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  addConversationParticipant: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["AddConversationParticipantRequest"]
      }
    }
    responses: {
      /** @description The added conversation participant. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationParticipant"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  listConversationMessages: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description Messages for the requested conversation. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationMessageListResponse"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  postConversationMessage: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["PostConversationMessageRequest"]
      }
    }
    responses: {
      /** @description The posted conversation message. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationMessage"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  attachConversationResource: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["AttachConversationResourceRequest"]
      }
    }
    responses: {
      /** @description The attached conversation resource. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationAttachment"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  recordConversationCitation: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["RecordConversationCitationRequest"]
      }
    }
    responses: {
      /** @description The recorded message citation. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationCitation"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  startConversationStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartConversationStreamRequest"]
      }
    }
    responses: {
      /** @description The started conversation stream. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationStream"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  completeConversationStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
        streamId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CompleteConversationStreamRequest"]
      }
    }
    responses: {
      /** @description The completed conversation stream. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationStream"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  failConversationStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
        streamId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["FailConversationStreamRequest"]
      }
    }
    responses: {
      /** @description The failed conversation stream. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationStream"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
    }
  }
  cancelConversationStream: {
    parameters: {
      query?: never
      header?: never
      path: {
        conversationId: string
        streamId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The canceled conversation stream. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ConversationStream"]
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
      /** @description The API key cannot access organization-scoped conversations. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation resource does not exist for the current organization. */
      404: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The requested conversation transition conflicts with current conversation state. */
      409: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The conversation operation failed unexpectedly. */
      500: {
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
