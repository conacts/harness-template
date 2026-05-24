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

import { runAgentsRouteEffect } from "./route-errors.js"
import {
  agentApprovalParamsSchema,
  agentApprovalRequestResponseSchema,
  agentArtifactListResponseSchema,
  agentArtifactResponseSchema,
  agentProfileResponseSchema,
  agentRunEventListResponseSchema,
  agentRunListQuerySchema,
  agentRunListResponseSchema,
  agentRunParamsSchema,
  agentRunResponseSchema,
  agentRunStepListResponseSchema,
  agentRunStepResponseSchema,
  agentToolInvocationListResponseSchema,
  agentToolInvocationResponseSchema,
  cancelAgentRunRequestSchema,
  createAgentProfileRequestSchema,
  failAgentRunRequestSchema,
  recordAgentArtifactRequestSchema,
  recordAgentStepRequestSchema,
  recordAgentToolInvocationRequestSchema,
  requestAgentApprovalRequestSchema,
  requestAgentToolApprovalRequestSchema,
  requestAgentToolApprovalResponseSchema,
  resolveAgentApprovalRequestSchema,
  startAgentRunRequestSchema,
  startAgentRunResponseSchema,
} from "./schemas.js"
import { createAgentsApiService, type AgentsApiService } from "./service.js"

type CreateAgentRoutesOptions = {
  readonly service?: AgentsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readAgentPermissions = {
  organization: ["read"],
}
const writeAgentPermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidRequestResponse = jsonResponse("The request is invalid.", errorResponseSchema)
const agentForbiddenResponse = jsonResponse(
  "The API key cannot access organization-scoped agents.",
  errorResponseSchema
)
const agentNotFoundResponse = jsonResponse(
  "The requested agent resource does not exist for the current organization.",
  errorResponseSchema
)
const agentStateConflictResponse = jsonResponse(
  "The requested agent transition conflicts with current agent state.",
  errorResponseSchema
)
const agentUnexpectedFailureResponse = jsonResponse(
  "The agent operation failed unexpectedly.",
  errorResponseSchema
)

const createAgentProfileRoute = createRoute({
  method: "post",
  operationId: "createAgentProfile",
  path: "/profiles",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createAgentProfileRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created agent profile.", agentProfileResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create an agent profile for the API key organization.",
  tags: ["Agents"],
})

const startAgentRunRoute = createRoute({
  method: "post",
  operationId: "startAgentRun",
  path: "/runs",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: startAgentRunRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The started agent run.", startAgentRunResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Start an agent run ledger.",
  tags: ["Agents"],
})

const listAgentRunsRoute = createRoute({
  method: "get",
  operationId: "listAgentRuns",
  path: "/runs",
  request: {
    query: agentRunListQuerySchema,
  },
  responses: {
    200: jsonResponse("Agent runs for the API key organization.", agentRunListResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List agent runs for the API key organization.",
  tags: ["Agents"],
})

const getAgentRunRoute = createRoute({
  method: "get",
  operationId: "getAgentRun",
  path: "/runs/{agentRunId}",
  request: {
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse("The requested agent run.", agentRunResponseSchema),
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get an agent run by ID.",
  tags: ["Agents"],
})

const listAgentRunEventsRoute = createRoute({
  method: "get",
  operationId: "listAgentRunEvents",
  path: "/runs/{agentRunId}/events",
  request: {
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "Durable progress events for the requested agent run.",
      agentRunEventListResponseSchema
    ),
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List durable progress events for an agent run.",
  tags: ["Agents"],
})

const listAgentRunStepsRoute = createRoute({
  method: "get",
  operationId: "listAgentRunSteps",
  path: "/runs/{agentRunId}/steps",
  request: {
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "Steps recorded for the requested agent run.",
      agentRunStepListResponseSchema
    ),
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List steps for an agent run.",
  tags: ["Agents"],
})

const listAgentRunToolInvocationsRoute = createRoute({
  method: "get",
  operationId: "listAgentRunToolInvocations",
  path: "/runs/{agentRunId}/tool-invocations",
  request: {
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "Tool invocations recorded for the requested agent run.",
      agentToolInvocationListResponseSchema
    ),
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List tool invocations for an agent run.",
  tags: ["Agents"],
})

const listAgentRunArtifactsRoute = createRoute({
  method: "get",
  operationId: "listAgentRunArtifacts",
  path: "/runs/{agentRunId}/artifacts",
  request: {
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "Artifacts recorded for the requested agent run.",
      agentArtifactListResponseSchema
    ),
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List artifacts for an agent run.",
  tags: ["Agents"],
})

const completeAgentRunRoute = createRoute({
  method: "post",
  operationId: "completeAgentRun",
  path: "/runs/{agentRunId}/complete",
  request: {
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse("The completed agent run.", agentRunResponseSchema),
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Complete an agent run.",
  tags: ["Agents"],
})

const failAgentRunRoute = createRoute({
  method: "post",
  operationId: "failAgentRun",
  path: "/runs/{agentRunId}/fail",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: failAgentRunRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse("The failed agent run.", agentRunResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Fail an agent run.",
  tags: ["Agents"],
})

const cancelAgentRunRoute = createRoute({
  method: "post",
  operationId: "cancelAgentRun",
  path: "/runs/{agentRunId}/cancel",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: cancelAgentRunRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    200: jsonResponse("The canceled agent run.", agentRunResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Cancel an agent run.",
  tags: ["Agents"],
})

const recordAgentStepRoute = createRoute({
  method: "post",
  operationId: "recordAgentStep",
  path: "/runs/{agentRunId}/steps",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: recordAgentStepRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    201: jsonResponse("The recorded agent run step.", agentRunStepResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Record an agent run step.",
  tags: ["Agents"],
})

const recordAgentToolInvocationRoute = createRoute({
  method: "post",
  operationId: "recordAgentToolInvocation",
  path: "/runs/{agentRunId}/tool-invocations",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: recordAgentToolInvocationRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    201: jsonResponse("The recorded agent tool invocation.", agentToolInvocationResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Record an agent tool invocation.",
  tags: ["Agents"],
})

const recordAgentArtifactRoute = createRoute({
  method: "post",
  operationId: "recordAgentArtifact",
  path: "/runs/{agentRunId}/artifacts",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: recordAgentArtifactRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    201: jsonResponse("The recorded agent artifact.", agentArtifactResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Record an artifact produced by an agent run.",
  tags: ["Agents"],
})

const requestAgentApprovalRoute = createRoute({
  method: "post",
  operationId: "requestAgentApproval",
  path: "/runs/{agentRunId}/approvals",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: requestAgentApprovalRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    201: jsonResponse("The requested agent approval.", agentApprovalRequestResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Request approval for an agent run or tool invocation.",
  tags: ["Agents"],
})

const requestAgentToolApprovalRoute = createRoute({
  method: "post",
  operationId: "requestAgentToolApproval",
  path: "/runs/{agentRunId}/tool-approvals",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: requestAgentToolApprovalRequestSchema,
        },
      },
      required: true,
    },
    params: agentRunParamsSchema,
  },
  responses: {
    201: jsonResponse("The requested agent tool approval.", requestAgentToolApprovalResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Record an approval-required tool call and request approval.",
  tags: ["Agents"],
})

const resolveAgentApprovalRoute = createRoute({
  method: "post",
  operationId: "resolveAgentApproval",
  path: "/approvals/{approvalRequestId}/resolve",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: resolveAgentApprovalRequestSchema,
        },
      },
      required: true,
    },
    params: agentApprovalParamsSchema,
  },
  responses: {
    200: jsonResponse("The resolved agent approval.", agentApprovalRequestResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: agentForbiddenResponse,
    404: agentNotFoundResponse,
    409: agentStateConflictResponse,
    500: agentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Resolve a pending agent approval request.",
  tags: ["Agents"],
})

export function createAgentRoutes(options: CreateAgentRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createAgentsApiService()

  app.openapi(
    {
      ...createAgentProfileRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runAgentsRouteEffect(
          service.createProfileEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...startAgentRunRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runAgentsRouteEffect(service.startRunEffect(getApiActor(c), c.req.valid("json"))),
        201
      )
    }
  )

  app.openapi(
    {
      ...listAgentRunsRoute,
      middleware: requireApiKey({
        permissions: readAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runAgentsRouteEffect(service.listRunsEffect(getApiActor(c), c.req.valid("query"))),
        200
      )
    }
  )

  app.openapi(
    {
      ...getAgentRunRoute,
      middleware: requireApiKey({
        permissions: readAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.getRunEffect(getApiActor(c), {
            agentRunId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...listAgentRunEventsRoute,
      middleware: requireApiKey({
        permissions: readAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.listRunEventsEffect(getApiActor(c), {
            agentRunId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...listAgentRunStepsRoute,
      middleware: requireApiKey({
        permissions: readAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.listRunStepsEffect(getApiActor(c), {
            agentRunId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...listAgentRunToolInvocationsRoute,
      middleware: requireApiKey({
        permissions: readAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.listRunToolInvocationsEffect(getApiActor(c), {
            agentRunId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...listAgentRunArtifactsRoute,
      middleware: requireApiKey({
        permissions: readAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.listRunArtifactsEffect(getApiActor(c), {
            agentRunId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...completeAgentRunRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.completeRunEffect(getApiActor(c), {
            agentRunId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...failAgentRunRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.failRunEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...cancelAgentRunRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.cancelRunEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...recordAgentStepRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.recordStepEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...recordAgentToolInvocationRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.recordToolInvocationEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...recordAgentArtifactRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.recordArtifactEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...requestAgentApprovalRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.requestApprovalEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...requestAgentToolApprovalRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { agentRunId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.requestToolApprovalEffect(getApiActor(c), {
            agentRunId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...resolveAgentApprovalRoute,
      middleware: requireApiKey({
        permissions: writeAgentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { approvalRequestId } = c.req.valid("param")

      return c.json(
        await runAgentsRouteEffect(
          service.resolveApprovalEffect(getApiActor(c), {
            approvalRequestId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  return app
}
