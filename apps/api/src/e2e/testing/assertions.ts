import type { ApiErrorCode } from "@repo/api"
import { expect } from "vitest"

import { E2eApiError } from "./api-client.js"

export type ExpectedE2eApiError = {
  code: ApiErrorCode
  error: string
  status: number
}

export async function expectE2eApiError(
  promise: Promise<unknown>,
  expected: ExpectedE2eApiError
): Promise<void> {
  let error: unknown

  try {
    await promise
  } catch (caught) {
    error = caught
  }

  if (!error) {
    throw new Error(`Expected API request to fail with ${expected.status}, but it resolved.`)
  }

  expect(error).toBeInstanceOf(E2eApiError)

  const apiError = error as E2eApiError

  expect(apiError.details.status).toBe(expected.status)
  expect(parseErrorBody(apiError.details.body)).toEqual({
    code: expected.code,
    error: expected.error,
  })
}

function parseErrorBody(body: string): unknown {
  try {
    return JSON.parse(body)
  } catch {
    return body
  }
}
