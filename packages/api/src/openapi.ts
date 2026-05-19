export const jsonContentType = "application/json" as const

export function jsonContent<Schema>(schema: Schema) {
  return {
    [jsonContentType]: {
      schema,
    },
  }
}

export function jsonResponse<Schema>(description: string, schema: Schema) {
  return {
    content: jsonContent(schema),
    description,
  }
}
