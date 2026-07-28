import { Ajv, type ValidateFunction } from "ajv"
import { Data, Effect } from "effect"

import openApiDocument from "./openapi.json" with { type: "json" }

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
  const response = yield* requestApiClientUnknownJsonEffect(request)
  const schemaReference = getOpenApiResponseSchemaReference(request, response.status)
  const responseValidator = yield* Effect.try({
    try: () =>
      openApiValidator.getSchema<T>(schemaReference) ??
      openApiValidator.compile<T>({ $ref: schemaReference }),
    catch: () =>
      new ApiClientRuntimeInvalidJsonResponseError({
        body: response.bodyText,
        message: "Response did not match the generated OpenAPI contract.",
        method: request.method,
        requestId: response.requestId,
        status: response.status,
        target: response.target,
      }),
  })

  if (!validateUnknown(responseValidator, response.data)) {
    return yield* Effect.fail(
      new ApiClientRuntimeInvalidJsonResponseError({
        body: response.bodyText,
        message: "Response did not match the generated OpenAPI contract.",
        method: request.method,
        requestId: response.requestId,
        status: response.status,
        target: response.target,
      })
    )
  }

  return {
    data: response.data,
    requestId: response.requestId,
    status: response.status,
    target: response.target,
  } satisfies ApiClientRuntimeJsonResponse<T>
})

export const requestApiClientUnknownJsonEffect = Effect.fn("apiClient.runtime.requestUnknownJson")(
  function* (request: ApiClientRuntimeRequest) {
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
      bodyText: responseBody.bodyText,
      data: responseBody.body,
      requestId,
      status: response.status,
      target,
    }
  }
)

const openApiSchemaId = "harness://api/openapi.json"
const openApiValidator = new Ajv({
  allErrors: true,
  strict: false,
  validateFormats: false,
})
openApiValidator.addSchema(normalizeOpenApiDocument(openApiDocument), openApiSchemaId)

function getOpenApiResponseSchemaReference(
  request: Pick<ApiClientRuntimeRequest, "method" | "path">,
  status: number
): string {
  const pathTemplate = findOpenApiPathTemplate(request.path)
  return [
    openApiSchemaId,
    "#/paths/",
    escapeJsonPointerSegment(pathTemplate),
    "/",
    request.method.toLowerCase(),
    "/responses/",
    status,
    "/content/application~1json/schema",
  ].join("")
}

function validateUnknown<T>(validator: ValidateFunction<T>, value: unknown): value is T {
  return validator(value)
}

function findOpenApiPathTemplate(path: string): string {
  const pathTemplate = Object.keys(openApiDocument.paths).find((candidate) =>
    matchesOpenApiPath(candidate, path)
  )

  if (pathTemplate === undefined || pathTemplate.length === 0) {
    throw new Error(`No generated OpenAPI path matches ${path}.`)
  }

  return pathTemplate
}

function matchesOpenApiPath(template: string, path: string): boolean {
  const templateSegments = template.split("/")
  const pathSegments = path.split("/")

  return (
    templateSegments.length === pathSegments.length &&
    templateSegments.every(
      (segment, index) =>
        (segment.startsWith("{") && segment.endsWith("}")) || segment === pathSegments[index]
    )
  )
}

function escapeJsonPointerSegment(value: string): string {
  return value.replaceAll("~", "~0").replaceAll("/", "~1")
}

function normalizeOpenApiDocument(document: typeof openApiDocument) {
  return {
    ...document,
    components: {
      ...document.components,
      schemas: Object.fromEntries(
        Object.entries(document.components.schemas).map(([name, schema]) => [
          name,
          normalizeOpenApiSchema(schema),
        ])
      ),
    },
  }
}

function normalizeOpenApiSchema(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeOpenApiSchema)
  }

  if (!isUnknownRecord(value)) {
    return value
  }

  const normalized = Object.fromEntries(
    Object.entries(value)
      .filter(
        ([key, entry]) =>
          key !== "nullable" &&
          !(
            (key === "exclusiveMinimum" || key === "exclusiveMaximum") &&
            typeof entry === "boolean"
          )
      )
      .map(([key, entry]) => [key, normalizeOpenApiSchema(entry)])
  )

  if (value.exclusiveMinimum === true && typeof value.minimum === "number") {
    normalized.exclusiveMinimum = value.minimum
    delete normalized.minimum
  }
  if (value.exclusiveMaximum === true && typeof value.maximum === "number") {
    normalized.exclusiveMaximum = value.maximum
    delete normalized.maximum
  }

  if (value.nullable === true) {
    if (typeof normalized.type === "string") {
      normalized.type = [normalized.type, "null"]
    } else if (isStringArray(normalized.type) && !normalized.type.includes("null")) {
      normalized.type = [...normalized.type, "null"]
    } else if (hasJsonSchemaConstraint(normalized)) {
      return {
        anyOf: [normalized, { type: "null" }],
      }
    }
  }

  return normalized
}

function hasJsonSchemaConstraint(schema: Record<string, unknown>): boolean {
  return Object.keys(schema).some((key) => !isJsonSchemaAnnotationKey(key))
}

function isJsonSchemaAnnotationKey(key: string): boolean {
  return [
    "$comment",
    "default",
    "deprecated",
    "description",
    "example",
    "examples",
    "readOnly",
    "title",
    "writeOnly",
  ].includes(key)
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((entry: unknown) => typeof entry === "string")
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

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

  if (request.apiKey !== undefined && request.apiKey.length > 0) {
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
