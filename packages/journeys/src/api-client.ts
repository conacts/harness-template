import type { OperationPathParams, OperationQuery, OperationRequestBody } from "@repo/api-client"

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

export type CreateAgentProfileRequest = OperationRequestBody<"createAgentProfile">
export type StartAgentRunRequest = OperationRequestBody<"startAgentRun">
export type ListAgentRunsQuery = OperationQuery<"listAgentRuns">
export type RecordAgentStepRequest = OperationRequestBody<"recordAgentStep">
export type RecordAgentToolInvocationRequest = OperationRequestBody<"recordAgentToolInvocation">
export type RequestAgentApprovalRequest = OperationRequestBody<"requestAgentApproval">
export type ResolveAgentApprovalRequest = OperationRequestBody<"resolveAgentApproval">
export type FailAgentRunRequest = OperationRequestBody<"failAgentRun">
export type CancelAgentRunRequest = OperationRequestBody<"cancelAgentRun">
export type CreateWorkspaceRequest = OperationRequestBody<"createWorkspace">

export class JourneyApiError extends Error {
  constructor(
    message: string,
    readonly details: {
      readonly body: string
      readonly method: string
      readonly status: number
      readonly url: string
    }
  ) {
    super(message)
  }
}

export function createJourneyApiClient(options: JourneyApiClientOptions) {
  return {
    cancelAgentRun(params: OperationPathParams<"cancelAgentRun">, body: CancelAgentRunRequest) {
      return requestJson(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/cancel`,
      })
    },
    completeAgentRun(params: OperationPathParams<"completeAgentRun">) {
      return requestJson(options, {
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/complete`,
      })
    },
    createAgentProfile(body: CreateAgentProfileRequest) {
      return requestJson(options, {
        body,
        method: "POST",
        path: "/agents/profiles",
      })
    },
    createWorkspace(body: CreateWorkspaceRequest) {
      return requestJson(options, {
        body,
        method: "POST",
        path: "/workspaces",
      })
    },
    failAgentRun(params: OperationPathParams<"failAgentRun">, body: FailAgentRunRequest) {
      return requestJson(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/fail`,
      })
    },
    getAgentRun(params: OperationPathParams<"getAgentRun">) {
      return requestJson(options, {
        method: "GET",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}`,
      })
    },
    health() {
      return requestJson(options, {
        method: "GET",
        path: "/health",
      })
    },
    listAgentRuns(query: ListAgentRunsQuery = {}) {
      return requestJson(options, {
        method: "GET",
        path: "/agents/runs",
        query: {
          limit: query.limit,
          status: query.status,
        },
      })
    },
    ready() {
      return requestJson(options, {
        method: "GET",
        path: "/ready",
      })
    },
    recordAgentStep(params: OperationPathParams<"recordAgentStep">, body: RecordAgentStepRequest) {
      return requestJson(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/steps`,
      })
    },
    recordAgentToolInvocation(
      params: OperationPathParams<"recordAgentToolInvocation">,
      body: RecordAgentToolInvocationRequest
    ) {
      return requestJson(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/tool-invocations`,
      })
    },
    requestAgentApproval(
      params: OperationPathParams<"requestAgentApproval">,
      body: RequestAgentApprovalRequest
    ) {
      return requestJson(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/approvals`,
      })
    },
    resolveAgentApproval(
      params: OperationPathParams<"resolveAgentApproval">,
      body: ResolveAgentApprovalRequest
    ) {
      return requestJson(options, {
        body,
        method: "POST",
        path: `/agents/approvals/${encodeURIComponent(params.approvalRequestId)}/resolve`,
      })
    },
    startAgentRun(body: StartAgentRunRequest) {
      return requestJson(options, {
        body,
        method: "POST",
        path: "/agents/runs",
      })
    },
  }
}

export type JourneyApiClient = ReturnType<typeof createJourneyApiClient>

async function requestJson(
  clientOptions: JourneyApiClientOptions,
  requestOptions: RequestOptions
): Promise<unknown> {
  const url = buildUrl(clientOptions.baseUrl, requestOptions.path, requestOptions.query)
  const response = await fetch(url, {
    body: requestOptions.body === undefined ? undefined : JSON.stringify(requestOptions.body),
    headers: {
      accept: "application/json",
      ...(requestOptions.body === undefined
        ? {}
        : {
            "content-type": "application/json",
          }),
      "x-api-key": clientOptions.apiKey,
    },
    method: requestOptions.method,
  })

  if (!response.ok) {
    const body = await response.text().catch(() => "")
    const bodySummary = body ? ` Body: ${body}` : ""

    throw new JourneyApiError(
      `${requestOptions.method} ${url} failed with ${response.status}.${bodySummary}`,
      {
        body,
        method: requestOptions.method,
        status: response.status,
        url,
      }
    )
  }

  const text = await response.text()

  if (text.length === 0) {
    return null
  }

  const parsed: unknown = JSON.parse(text)

  return parsed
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
