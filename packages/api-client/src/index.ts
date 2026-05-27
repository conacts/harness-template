import type { operations } from "./openapi.generated.js"

export * from "./client.js"
export type { components, operations, paths } from "./openapi.generated.js"

export type JsonContent<T> = T extends {
  content: {
    "application/json": infer Body
  }
}
  ? Body
  : never

export type OperationResponse<
  OperationId extends keyof operations,
  Status extends keyof operations[OperationId]["responses"],
> = JsonContent<operations[OperationId]["responses"][Status]>

export type OperationRequestBody<OperationId extends keyof operations> =
  operations[OperationId] extends {
    requestBody: infer RequestBody
  }
    ? JsonContent<RequestBody>
    : never

export type OperationQuery<OperationId extends keyof operations> = operations[OperationId] extends {
  parameters: {
    query?: infer Query
  }
}
  ? Query
  : never

export type OperationPathParams<OperationId extends keyof operations> =
  operations[OperationId] extends {
    parameters: {
      path?: infer Params
    }
  }
    ? Params
    : never
