import { Data } from "effect"

export class ApiFetchError extends Data.TaggedError("ApiFetchError")<{
  readonly cause: unknown
  readonly message: string
  readonly target: string
}> {}

export class ApiResponseReadError extends Data.TaggedError("ApiResponseReadError")<{
  readonly cause: unknown
  readonly message: string
  readonly target: string
}> {}

export class ApiResponseStatusError extends Data.TaggedError("ApiResponseStatusError")<{
  readonly body: unknown
  readonly message: string
  readonly status: number
  readonly target: string
}> {}

export class ApiInvalidJsonResponseError extends Data.TaggedError("ApiInvalidJsonResponseError")<{
  readonly body: unknown
  readonly message: string
  readonly status: number
  readonly target: string
}> {}

export class ApiRequestConfigError extends Data.TaggedError("ApiRequestConfigError")<{
  readonly cause: unknown
  readonly message: string
}> {}

export type ApiClientError =
  | ApiFetchError
  | ApiInvalidJsonResponseError
  | ApiRequestConfigError
  | ApiResponseReadError
  | ApiResponseStatusError
