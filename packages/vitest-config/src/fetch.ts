export function readFetchInputUrl(input: string | URL | Request): string {
  if (typeof input === "string") {
    return input
  }

  return input instanceof URL ? input.href : input.url
}

export function readRequestBodyText(body: BodyInit | null | undefined): string | undefined {
  if (body === null || body === undefined) {
    return undefined
  }

  if (typeof body !== "string") {
    throw new TypeError("Expected the request body to be a string.")
  }

  return body
}

export function parseJsonRequestBody(body: BodyInit | null | undefined): unknown {
  const text = readRequestBodyText(body)

  if (text === undefined) {
    throw new TypeError("Expected a JSON request body.")
  }

  return JSON.parse(text)
}

export function parseOptionalJsonRequestBody(body: BodyInit | null | undefined): unknown {
  if (body === null || body === undefined || body === "") {
    return undefined
  }

  return parseJsonRequestBody(body)
}
