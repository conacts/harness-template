export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>

export type ApiClient = {
  getJson<T>(path: string): Promise<ApiClientResponse<T>>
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
    async getJson<T>(path: string): Promise<ApiClientResponse<T>> {
      const target = buildApiUrl(options.baseUrl, path)
      const headers = new Headers({
        accept: "application/json",
      })

      if (options.apiKey) {
        headers.set("x-api-key", options.apiKey)
      }

      let response: Response

      try {
        response = await fetchImpl(target, {
          headers,
          method: "GET",
        })
      } catch (error) {
        throw new ApiRequestError({
          message: error instanceof Error ? error.message : String(error),
          target,
        })
      }

      const body = await readResponseBody(response)

      if (!response.ok) {
        throw new ApiRequestError({
          body,
          message: "Request failed.",
          status: response.status,
          target,
        })
      }

      return {
        data: body as T,
        status: response.status,
        target,
      }
    },
  }
}

export function buildApiUrl(baseUrl: string, path: string): string {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  const normalizedPath = path.replace(/^\/+/, "")

  return new URL(normalizedPath, normalizedBaseUrl).toString()
}

async function readResponseBody(response: Response): Promise<unknown> {
  const rawBody = await response.text()

  if (rawBody === "") {
    return null
  }

  const contentType = response.headers.get("content-type") ?? ""

  if (!contentType.includes("application/json")) {
    return rawBody
  }

  try {
    return JSON.parse(rawBody)
  } catch {
    return rawBody
  }
}
