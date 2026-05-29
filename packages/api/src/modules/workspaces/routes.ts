import type { AccessPermissionGrant } from "@repo/access"
import type { AuditService } from "@repo/audit"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import {
  createWorkspacesService,
  type WorkspaceAccessAuthorizationInput,
  type ListWorkspacesResult,
  type WorkspaceActorContext,
  type WorkspaceQueuePublisher,
  type WorkspaceRecord,
  type WorkspacesService,
} from "@repo/workspaces"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { jsonContentType, jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import {
  createWorkspaceRequestSchema,
  deleteWorkspaceResponseSchema,
  workspaceListQuerySchema,
  workspaceListResponseSchema,
  workspaceParamsSchema,
  workspaceResponseSchema,
  updateWorkspaceRequestSchema,
  type WorkspaceListResponse,
  type WorkspaceResponse,
} from "./schemas.js"
import { runWorkspaceRouteEffect } from "./route-errors.js"

type CreateWorkspaceRoutesOptions = {
  audit?: AuditService
  queuePublisher?: WorkspaceQueuePublisher
  service?: WorkspacesService
  verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readWorkspacePermissions = {
  organization: ["read"],
}
const writeWorkspacePermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const workspaceNotFoundResponse = jsonResponse(
  "The workspace does not exist for the current organization.",
  errorResponseSchema
)
const workspaceConflictResponse = jsonResponse(
  "The workspace operation conflicts with the current resource state.",
  errorResponseSchema
)
const workspaceUnexpectedFailureResponse = jsonResponse(
  "The workspace operation failed unexpectedly.",
  errorResponseSchema
)

function forbiddenResponse(description: string) {
  return jsonResponse(description, errorResponseSchema)
}

const listWorkspacesRoute = createRoute({
  method: "get",
  operationId: "listWorkspaces",
  path: "/",
  request: {
    query: workspaceListQuerySchema,
  },
  responses: {
    200: jsonResponse("Workspaces for the current organization.", workspaceListResponseSchema),
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot access the requested organization."),
    500: workspaceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List workspaces for an organization.",
  tags: ["Workspaces"],
})

const createWorkspaceRoute = createRoute({
  method: "post",
  operationId: "createWorkspace",
  path: "/",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createWorkspaceRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created workspace.", workspaceResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot create workspaces for the organization."),
    409: workspaceConflictResponse,
    500: workspaceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create a workspace for an organization.",
  tags: ["Workspaces"],
})

const getWorkspaceRoute = createRoute({
  method: "get",
  operationId: "getWorkspace",
  path: "/{workspaceId}",
  request: {
    params: workspaceParamsSchema,
  },
  responses: {
    200: jsonResponse("The requested workspace.", workspaceResponseSchema),
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot access the requested organization."),
    404: workspaceNotFoundResponse,
    500: workspaceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get a workspace by id.",
  tags: ["Workspaces"],
})

const updateWorkspaceRoute = createRoute({
  method: "patch",
  operationId: "updateWorkspace",
  path: "/{workspaceId}",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: updateWorkspaceRequestSchema,
        },
      },
      required: true,
    },
    params: workspaceParamsSchema,
  },
  responses: {
    200: jsonResponse("The updated workspace.", workspaceResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot update workspaces for the organization."),
    404: workspaceNotFoundResponse,
    409: workspaceConflictResponse,
    500: workspaceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Update a workspace.",
  tags: ["Workspaces"],
})

const deleteWorkspaceRoute = createRoute({
  method: "delete",
  operationId: "deleteWorkspace",
  path: "/{workspaceId}",
  request: {
    params: workspaceParamsSchema,
  },
  responses: {
    200: jsonResponse("The workspace was deleted.", deleteWorkspaceResponseSchema),
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot delete workspaces for the organization."),
    404: workspaceNotFoundResponse,
    500: workspaceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Delete a workspace.",
  tags: ["Workspaces"],
})

export function createWorkspaceRoutes(options: CreateWorkspaceRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service =
    options.service ??
    createWorkspacesService({
      audit: options.audit,
      queuePublisher: options.queuePublisher,
    })

  app.openapi(
    {
      ...listWorkspacesRoute,
      middleware: requireApiKey({
        permissions: readWorkspacePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const query = c.req.valid("query")
      const result = await runWorkspaceRouteEffect(
        service.listWorkspacesEffect(createWorkspaceActorContext(getApiActor(c)), query)
      )

      return c.json(serializeWorkspaceListResponse(result), 200)
    }
  )

  app.openapi(
    {
      ...createWorkspaceRoute,
      middleware: requireApiKey({
        permissions: writeWorkspacePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const body = c.req.valid("json")
      const workspace = await runWorkspaceRouteEffect(
        service.createWorkspaceEffect(createWorkspaceActorContext(getApiActor(c)), body)
      )

      return c.json(serializeWorkspaceResponse(workspace), 201)
    }
  )

  app.openapi(
    {
      ...getWorkspaceRoute,
      middleware: requireApiKey({
        permissions: readWorkspacePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { workspaceId } = c.req.valid("param")
      const workspace = await runWorkspaceRouteEffect(
        service.getWorkspaceEffect(createWorkspaceActorContext(getApiActor(c)), {
          workspaceId,
        })
      )

      return c.json(serializeWorkspaceResponse(workspace), 200)
    }
  )

  app.openapi(
    {
      ...updateWorkspaceRoute,
      middleware: requireApiKey({
        permissions: writeWorkspacePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { workspaceId } = c.req.valid("param")
      const workspace = await runWorkspaceRouteEffect(
        service.updateWorkspaceEffect(createWorkspaceActorContext(getApiActor(c)), {
          workspaceId,
          values: c.req.valid("json"),
        })
      )

      return c.json(serializeWorkspaceResponse(workspace), 200)
    }
  )

  app.openapi(
    {
      ...deleteWorkspaceRoute,
      middleware: requireApiKey({
        permissions: writeWorkspacePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { workspaceId } = c.req.valid("param")

      return c.json(
        await runWorkspaceRouteEffect(
          service.deleteWorkspaceEffect(createWorkspaceActorContext(getApiActor(c)), {
            workspaceId,
          })
        ),
        200
      )
    }
  )

  return app
}

function createWorkspaceActorContext(actor: ApiActorContext): WorkspaceActorContext {
  return {
    actorId: actor.apiKeyId,
    actorType: actor.actorType,
    authorization: createWorkspaceAccessAuthorization(actor),
    configId: actor.configId,
    environment: actor.environment,
    organizationId: actor.organizationId,
  }
}

function createWorkspaceAccessAuthorization(
  actor: ApiActorContext
): WorkspaceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: createAccessPermissionGrants(actor.permissions),
  }
}

function createAccessPermissionGrants(
  permissions: ApiPermissionSet
): readonly AccessPermissionGrant[] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function serializeWorkspaceListResponse(result: ListWorkspacesResult): WorkspaceListResponse {
  return {
    workspaces: result.workspaces.map(serializeWorkspaceResponse),
    total: result.total,
  }
}

function serializeWorkspaceResponse(workspace: WorkspaceRecord): WorkspaceResponse {
  return {
    createdAt: workspace.createdAt.toISOString(),
    description: workspace.description,
    id: workspace.id,
    name: workspace.name,
    organizationId: workspace.organizationId,
    slug: workspace.slug,
    updatedAt: workspace.updatedAt.toISOString(),
  }
}
