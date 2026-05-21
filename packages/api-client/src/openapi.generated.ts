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
}
