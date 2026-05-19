import { Result, type Result as ResultType } from "better-result"

import {
  ApiFetchError,
  ApiInvalidJsonResponseError,
  ApiResponseReadError,
  ApiResponseStatusError,
  type ApiClientError,
} from "./errors.js"

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

export type ApiClient = {
  deleteJson<T>(path: string): Promise<ApiClientResult<T>>
  getJson<T>(path: string): Promise<ApiClientResult<T>>
  patchJson<T>(path: string, body: unknown): Promise<ApiClientResult<T>>
  postJson<T>(path: string, body: unknown): Promise<ApiClientResult<T>>
}

export type ApiClientResponse<T> = {
  data: T
  status: number
  target: string
}

export type ApiClientResult<T> = ResultType<ApiClientResponse<T>, ApiClientError>

export function createApiClient(options: {
  apiKey?: string
  baseUrl: string
  fetch?: FetchLike
}): ApiClient {
  const fetchImpl = options.fetch ?? fetch

  return {
    deleteJson<T>(path: string): Promise<ApiClientResult<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        fetch: fetchImpl,
        method: "DELETE",
        path,
      })
    },
    getJson<T>(path: string): Promise<ApiClientResult<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        fetch: fetchImpl,
        method: "GET",
        path,
      })
    },
    patchJson<T>(path: string, body: unknown): Promise<ApiClientResult<T>> {
      return requestJson<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        body,
        fetch: fetchImpl,
        method: "PATCH",
        path,
      })
    },
    postJson<T>(path: string, body: unknown): Promise<ApiClientResult<T>> {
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
}): Promise<ApiClientResult<T>> {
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

  const responseResult = await Result.tryPromise({
    try: () => options.fetch(target, init),
    catch: (cause) =>
      new ApiFetchError({
        cause,
        message: cause instanceof Error ? cause.message : String(cause),
        target,
      }),
  })

  if (Result.isError(responseResult)) {
    return responseResult
  }

  const response = responseResult.value
  const bodyResult = await Result.tryPromise({
    try: () => readResponseBody(response),
    catch: (cause) =>
      new ApiResponseReadError({
        cause,
        message: "Failed to read API response.",
        target,
      }),
  })

  if (Result.isError(bodyResult)) {
    return bodyResult
  }

  const body = bodyResult.value

  if (response.ok && !body.ok) {
    return Result.err(
      new ApiInvalidJsonResponseError({
        body: body.body,
        message: "Invalid JSON response.",
        status: response.status,
        target,
      })
    )
  }

  if (!response.ok) {
    return Result.err(
      new ApiResponseStatusError({
        body: body.body,
        message: "Request failed.",
        status: response.status,
        target,
      })
    )
  }

  return Result.ok({
    data: body.body as T,
    status: response.status,
    target,
  })
}
