import type { OperationPathParams, OperationQuery, OperationRequestBody } from "@repo/api-client"
import { Effect } from "effect"

import { JourneyDecodeError, JourneyHttpError, type JourneyHttpErrorDetails } from "./errors.js"

export type JourneyApiClientOptions = {
  readonly apiKey: string
  readonly baseUrl: string
}

type RequestOptions = {
  readonly body?: unknown
  readonly method: "DELETE" | "GET" | "PATCH" | "POST"
  readonly path: string
  readonly query?: Record<string, string | number | undefined>
}

export type JourneyApiClientEffect = Effect.Effect<unknown, JourneyDecodeError | JourneyHttpError>

type JourneyApiRequester<Result> = (
  clientOptions: JourneyApiClientOptions,
  requestOptions: RequestOptions
) => Result

export type CreateAgentProfileRequest = OperationRequestBody<"createAgentProfile">
export type StartAgentRunRequest = OperationRequestBody<"startAgentRun">
export type ListAgentRunsQuery = OperationQuery<"listAgentRuns">
export type RecordAgentStepRequest = OperationRequestBody<"recordAgentStep">
export type RecordAgentToolInvocationRequest = OperationRequestBody<"recordAgentToolInvocation">
export type RequestAgentApprovalRequest = OperationRequestBody<"requestAgentApproval">
export type ResolveAgentApprovalRequest = OperationRequestBody<"resolveAgentApproval">
export type FailAgentRunRequest = OperationRequestBody<"failAgentRun">
export type CancelAgentRunRequest = OperationRequestBody<"cancelAgentRun">
export type GenerateAiTextRequest = OperationRequestBody<"generateAiText">
export type CreateConversationRequest = OperationRequestBody<"createConversation">
export type ListConversationsQuery = OperationQuery<"listConversations">
export type AddConversationParticipantRequest = OperationRequestBody<"addConversationParticipant">
export type PostConversationMessageRequest = OperationRequestBody<"postConversationMessage">
export type AttachConversationResourceRequest = OperationRequestBody<"attachConversationResource">
export type RecordConversationCitationRequest = OperationRequestBody<"recordConversationCitation">
export type StartConversationStreamRequest = OperationRequestBody<"startConversationStream">
export type CompleteConversationStreamRequest = OperationRequestBody<"completeConversationStream">
export type FailConversationStreamRequest = OperationRequestBody<"failConversationStream">
export type CreateWorkspaceRequest = OperationRequestBody<"createWorkspace">

type JourneyApiErrorDetails = Omit<JourneyHttpErrorDetails, "requestId"> & {
  readonly requestId?: string | null
}

export class JourneyApiError extends JourneyHttpError {
  constructor(message: string, details: JourneyApiErrorDetails) {
    super({
      ...details,
      message,
      requestId: details.requestId ?? null,
    })
  }
}

export function createJourneyApiClient(options: JourneyApiClientOptions) {
  return createJourneyApiClientWithRequester(options, requestJson)
}

export type JourneyApiClient = ReturnType<typeof createJourneyApiClient>

export function createJourneyEffectApiClient(options: JourneyApiClientOptions) {
  return createJourneyApiClientWithRequester(options, requestJsonEffect)
}

export type JourneyEffectApiClient = ReturnType<typeof createJourneyEffectApiClient>

function createJourneyApiClientWithRequester<Result>(
  options: JourneyApiClientOptions,
  request: JourneyApiRequester<Result>
) {
  return {
    cancelAgentRun(params: OperationPathParams<"cancelAgentRun">, body: CancelAgentRunRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/cancel`,
      })
    },
    addConversationParticipant(
      params: OperationPathParams<"addConversationParticipant">,
      body: AddConversationParticipantRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/participants`,
      })
    },
    archiveConversation(params: OperationPathParams<"archiveConversation">) {
      return request(options, {
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/archive`,
      })
    },
    attachConversationResource(
      params: OperationPathParams<"attachConversationResource">,
      body: AttachConversationResourceRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/attachments`,
      })
    },
    cancelConversationStream(params: OperationPathParams<"cancelConversationStream">) {
      return request(options, {
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/streams/${encodeURIComponent(params.streamId)}/cancel`,
      })
    },
    completeAgentRun(params: OperationPathParams<"completeAgentRun">) {
      return request(options, {
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/complete`,
      })
    },
    completeConversationStream(
      params: OperationPathParams<"completeConversationStream">,
      body: CompleteConversationStreamRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/streams/${encodeURIComponent(params.streamId)}/complete`,
      })
    },
    createAgentProfile(body: CreateAgentProfileRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/agents/profiles",
      })
    },
    createConversation(body: CreateConversationRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/chats",
      })
    },
    createWorkspace(body: CreateWorkspaceRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/workspaces",
      })
    },
    failAgentRun(params: OperationPathParams<"failAgentRun">, body: FailAgentRunRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/fail`,
      })
    },
    failConversationStream(
      params: OperationPathParams<"failConversationStream">,
      body: FailConversationStreamRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/streams/${encodeURIComponent(params.streamId)}/fail`,
      })
    },
    generateAiText(body: GenerateAiTextRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/ai/generations/text",
      })
    },
    getAgentRun(params: OperationPathParams<"getAgentRun">) {
      return request(options, {
        method: "GET",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}`,
      })
    },
    getConversation(params: OperationPathParams<"getConversation">) {
      return request(options, {
        method: "GET",
        path: `/chats/${encodeURIComponent(params.conversationId)}`,
      })
    },
    health() {
      return request(options, {
        method: "GET",
        path: "/health",
      })
    },
    listAgentRuns(query: ListAgentRunsQuery = {}) {
      return request(options, {
        method: "GET",
        path: "/agents/runs",
        query: {
          limit: query.limit,
          status: query.status,
        },
      })
    },
    listConversationMessages(params: OperationPathParams<"listConversationMessages">) {
      return request(options, {
        method: "GET",
        path: `/chats/${encodeURIComponent(params.conversationId)}/messages`,
      })
    },
    listConversations(query: ListConversationsQuery = {}) {
      return request(options, {
        method: "GET",
        path: "/chats",
        query: {
          limit: query.limit,
          ownerUserId: query.ownerUserId,
          status: query.status,
          visibility: query.visibility,
          workspaceId: query.workspaceId,
        },
      })
    },
    ready() {
      return request(options, {
        method: "GET",
        path: "/ready",
      })
    },
    recordAgentStep(params: OperationPathParams<"recordAgentStep">, body: RecordAgentStepRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/steps`,
      })
    },
    recordAgentToolInvocation(
      params: OperationPathParams<"recordAgentToolInvocation">,
      body: RecordAgentToolInvocationRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/tool-invocations`,
      })
    },
    postConversationMessage(
      params: OperationPathParams<"postConversationMessage">,
      body: PostConversationMessageRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/messages`,
      })
    },
    recordConversationCitation(
      params: OperationPathParams<"recordConversationCitation">,
      body: RecordConversationCitationRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/citations`,
      })
    },
    requestAgentApproval(
      params: OperationPathParams<"requestAgentApproval">,
      body: RequestAgentApprovalRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/approvals`,
      })
    },
    resolveAgentApproval(
      params: OperationPathParams<"resolveAgentApproval">,
      body: ResolveAgentApprovalRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/approvals/${encodeURIComponent(params.approvalRequestId)}/resolve`,
      })
    },
    startAgentRun(body: StartAgentRunRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/agents/runs",
      })
    },
    startConversationStream(
      params: OperationPathParams<"startConversationStream">,
      body: StartConversationStreamRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.conversationId)}/streams`,
      })
    },
  }
}

async function requestJson(
  clientOptions: JourneyApiClientOptions,
  requestOptions: RequestOptions
): Promise<unknown> {
  return Effect.runPromise(
    requestJsonEffect(clientOptions, requestOptions).pipe(
      Effect.catchTag("JourneyHttpError", (error) =>
        Effect.fail(
          new JourneyApiError(error.message, {
            body: error.body,
            method: error.method,
            requestId: error.requestId,
            status: error.status,
            url: error.url,
          })
        )
      )
    )
  )
}

function requestJsonEffect(
  clientOptions: JourneyApiClientOptions,
  requestOptions: RequestOptions
): JourneyApiClientEffect {
  return Effect.gen(function* () {
    const url = yield* buildUrlEffect(
      clientOptions.baseUrl,
      requestOptions.path,
      requestOptions.query
    )
    const body = yield* encodeRequestBodyEffect(requestOptions.body, requestOptions.method, url)
    const response = yield* fetchResponseEffect(clientOptions, requestOptions, url, body)

    if (!response.ok) {
      const responseBody = yield* readResponseTextEffect(response, requestOptions.method, url)

      return yield* Effect.fail(
        new JourneyHttpError({
          body: responseBody,
          method: requestOptions.method,
          requestId: getResponseRequestId(response),
          status: response.status,
          url,
        })
      )
    }

    const text = yield* readResponseTextEffect(response, requestOptions.method, url)

    if (text.length === 0) {
      return null
    }

    return yield* decodeJsonEffect(text, `${requestOptions.method} ${url} response`)
  })
}

function buildUrlEffect(
  baseUrl: string,
  path: string,
  query: Record<string, string | number | undefined> = {}
): Effect.Effect<string, JourneyDecodeError> {
  return Effect.try({
    try: () => buildUrl(baseUrl, path, query),
    catch: (cause) =>
      new JourneyDecodeError({
        cause,
        label: "journey request URL",
      }),
  })
}

function encodeRequestBodyEffect(
  body: unknown,
  method: string,
  url: string
): Effect.Effect<string | undefined, JourneyDecodeError> {
  if (body === undefined) {
    return Effect.succeed(undefined)
  }

  return Effect.try({
    try: () => JSON.stringify(body),
    catch: (cause) =>
      new JourneyDecodeError({
        cause,
        label: `${method} ${url} request body`,
      }),
  })
}

function fetchResponseEffect(
  clientOptions: JourneyApiClientOptions,
  requestOptions: RequestOptions,
  url: string,
  body: string | undefined
): Effect.Effect<Response, JourneyHttpError> {
  return Effect.tryPromise({
    try: () =>
      fetch(url, {
        body,
        headers: {
          accept: "application/json",
          ...(body === undefined
            ? {}
            : {
                "content-type": "application/json",
              }),
          "x-api-key": clientOptions.apiKey,
        },
        method: requestOptions.method,
      }),
    catch: () =>
      new JourneyHttpError({
        body: "",
        message: `${requestOptions.method} ${url} failed before receiving an HTTP response.`,
        method: requestOptions.method,
        status: 0,
        url,
      }),
  })
}

function readResponseTextEffect(
  response: Response,
  method: string,
  url: string
): Effect.Effect<string, JourneyDecodeError> {
  return Effect.tryPromise({
    try: () => response.text(),
    catch: (cause) =>
      new JourneyDecodeError({
        cause,
        label: `${method} ${url} response body`,
      }),
  })
}

function decodeJsonEffect(text: string, label: string): Effect.Effect<unknown, JourneyDecodeError> {
  return Effect.try({
    try: () => {
      const parsed: unknown = JSON.parse(text)

      return parsed
    },
    catch: (cause) =>
      new JourneyDecodeError({
        cause,
        label,
      }),
  })
}

function getResponseRequestId(response: Response): string | null {
  return response.headers.get("x-request-id") ?? response.headers.get("x-vercel-id")
}

function buildUrl(
  baseUrl: string,
  path: string,
  query: Record<string, string | number | undefined> = {}
): string {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  const url = new URL(path.replace(/^\//, ""), normalizedBaseUrl)

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value))
    }
  }

  return url.toString()
}
