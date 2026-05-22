import { Data, Effect } from "effect"

export type ApiClientFetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>

export type ApiClientRequestMethod = "DELETE" | "GET" | "PATCH" | "POST"

export type ApiClientQuery = Record<string, boolean | number | string | undefined>

export type ApiClientRuntimeJsonResponse<T> = {
  readonly data: T
  readonly requestId: string | null
  readonly status: number
  readonly target: string
}

export type ApiClientRuntimeRequest = {
  readonly apiKey?: string
  readonly baseUrl: string
  readonly body?: unknown
  readonly fetch?: ApiClientFetchLike
  readonly method: ApiClientRequestMethod
  readonly path: string
  readonly query?: ApiClientQuery
}

export class ApiClientRuntimeUrlError extends Data.TaggedError("ApiClientRuntimeUrlError")<{
  readonly baseUrl: string
  readonly cause: unknown
  readonly message: string
  readonly path: string
}> {}

export class ApiClientRuntimeRequestBodyError extends Data.TaggedError(
  "ApiClientRuntimeRequestBodyError"
)<{
  readonly cause: unknown
  readonly message: string
  readonly method: ApiClientRequestMethod
  readonly target: string
}> {}

export class ApiClientRuntimeFetchError extends Data.TaggedError("ApiClientRuntimeFetchError")<{
  readonly cause: unknown
  readonly message: string
  readonly method: ApiClientRequestMethod
  readonly target: string
}> {}

export class ApiClientRuntimeResponseReadError extends Data.TaggedError(
  "ApiClientRuntimeResponseReadError"
)<{
  readonly cause: unknown
  readonly message: string
  readonly method: ApiClientRequestMethod
  readonly target: string
}> {}

export class ApiClientRuntimeInvalidJsonResponseError extends Data.TaggedError(
  "ApiClientRuntimeInvalidJsonResponseError"
)<{
  readonly body: string
  readonly message: string
  readonly method: ApiClientRequestMethod
  readonly requestId: string | null
  readonly status: number
  readonly target: string
}> {}

export class ApiClientRuntimeResponseStatusError extends Data.TaggedError(
  "ApiClientRuntimeResponseStatusError"
)<{
  readonly body: unknown
  readonly bodyText: string
  readonly message: string
  readonly method: ApiClientRequestMethod
  readonly requestId: string | null
  readonly status: number
  readonly target: string
}> {}

export type ApiClientRuntimeError =
  | ApiClientRuntimeFetchError
  | ApiClientRuntimeInvalidJsonResponseError
  | ApiClientRuntimeRequestBodyError
  | ApiClientRuntimeResponseReadError
  | ApiClientRuntimeResponseStatusError
  | ApiClientRuntimeUrlError

export function buildApiClientUrl(
  baseUrl: string,
  path: string,
  query: ApiClientQuery = {}
): string {
  const normalizedBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`
  const url = new URL(path.replace(/^\/+/, ""), normalizedBaseUrl)

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value))
    }
  }

  return url.toString()
}

export function requestApiClientJson<T>(
  request: ApiClientRuntimeRequest
): Promise<ApiClientRuntimeJsonResponse<T>> {
  return Effect.runPromise(requestApiClientJsonEffect<T>(request))
}

export const requestApiClientJsonEffect = Effect.fn("apiClient.runtime.requestJson")(function* <T>(
  request: ApiClientRuntimeRequest
) {
  const target = yield* buildApiClientUrlEffect(request)
  const body = yield* encodeRequestBodyEffect(request, target)
  const response = yield* fetchResponseEffect(request, target, body)
  const responseBody = yield* readResponseBodyEffect(response, request.method, target)
  const requestId = getResponseRequestId(response)

  if (response.ok && !responseBody.ok) {
    return yield* Effect.fail(
      new ApiClientRuntimeInvalidJsonResponseError({
        body: responseBody.bodyText,
        message: "Invalid JSON response.",
        method: request.method,
        requestId,
        status: response.status,
        target,
      })
    )
  }

  if (!response.ok) {
    return yield* Effect.fail(
      new ApiClientRuntimeResponseStatusError({
        body: responseBody.body,
        bodyText: responseBody.bodyText,
        message: "Request failed.",
        method: request.method,
        requestId,
        status: response.status,
        target,
      })
    )
  }

  return {
    data: responseBody.body as T,
    requestId,
    status: response.status,
    target,
  } satisfies ApiClientRuntimeJsonResponse<T>
})

type ResponseBody =
  | {
      readonly body: unknown
      readonly bodyText: string
      readonly ok: true
    }
  | {
      readonly body: string
      readonly bodyText: string
      readonly ok: false
    }

const maximumTextResponseBodyLength = 1_000

function buildApiClientUrlEffect(
  request: ApiClientRuntimeRequest
): Effect.Effect<string, ApiClientRuntimeUrlError> {
  return Effect.try({
    try: () => buildApiClientUrl(request.baseUrl, request.path, request.query),
    catch: (cause) =>
      new ApiClientRuntimeUrlError({
        baseUrl: request.baseUrl,
        cause,
        message: "Invalid API request URL.",
        path: request.path,
      }),
  })
}

function encodeRequestBodyEffect(
  request: ApiClientRuntimeRequest,
  target: string
): Effect.Effect<string | undefined, ApiClientRuntimeRequestBodyError> {
  if (request.body === undefined) {
    return Effect.succeed(undefined)
  }

  return Effect.try({
    try: () => JSON.stringify(request.body),
    catch: (cause) =>
      new ApiClientRuntimeRequestBodyError({
        cause,
        message: "Failed to encode API request body.",
        method: request.method,
        target,
      }),
  })
}

function fetchResponseEffect(
  request: ApiClientRuntimeRequest,
  target: string,
  body: string | undefined
): Effect.Effect<Response, ApiClientRuntimeFetchError> {
  const headers = new Headers({
    accept: "application/json",
  })
  const init: RequestInit = {
    headers,
    method: request.method,
  }
  const fetchImpl = request.fetch ?? fetch

  if (request.apiKey) {
    headers.set("x-api-key", request.apiKey)
  }

  if (body !== undefined) {
    headers.set("content-type", "application/json")
    init.body = body
  }

  return Effect.tryPromise({
    try: () => fetchImpl(target, init),
    catch: (cause) =>
      new ApiClientRuntimeFetchError({
        cause,
        message: cause instanceof Error ? cause.message : String(cause),
        method: request.method,
        target,
      }),
  })
}

function readResponseBodyEffect(
  response: Response,
  method: ApiClientRequestMethod,
  target: string
): Effect.Effect<ResponseBody, ApiClientRuntimeResponseReadError> {
  return Effect.tryPromise({
    try: () => readResponseBody(response),
    catch: (cause) =>
      new ApiClientRuntimeResponseReadError({
        cause,
        message: "Failed to read API response.",
        method,
        target,
      }),
  })
}

async function readResponseBody(response: Response): Promise<ResponseBody> {
  const rawBody = await response.text()

  if (rawBody === "") {
    return {
      body: null,
      bodyText: "",
      ok: true,
    }
  }

  const contentType = response.headers.get("content-type") ?? ""
  const bodyText = summarizeTextResponseBody(rawBody)

  const shouldParseJson = response.ok || contentType.includes("application/json")

  if (!shouldParseJson) {
    return {
      body: bodyText,
      bodyText,
      ok: true,
    }
  }

  try {
    return {
      body: JSON.parse(rawBody) as unknown,
      bodyText,
      ok: true,
    }
  } catch {
    return {
      body: bodyText,
      bodyText,
      ok: false,
    }
  }
}

function summarizeTextResponseBody(body: string): string {
  if (body.length <= maximumTextResponseBodyLength) {
    return body
  }

  const truncatedCharacterCount = body.length - maximumTextResponseBodyLength

  return `${body.slice(0, maximumTextResponseBodyLength)}... [truncated ${truncatedCharacterCount} characters]`
}

function getResponseRequestId(response: Response): string | null {
  return response.headers.get("x-request-id") ?? response.headers.get("x-vercel-id")
}
