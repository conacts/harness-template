export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>

export type ApiClient = {
  deleteJson<T>(path: string): Promise<ApiClientResponse<T>>
  getJson<T>(path: string): Promise<ApiClientResponse<T>>
  patchJson<T>(path: string, body: unknown): Promise<ApiClientResponse<T>>
  postJson<T>(path: string, body: unknown): Promise<ApiClientResponse<T>>
}

export type ApiClientResponse<T> = {
  data: T
  status: number
  target: string
}

export class ApiRequestError extends Error {
  readonly body: unknown
  readonly status?: number
  readonly target?: string

  constructor(options: {
    body?: unknown
    message: string
    status?: number
    target?: string
  }) {
    super(options.message)
    this.name = "ApiRequestError"
    this.body = options.body
    this.status = options.status
    this.target = options.target
  }
}

export function createApiClient(options: {
  apiKey?: string
  baseUrl: string
  fetch?: FetchLike
}): ApiClient {
  const fetchImpl = options.fetch ?? fetch

  return {
    deleteJson<T>(path: string): Promise<ApiClientResponse<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        fetch: fetchImpl,
        method: "DELETE",
        path,
      })
    },
    async getJson<T>(path: string): Promise<ApiClientResponse<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        fetch: fetchImpl,
        method: "GET",
        path,
      })
    },
    patchJson<T>(path: string, body: unknown): Promise<ApiClientResponse<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        body,
        fetch: fetchImpl,
        method: "PATCH",
        path,
      })
    },
    postJson<T>(path: string, body: unknown): Promise<ApiClientResponse<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        body,
        fetch: fetchImpl,
        method: "POST",
        path,
      })
    },
  }
}

export function buildApiUrl(baseUrl: string, path: string): string {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  const normalizedPath = path.replace(/^\/+/, "")

  return new URL(normalizedPath, normalizedBaseUrl).toString()
}

type ResponseBody =
  | {
      body: unknown
      ok: true
    }
  | {
      body: string
      ok: false
    }

async function readResponseBody(response: Response): Promise<ResponseBody> {
  const rawBody = await response.text()

  if (rawBody === "") {
    return {
      body: null,
      ok: true,
    }
  }

  const contentType = response.headers.get("content-type") ?? ""

  if (!contentType.includes("application/json")) {
    return {
      body: rawBody,
      ok: true,
    }
  }

  try {
    return {
      body: JSON.parse(rawBody),
      ok: true,
    }
  } catch {
    return {
      body: rawBody,
      ok: false,
    }
  }
}

async function requestJson<T>(options: {
  apiKey?: string
  baseUrl: string
  body?: unknown
  fetch: FetchLike
  method: "DELETE" | "GET" | "PATCH" | "POST"
  path: string
}): Promise<ApiClientResponse<T>> {
  const target = buildApiUrl(options.baseUrl, options.path)
  const headers = new Headers({
    accept: "application/json",
  })
  const init: RequestInit = {
    headers,
    method: options.method,
  }

  if (options.apiKey) {
    headers.set("x-api-key", options.apiKey)
  }

  if (options.body !== undefined) {
    headers.set("content-type", "application/json")
    init.body = JSON.stringify(options.body)
  }

  let response: Response

  try {
    response = await options.fetch(target, init)
  } catch (error) {
    throw new ApiRequestError({
      message: error instanceof Error ? error.message : String(error),
      target,
    })
  }

  const body = await readResponseBody(response)

  if (response.ok && !body.ok) {
    throw new ApiRequestError({
      body: body.body,
      message: "Invalid JSON response.",
      status: response.status,
      target,
    })
  }

  if (!response.ok) {
    throw new ApiRequestError({
      body: body.body,
      message: "Request failed.",
      status: response.status,
      target,
    })
  }

  return {
    data: body.body as T,
    status: response.status,
    target,
  }
}
