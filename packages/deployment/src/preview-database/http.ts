import { PreviewDatabaseLifecycleError } from "./types.js"

export const providerRequest = async <T>({
  init,
  notFoundIsSuccess = false,
  operation,
  parse,
  url,
}: {
  init: RequestInit
  notFoundIsSuccess?: boolean
  operation: string
  parse: (value: unknown) => T
  url: URL
}): Promise<T> => {
  let response: Response

  try {
    response = await fetch(url, init)
  } catch (cause) {
    throw new PreviewDatabaseLifecycleError(
      "provider_unreachable",
      `${operation} could not reach the provider.`,
      true,
      cause
    )
  }

  if (!response.ok && !(notFoundIsSuccess && response.status === 404)) {
    throw new PreviewDatabaseLifecycleError(
      "provider_request_failed",
      `${operation} failed with provider status ${response.status}.`,
      response.status === 423 || response.status === 429 || response.status >= 500
    )
  }

  if (response.status === 204 || (notFoundIsSuccess && response.status === 404)) {
    return parse(undefined)
  }

  try {
    return parse(await response.json())
  } catch (cause) {
    throw new PreviewDatabaseLifecycleError(
      "provider_response_invalid",
      `${operation} returned an invalid response.`,
      false,
      cause
    )
  }
}

export const providerDelete = async (input: Omit<Parameters<typeof providerRequest>[0], "parse">) =>
  providerRequest({ ...input, parse: () => undefined })
