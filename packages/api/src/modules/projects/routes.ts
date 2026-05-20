import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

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
  createProjectRequestSchema,
  deleteProjectResponseSchema,
  projectListQuerySchema,
  projectListResponseSchema,
  projectParamsSchema,
  projectResponseSchema,
  updateProjectRequestSchema,
} from "./schemas.js"
import type { ProjectEvents } from "./events.js"
import { createProjectsService, type ProjectsService } from "./service.js"
import { unwrapProjectResult } from "./route-errors.js"

type CreateProjectRoutesOptions = {
  events?: ProjectEvents
  service?: ProjectsService
  verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readProjectPermissions = {
  organization: ["read"],
}
const writeProjectPermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const projectNotFoundResponse = jsonResponse(
  "The project does not exist for the current organization.",
  errorResponseSchema
)

function forbiddenResponse(description: string) {
  return jsonResponse(description, errorResponseSchema)
}

const listProjectsRoute = createRoute({
  method: "get",
  operationId: "listProjects",
  path: "/",
  request: {
    query: projectListQuerySchema,
  },
  responses: {
    200: jsonResponse("Projects for the current organization.", projectListResponseSchema),
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot access the requested organization."),
  },
  security: apiKeySecurity,
  summary: "List projects for an organization.",
  tags: ["Projects"],
})

const createProjectRoute = createRoute({
  method: "post",
  operationId: "createProject",
  path: "/",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createProjectRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created project.", projectResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot create projects for the organization."),
  },
  security: apiKeySecurity,
  summary: "Create a project for an organization.",
  tags: ["Projects"],
})

const getProjectRoute = createRoute({
  method: "get",
  operationId: "getProject",
  path: "/{projectId}",
  request: {
    params: projectParamsSchema,
  },
  responses: {
    200: jsonResponse("The requested project.", projectResponseSchema),
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot access the requested organization."),
    404: projectNotFoundResponse,
  },
  security: apiKeySecurity,
  summary: "Get a project by id.",
  tags: ["Projects"],
})

const updateProjectRoute = createRoute({
  method: "patch",
  operationId: "updateProject",
  path: "/{projectId}",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: updateProjectRequestSchema,
        },
      },
      required: true,
    },
    params: projectParamsSchema,
  },
  responses: {
    200: jsonResponse("The updated project.", projectResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot update projects for the organization."),
    404: projectNotFoundResponse,
  },
  security: apiKeySecurity,
  summary: "Update a project.",
  tags: ["Projects"],
})

const deleteProjectRoute = createRoute({
  method: "delete",
  operationId: "deleteProject",
  path: "/{projectId}",
  request: {
    params: projectParamsSchema,
  },
  responses: {
    200: jsonResponse("The project was deleted.", deleteProjectResponseSchema),
    401: missingApiKeyResponse,
    403: forbiddenResponse("The API key cannot delete projects for the organization."),
    404: projectNotFoundResponse,
  },
  security: apiKeySecurity,
  summary: "Delete a project.",
  tags: ["Projects"],
})

export function createProjectRoutes(options: CreateProjectRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service =
    options.service ??
    createProjectsService({
      events: options.events,
    })

  app.openapi(
    {
      ...listProjectsRoute,
      middleware: requireApiKey({
        permissions: readProjectPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const query = c.req.valid("query")
      const result = await service.listProjects(getApiActor(c), query)

      return c.json(unwrapProjectResult(result), 200)
    }
  )

  app.openapi(
    {
      ...createProjectRoute,
      middleware: requireApiKey({
        permissions: writeProjectPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const body = c.req.valid("json")
      const result = await service.createProject(getApiActor(c), body)

      return c.json(unwrapProjectResult(result), 201)
    }
  )

  app.openapi(
    {
      ...getProjectRoute,
      middleware: requireApiKey({
        permissions: readProjectPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { projectId } = c.req.valid("param")
      const result = await service.getProject(getApiActor(c), {
        projectId,
      })

      return c.json(unwrapProjectResult(result), 200)
    }
  )

  app.openapi(
    {
      ...updateProjectRoute,
      middleware: requireApiKey({
        permissions: writeProjectPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { projectId } = c.req.valid("param")
      const result = await service.updateProject(getApiActor(c), {
        projectId,
        values: c.req.valid("json"),
      })

      return c.json(unwrapProjectResult(result), 200)
    }
  )

  app.openapi(
    {
      ...deleteProjectRoute,
      middleware: requireApiKey({
        permissions: writeProjectPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { projectId } = c.req.valid("param")
      const result = await service.deleteProject(getApiActor(c), {
        projectId,
      })

      return c.json(unwrapProjectResult(result), 200)
    }
  )

  return app
}
