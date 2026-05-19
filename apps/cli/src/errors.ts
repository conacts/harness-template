import { TaggedError } from "better-result"

export class ApiFetchError extends TaggedError("ApiFetchError")<{
  cause: unknown
  message: string
  target: string
}>() {}

export class ApiResponseReadError extends TaggedError("ApiResponseReadError")<{
  cause: unknown
  message: string
  target: string
}>() {}

export class ApiResponseStatusError extends TaggedError("ApiResponseStatusError")<{
  body: unknown
  message: string
  status: number
  target: string
}>() {}

export class ApiInvalidJsonResponseError extends TaggedError("ApiInvalidJsonResponseError")<{
  body: unknown
  message: string
  status: number
  target: string
}>() {}

export class ApiRequestConfigError extends TaggedError("ApiRequestConfigError")<{
  cause: unknown
  message: string
}>() {}

export type ApiClientError =
  | ApiFetchError
  | ApiInvalidJsonResponseError
  | ApiResponseReadError
  | ApiResponseStatusError

export type ApiCommandError = ApiClientError | ApiRequestConfigError
