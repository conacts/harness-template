import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { requestApiClientJson, type ApiClientRuntimeError } from "@repo/api-client/runtime"

export type HealthResponse = OperationResponse<"getHealth", 200>
export type ReadinessResponse = OperationResponse<"getReady", 200>
export type ApiKeyContextResponse = OperationResponse<"getApiKeyContext", 200>
export type SessionActorContextResponse = OperationResponse<"getSessionActorContext", 200>
export type WorkspaceResponse = OperationResponse<"getWorkspace", 200>
export type WorkspaceListResponse = OperationResponse<"listWorkspaces", 200>
export type DeleteWorkspaceResponse = OperationResponse<"deleteWorkspace", 200>

export type E2eApiClientOptions = {
  apiKey?: string
  baseUrl: string
  cookie?: string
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
    getSessionActorContext(query: OperationQuery<"getSessionActorContext"> = {}) {
      return requestJson<SessionActorContextResponse>(options, {
        method: "GET",
        path: "/identity/session/context",
        query,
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
  try {
    const response = await requestApiClientJson<T>({
      apiKey: clientOptions.apiKey,
      baseUrl: clientOptions.baseUrl,
      body: requestOptions.body,
      fetch:
        clientOptions.cookie !== undefined && clientOptions.cookie.length > 0
          ? createCookieFetch(clientOptions.cookie)
          : undefined,
      method: requestOptions.method,
      path: requestOptions.path,
      query: requestOptions.query,
    })

    return response.data
  } catch (error) {
    throw toE2eApiError(error)
  }
}

function createCookieFetch(cookie: string) {
  return (input: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers)

    headers.set("cookie", cookie)

    return fetch(input, {
      ...init,
      headers,
    })
  }
}

function toE2eApiError(error: unknown): E2eApiError {
  if (isApiClientRuntimeError(error)) {
    switch (error._tag) {
      case "ApiClientRuntimeResponseStatusError":
        return new E2eApiError(`${error.method} ${error.target} failed with ${error.status}.`, {
          body: error.bodyText,
          method: error.method,
          status: error.status,
          url: error.target,
        })
      case "ApiClientRuntimeFetchError":
        return new E2eApiError(
          `${error.method} ${error.target} failed before receiving an HTTP response.`,
          {
            body: "",
            method: error.method,
            status: 0,
            url: error.target,
          }
        )
      case "ApiClientRuntimeInvalidJsonResponseError":
        return new E2eApiError(`${error.method} ${error.target} returned invalid JSON.`, {
          body: error.body,
          method: error.method,
          status: error.status,
          url: error.target,
        })
      case "ApiClientRuntimeRequestBodyError":
      case "ApiClientRuntimeResponseReadError":
        return new E2eApiError(error.message, {
          body: "",
          method: error.method,
          status: 0,
          url: error.target,
        })
      case "ApiClientRuntimeUrlError":
        return new E2eApiError(error.message, {
          body: "",
          method: "GET",
          status: 0,
          url: `${error.baseUrl}${error.path}`,
        })
    }
  }

  return new E2eApiError("Unexpected API client failure.", {
    body: error instanceof Error ? error.message : String(error),
    method: "GET",
    status: 0,
    url: "",
  })
}

function isApiClientRuntimeError(error: unknown): error is ApiClientRuntimeError {
  return (
    typeof error === "object" &&
    error !== null &&
    "_tag" in error &&
    typeof error._tag === "string" &&
    error._tag.startsWith("ApiClientRuntime")
  )
}
