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
  "/projects": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** List projects for an organization. */
    get: operations["listProjects"]
    put?: never
    /** Create a project for an organization. */
    post: operations["createProject"]
    delete?: never
    options?: never
    head?: never
    patch?: never
    trace?: never
  }
  "/projects/{projectId}": {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    /** Get a project by id. */
    get: operations["getProject"]
    put?: never
    post?: never
    /** Delete a project. */
    delete: operations["deleteProject"]
    options?: never
    head?: never
    /** Update a project. */
    patch: operations["updateProject"]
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
      | "CRON_SECRET_MISSING"
      | "CRON_UNAUTHORIZED"
      | "CRON_WORKFLOW_START_FAILED"
      | "CRON_WORKFLOW_STARTER_MISSING"
      | "HTTP_ERROR"
      | "INTERNAL_SERVER_ERROR"
      | "NOT_FOUND"
      | "PROJECT_AUDIT_RECORD_FAILED"
      | "PROJECT_EVENT_PUBLISH_FAILED"
      | "PROJECT_NOT_FOUND"
      | "PROJECT_ORGANIZATION_FORBIDDEN"
      | "PROJECT_ORGANIZATION_REQUIRED"
      | "PROJECT_REPOSITORY_FAILED"
      | "PROJECT_UPDATE_EMPTY"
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
    ProjectListResponse: {
      projects: components["schemas"]["Project"][]
      /** @example 1 */
      total: number
    }
    Project: {
      /**
       * Format: date-time
       * @example 2026-05-19T00:00:00.000Z
       */
      createdAt: string
      /** @example Internal control plane work. */
      description: string | null
      /** @example project_123 */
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
    CreateProjectRequest: {
      /** @example Internal control plane work. */
      description?: string | null
      /** @example Control Plane */
      name: string
      /** @example org_123 */
      organizationId: string
      /** @example control-plane */
      slug: string
    }
    UpdateProjectRequest: {
      /** @example Updated project description. */
      description?: string | null
      /** @example Control Plane */
      name?: string
      /** @example control-plane */
      slug?: string
    }
    DeleteProjectResponse: {
      /**
       * @example true
       * @enum {boolean}
       */
      deleted: true
      /** @example project_123 */
      projectId: string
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
  listProjects: {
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
      /** @description Projects for the current organization. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ProjectListResponse"]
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
  createProject: {
    parameters: {
      query?: never
      header?: never
      path?: never
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateProjectRequest"]
      }
    }
    responses: {
      /** @description The created project. */
      201: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Project"]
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
      /** @description The API key cannot create projects for the organization. */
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
  getProject: {
    parameters: {
      query?: never
      header?: never
      path: {
        projectId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The requested project. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Project"]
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
      /** @description The project does not exist for the current organization. */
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
  deleteProject: {
    parameters: {
      query?: never
      header?: never
      path: {
        projectId: string
      }
      cookie?: never
    }
    requestBody?: never
    responses: {
      /** @description The project was deleted. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["DeleteProjectResponse"]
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
      /** @description The API key cannot delete projects for the organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The project does not exist for the current organization. */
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
  updateProject: {
    parameters: {
      query?: never
      header?: never
      path: {
        projectId: string
      }
      cookie?: never
    }
    requestBody: {
      content: {
        "application/json": components["schemas"]["UpdateProjectRequest"]
      }
    }
    responses: {
      /** @description The updated project. */
      200: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["Project"]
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
      /** @description The API key cannot update projects for the organization. */
      403: {
        headers: {
          [name: string]: unknown
        }
        content: {
          "application/json": components["schemas"]["ErrorResponse"]
        }
      }
      /** @description The project does not exist for the current organization. */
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
}
