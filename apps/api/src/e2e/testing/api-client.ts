import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"

export type HealthResponse = OperationResponse<"getHealth", 200>
export type ReadinessResponse = OperationResponse<"getReady", 200>
export type ApiKeyContextResponse = OperationResponse<"getApiKeyContext", 200>
export type WorkspaceResponse = OperationResponse<"getWorkspace", 200>
export type WorkspaceListResponse = OperationResponse<"listWorkspaces", 200>
export type DeleteWorkspaceResponse = OperationResponse<"deleteWorkspace", 200>

export type E2eApiClientOptions = {
  apiKey: string
  baseUrl: string
}

type RequestOptions = {
  body?: unknown
  method: "DELETE" | "GET" | "PATCH" | "POST"
  path: string
  query?: Record<string, string | undefined>
}

export class E2eApiError extends Error {
  constructor(
    message: string,
    readonly details: {
      body: string
      method: string
      status: number
      url: string
    }
  ) {
    super(message)
  }
}

export function createE2eApiClient(options: E2eApiClientOptions) {
  return {
    createWorkspace(body: OperationRequestBody<"createWorkspace">) {
      return requestJson<WorkspaceResponse>(options, {
        body,
        method: "POST",
        path: "/workspaces",
      })
    },
    deleteWorkspace(params: OperationPathParams<"deleteWorkspace">) {
      return requestJson<DeleteWorkspaceResponse>(options, {
        method: "DELETE",
        path: `/workspaces/${encodeURIComponent(params.workspaceId)}`,
      })
    },
    getApiKeyContext() {
      return requestJson<ApiKeyContextResponse>(options, {
        method: "GET",
        path: "/identity/api-key/context",
      })
    },
    getWorkspace(params: OperationPathParams<"getWorkspace">) {
      return requestJson<WorkspaceResponse>(options, {
        method: "GET",
        path: `/workspaces/${encodeURIComponent(params.workspaceId)}`,
      })
    },
    health() {
      return requestJson<HealthResponse>(options, {
        method: "GET",
        path: "/health",
      })
    },
    listWorkspaces(query: OperationQuery<"listWorkspaces"> = {}) {
      return requestJson<WorkspaceListResponse>(options, {
        method: "GET",
        path: "/workspaces",
        query,
      })
    },
    ready() {
      return requestJson<ReadinessResponse>(options, {
        method: "GET",
        path: "/ready",
      })
    },
    updateWorkspace(
      params: OperationPathParams<"updateWorkspace">,
      body: OperationRequestBody<"updateWorkspace">
    ) {
      return requestJson<WorkspaceResponse>(options, {
        body,
        method: "PATCH",
        path: `/workspaces/${encodeURIComponent(params.workspaceId)}`,
      })
    },
  }
}

export type E2eApiClient = ReturnType<typeof createE2eApiClient>

async function requestJson<T>(
  clientOptions: E2eApiClientOptions,
  requestOptions: RequestOptions
): Promise<T> {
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

    throw new E2eApiError(`${requestOptions.method} ${url} failed with ${response.status}.`, {
      body,
      method: requestOptions.method,
      status: response.status,
      url,
    })
  }

  return (await response.json()) as T
}

function buildUrl(
  baseUrl: string,
  path: string,
  query: Record<string, string | undefined> = {}
): string {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  const url = new URL(path.replace(/^\//, ""), normalizedBaseUrl)

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      url.searchParams.set(key, value)
    }
  }

  return url.toString()
}
