import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"

export type HealthResponse = OperationResponse<"getHealth", 200>
export type ReadinessResponse = OperationResponse<"getReady", 200>
export type ApiKeyContextResponse = OperationResponse<"getApiKeyContext", 200>
export type ProjectResponse = OperationResponse<"getProject", 200>
export type ProjectListResponse = OperationResponse<"listProjects", 200>
export type DeleteProjectResponse = OperationResponse<"deleteProject", 200>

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
    createProject(body: OperationRequestBody<"createProject">) {
      return requestJson<ProjectResponse>(options, {
        body,
        method: "POST",
        path: "/projects",
      })
    },
    deleteProject(params: OperationPathParams<"deleteProject">) {
      return requestJson<DeleteProjectResponse>(options, {
        method: "DELETE",
        path: `/projects/${encodeURIComponent(params.projectId)}`,
      })
    },
    getApiKeyContext() {
      return requestJson<ApiKeyContextResponse>(options, {
        method: "GET",
        path: "/identity/api-key/context",
      })
    },
    getProject(params: OperationPathParams<"getProject">) {
      return requestJson<ProjectResponse>(options, {
        method: "GET",
        path: `/projects/${encodeURIComponent(params.projectId)}`,
      })
    },
    health() {
      return requestJson<HealthResponse>(options, {
        method: "GET",
        path: "/health",
      })
    },
    listProjects(query: OperationQuery<"listProjects"> = {}) {
      return requestJson<ProjectListResponse>(options, {
        method: "GET",
        path: "/projects",
        query,
      })
    },
    ready() {
      return requestJson<ReadinessResponse>(options, {
        method: "GET",
        path: "/ready",
      })
    },
    updateProject(
      params: OperationPathParams<"updateProject">,
      body: OperationRequestBody<"updateProject">
    ) {
      return requestJson<ProjectResponse>(options, {
        body,
        method: "PATCH",
        path: `/projects/${encodeURIComponent(params.projectId)}`,
      })
    },
  }
}

export type E2eApiClient = ReturnType<typeof createE2eApiClient>

async function requestJson<T>(
  clientOptions: E2eApiClientOptions,
  requestOptions: RequestOptions
): Promise<T> {
  const url = buildUrl(
    clientOptions.baseUrl,
    requestOptions.path,
    requestOptions.query
  )
  const response = await fetch(url, {
    body:
      requestOptions.body === undefined
        ? undefined
        : JSON.stringify(requestOptions.body),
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

    throw new E2eApiError(
      `${requestOptions.method} ${url} failed with ${response.status}.`,
      {
        body,
        method: requestOptions.method,
        status: response.status,
        url,
      }
    )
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
