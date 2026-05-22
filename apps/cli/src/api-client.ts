import {
  buildApiClientUrl,
  requestApiClientJsonEffect,
  type ApiClientFetchLike,
  type ApiClientRuntimeError,
  type ApiClientRuntimeJsonResponse,
  type ApiClientRuntimeRequest,
} from "@repo/api-client/runtime"
import { Effect } from "effect"

import {
  ApiFetchError,
  ApiInvalidJsonResponseError,
  ApiRequestConfigError,
  ApiResponseReadError,
  ApiResponseStatusError,
  type ApiClientError,
} from "./errors.js"

export type FetchLike = ApiClientFetchLike

export type ApiClient = {
  readonly deleteJsonEffect: <T>(
    path: string
  ) => Effect.Effect<ApiClientResponse<T>, ApiClientError>
  readonly getJsonEffect: <T>(path: string) => Effect.Effect<ApiClientResponse<T>, ApiClientError>
  readonly patchJsonEffect: <T>(
    path: string,
    body: unknown
  ) => Effect.Effect<ApiClientResponse<T>, ApiClientError>
  readonly postJsonEffect: <T>(
    path: string,
    body: unknown
  ) => Effect.Effect<ApiClientResponse<T>, ApiClientError>
}

export type ApiClientResponse<T> = {
  data: T
  status: number
  target: string
}

export function createApiClient(options: {
  apiKey?: string
  baseUrl: string
  fetch?: FetchLike
}): ApiClient {
  const fetchImpl = options.fetch ?? fetch
  const deleteJsonEffect = <T>(path: string): Effect.Effect<ApiClientResponse<T>, ApiClientError> =>
    requestJsonEffect<T>({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      fetch: fetchImpl,
      method: "DELETE",
      path,
    })
  const getJsonEffect = <T>(path: string): Effect.Effect<ApiClientResponse<T>, ApiClientError> =>
    requestJsonEffect<T>({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      fetch: fetchImpl,
      method: "GET",
      path,
    })
  const patchJsonEffect = <T>(
    path: string,
    body: unknown
  ): Effect.Effect<ApiClientResponse<T>, ApiClientError> =>
    requestJsonEffect<T>({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      body,
      fetch: fetchImpl,
      method: "PATCH",
      path,
    })
  const postJsonEffect = <T>(
    path: string,
    body: unknown
  ): Effect.Effect<ApiClientResponse<T>, ApiClientError> =>
    requestJsonEffect<T>({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      body,
      fetch: fetchImpl,
      method: "POST",
      path,
    })

  return {
    deleteJsonEffect,
    getJsonEffect,
    patchJsonEffect,
    postJsonEffect,
  }
}

export function buildApiUrl(baseUrl: string, path: string): string {
  return buildApiClientUrl(baseUrl, path)
}

const requestJsonEffect = Effect.fn("cli.apiClient.requestJson")(function* <T>(options: {
  apiKey?: string
  baseUrl: string
  body?: unknown
  fetch: FetchLike
  method: "DELETE" | "GET" | "PATCH" | "POST"
  path: string
}) {
  const response = yield* requestApiClientJsonEffect<T>(
    options satisfies ApiClientRuntimeRequest
  ).pipe(Effect.mapError(toApiClientError))

  return toApiClientResponse(response)
})

function toApiClientResponse<T>(response: ApiClientRuntimeJsonResponse<T>): ApiClientResponse<T> {
  return {
    data: response.data,
    status: response.status,
    target: response.target,
  }
}

function toApiClientError(error: ApiClientRuntimeError): ApiClientError {
  switch (error._tag) {
    case "ApiClientRuntimeFetchError":
      return new ApiFetchError({
        cause: error.cause,
        message: error.message,
        target: error.target,
      })
    case "ApiClientRuntimeInvalidJsonResponseError":
      return new ApiInvalidJsonResponseError({
        body: error.body,
        message: error.message,
        status: error.status,
        target: error.target,
      })
    case "ApiClientRuntimeRequestBodyError":
      return new ApiRequestConfigError({
        cause: error.cause,
        message: error.message,
      })
    case "ApiClientRuntimeResponseReadError":
      return new ApiResponseReadError({
        cause: error.cause,
        message: error.message,
        target: error.target,
      })
    case "ApiClientRuntimeResponseStatusError":
      return new ApiResponseStatusError({
        body: error.body,
        message: error.message,
        status: error.status,
        target: error.target,
      })
    case "ApiClientRuntimeUrlError":
      return new ApiRequestConfigError({
        cause: error.cause,
        message: error.message,
      })
  }
}
