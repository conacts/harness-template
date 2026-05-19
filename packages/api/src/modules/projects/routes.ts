import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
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
import { createProjectsService, type ProjectsService } from "./service.js"

type CreateProjectRoutesOptions = {
  service?: ProjectsService
  verifyApiKey: ApiKeyVerifier
}

const json = "application/json"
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

const listProjectsRoute = createRoute({
  method: "get",
  operationId: "listProjects",
  path: "/",
  request: {
    query: projectListQuerySchema,
  },
  responses: {
    200: {
      content: {
        [json]: {
          schema: projectListResponseSchema,
        },
      },
      description: "Projects for the current organization.",
    },
    401: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request is missing a valid API key.",
    },
    403: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The API key cannot access the requested organization.",
    },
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
        [json]: {
          schema: createProjectRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: {
      content: {
        [json]: {
          schema: projectResponseSchema,
        },
      },
      description: "The created project.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request body is invalid.",
    },
    401: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request is missing a valid API key.",
    },
    403: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The API key cannot create projects for the organization.",
    },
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
    200: {
      content: {
        [json]: {
          schema: projectResponseSchema,
        },
      },
      description: "The requested project.",
    },
    401: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request is missing a valid API key.",
    },
    403: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The API key cannot access the requested organization.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The project does not exist for the current organization.",
    },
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
        [json]: {
          schema: updateProjectRequestSchema,
        },
      },
      required: true,
    },
    params: projectParamsSchema,
  },
  responses: {
    200: {
      content: {
        [json]: {
          schema: projectResponseSchema,
        },
      },
      description: "The updated project.",
    },
    400: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request body is invalid.",
    },
    401: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request is missing a valid API key.",
    },
    403: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The API key cannot update projects for the organization.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The project does not exist for the current organization.",
    },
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
    200: {
      content: {
        [json]: {
          schema: deleteProjectResponseSchema,
        },
      },
      description: "The project was deleted.",
    },
    401: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The request is missing a valid API key.",
    },
    403: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The API key cannot delete projects for the organization.",
    },
    404: {
      content: {
        [json]: {
          schema: errorResponseSchema,
        },
      },
      description: "The project does not exist for the current organization.",
    },
  },
  security: apiKeySecurity,
  summary: "Delete a project.",
  tags: ["Projects"],
})

export function createProjectRoutes(options: CreateProjectRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createProjectsService()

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

      return c.json(result, 200)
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

      return c.json(result, 201)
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

      return c.json(result, 200)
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

      return c.json(result, 200)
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

      return c.json(result, 200)
    }
  )

  return app
}
