import { Effect } from "effect"

import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "./index.js"
import type { operations } from "./openapi.generated.js"
import {
  requestApiClientJsonEffect,
  type ApiClientFetchLike,
  type ApiClientQuery,
  type ApiClientRequestMethod,
  type ApiClientRuntimeError,
  type ApiClientRuntimeJsonResponse,
} from "./runtime.js"

export type ApiClientOptions = {
  readonly apiKey?: string
  readonly baseUrl: string
  readonly fetch?: ApiClientFetchLike
}

export type ApiClientOperationSuccess<T> = {
  readonly data: T
  readonly ok: true
  readonly requestId: string | null
  readonly status: number
  readonly target: string
}

export type ApiClientOperationFailure = {
  readonly error: ApiClientOperationError
  readonly ok: false
  readonly requestId?: string | null
  readonly status?: number
  readonly target?: string
}

export type ApiClientOperationResult<T> = ApiClientOperationFailure | ApiClientOperationSuccess<T>

export type ApiClientOperationError = {
  readonly body?: unknown
  readonly bodyText?: string
  readonly cause?: unknown
  readonly message: string
  readonly method?: ApiClientRequestMethod
  readonly requestId?: string | null
  readonly status?: number
  readonly target?: string
  readonly type: ApiClientRuntimeError["_tag"]
}

export type ApiOperationEffect<T> = Effect.Effect<ApiClientOperationResult<T>>

export type ApiOperationsClient = {
  readonly documents: DocumentsApiOperations
  readonly evidence: EvidenceApiOperations
  readonly workspaces: WorkspacesApiOperations
}

type OperationStatus<OperationId extends keyof operations> =
  keyof operations[OperationId]["responses"]

type OperationPromise<
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = Promise<ApiClientOperationResult<OperationResponse<OperationId, Status>>>

type OperationEffect<
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = ApiOperationEffect<OperationResponse<OperationId, Status>>

type OperationCall<
  Input,
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = (input: Input) => OperationPromise<OperationId, Status>

type OperationEffectCall<
  Input,
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = (input: Input) => OperationEffect<OperationId, Status>

export type WorkspacesApiOperations = {
  readonly create: (
    body: OperationRequestBody<"createWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"createWorkspace", 201>>>
  readonly createEffect: (
    body: OperationRequestBody<"createWorkspace">
  ) => ApiOperationEffect<OperationResponse<"createWorkspace", 201>>
  readonly delete: (
    params: OperationPathParams<"deleteWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"deleteWorkspace", 200>>>
  readonly deleteEffect: (
    params: OperationPathParams<"deleteWorkspace">
  ) => ApiOperationEffect<OperationResponse<"deleteWorkspace", 200>>
  readonly get: (
    params: OperationPathParams<"getWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"getWorkspace", 200>>>
  readonly getEffect: (
    params: OperationPathParams<"getWorkspace">
  ) => ApiOperationEffect<OperationResponse<"getWorkspace", 200>>
  readonly list: (
    query?: OperationQuery<"listWorkspaces">
  ) => Promise<ApiClientOperationResult<OperationResponse<"listWorkspaces", 200>>>
  readonly listEffect: (
    query?: OperationQuery<"listWorkspaces">
  ) => ApiOperationEffect<OperationResponse<"listWorkspaces", 200>>
  readonly update: (
    input: OperationPathParams<"updateWorkspace"> & OperationRequestBody<"updateWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"updateWorkspace", 200>>>
  readonly updateEffect: (
    input: OperationPathParams<"updateWorkspace"> & OperationRequestBody<"updateWorkspace">
  ) => ApiOperationEffect<OperationResponse<"updateWorkspace", 200>>
}

export type DocumentsApiOperations = {
  readonly create: (
    body: OperationRequestBody<"createDocument">
  ) => Promise<ApiClientOperationResult<OperationResponse<"createDocument", 201>>>
  readonly createEffect: (
    body: OperationRequestBody<"createDocument">
  ) => ApiOperationEffect<OperationResponse<"createDocument", 201>>
  readonly createTextVersion: (
    input: OperationPathParams<"createTextDocumentVersion"> &
      OperationRequestBody<"createTextDocumentVersion">
  ) => Promise<ApiClientOperationResult<OperationResponse<"createTextDocumentVersion", 201>>>
  readonly createTextVersionEffect: (
    input: OperationPathParams<"createTextDocumentVersion"> &
      OperationRequestBody<"createTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"createTextDocumentVersion", 201>>
  readonly createUploadedTextVersion: (
    input: OperationPathParams<"createUploadedTextDocumentVersion"> &
      OperationRequestBody<"createUploadedTextDocumentVersion">
  ) => Promise<
    ApiClientOperationResult<OperationResponse<"createUploadedTextDocumentVersion", 201>>
  >
  readonly createUploadedTextVersionEffect: (
    input: OperationPathParams<"createUploadedTextDocumentVersion"> &
      OperationRequestBody<"createUploadedTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"createUploadedTextDocumentVersion", 201>>
  readonly finalizeUploadedTextVersion: (
    input: OperationPathParams<"finalizeUploadedTextDocumentVersion"> &
      OperationRequestBody<"finalizeUploadedTextDocumentVersion">
  ) => Promise<
    ApiClientOperationResult<OperationResponse<"finalizeUploadedTextDocumentVersion", 201>>
  >
  readonly finalizeUploadedTextVersionEffect: (
    input: OperationPathParams<"finalizeUploadedTextDocumentVersion"> &
      OperationRequestBody<"finalizeUploadedTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"finalizeUploadedTextDocumentVersion", 201>>
  readonly listChunks: (
    input: OperationPathParams<"listDocumentVersionChunks"> &
      OperationQuery<"listDocumentVersionChunks">
  ) => Promise<ApiClientOperationResult<OperationResponse<"listDocumentVersionChunks", 200>>>
  readonly listChunksEffect: (
    input: OperationPathParams<"listDocumentVersionChunks"> &
      OperationQuery<"listDocumentVersionChunks">
  ) => ApiOperationEffect<OperationResponse<"listDocumentVersionChunks", 200>>
  readonly parseTextVersion: (
    input: OperationPathParams<"parseTextDocumentVersion"> &
      OperationRequestBody<"parseTextDocumentVersion">
  ) => Promise<ApiClientOperationResult<OperationResponse<"parseTextDocumentVersion", 200>>>
  readonly parseTextVersionEffect: (
    input: OperationPathParams<"parseTextDocumentVersion"> &
      OperationRequestBody<"parseTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"parseTextDocumentVersion", 200>>
  readonly parseUploadedTextVersion: (
    input: OperationPathParams<"parseUploadedTextDocumentVersion"> &
      OperationRequestBody<"parseUploadedTextDocumentVersion">
  ) => Promise<ApiClientOperationResult<OperationResponse<"parseUploadedTextDocumentVersion", 200>>>
  readonly parseUploadedTextVersionEffect: (
    input: OperationPathParams<"parseUploadedTextDocumentVersion"> &
      OperationRequestBody<"parseUploadedTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"parseUploadedTextDocumentVersion", 200>>
  readonly reserveTextUpload: (
    input: OperationPathParams<"reserveTextDocumentUpload"> &
      OperationRequestBody<"reserveTextDocumentUpload">
  ) => Promise<ApiClientOperationResult<OperationResponse<"reserveTextDocumentUpload", 201>>>
  readonly reserveTextUploadEffect: (
    input: OperationPathParams<"reserveTextDocumentUpload"> &
      OperationRequestBody<"reserveTextDocumentUpload">
  ) => ApiOperationEffect<OperationResponse<"reserveTextDocumentUpload", 201>>
}

export type EvidenceApiOperations = {
  readonly attachCitation: OperationCall<
    OperationPathParams<"attachEvidenceCitation"> & OperationRequestBody<"attachEvidenceCitation">,
    "attachEvidenceCitation",
    201
  >
  readonly attachCitationEffect: OperationEffectCall<
    OperationPathParams<"attachEvidenceCitation"> & OperationRequestBody<"attachEvidenceCitation">,
    "attachEvidenceCitation",
    201
  >
  readonly createClaim: OperationCall<
    OperationRequestBody<"createEvidenceClaim">,
    "createEvidenceClaim",
    201
  >
  readonly createClaimEffect: OperationEffectCall<
    OperationRequestBody<"createEvidenceClaim">,
    "createEvidenceClaim",
    201
  >
  readonly getClaim: OperationCall<
    OperationPathParams<"getEvidenceClaim"> & OperationQuery<"getEvidenceClaim">,
    "getEvidenceClaim",
    200
  >
  readonly getClaimBundle: OperationCall<
    OperationPathParams<"getEvidenceClaimBundle"> & OperationQuery<"getEvidenceClaimBundle">,
    "getEvidenceClaimBundle",
    200
  >
  readonly getClaimBundleEffect: OperationEffectCall<
    OperationPathParams<"getEvidenceClaimBundle"> & OperationQuery<"getEvidenceClaimBundle">,
    "getEvidenceClaimBundle",
    200
  >
  readonly getClaimEffect: OperationEffectCall<
    OperationPathParams<"getEvidenceClaim"> & OperationQuery<"getEvidenceClaim">,
    "getEvidenceClaim",
    200
  >
  readonly listCitations: OperationCall<
    OperationPathParams<"listEvidenceCitations"> & OperationQuery<"listEvidenceCitations">,
    "listEvidenceCitations",
    200
  >
  readonly listCitationsEffect: OperationEffectCall<
    OperationPathParams<"listEvidenceCitations"> & OperationQuery<"listEvidenceCitations">,
    "listEvidenceCitations",
    200
  >
  readonly listClaims: OperationCall<
    OperationQuery<"listEvidenceClaims">,
    "listEvidenceClaims",
    200
  >
  readonly listClaimsEffect: OperationEffectCall<
    OperationQuery<"listEvidenceClaims">,
    "listEvidenceClaims",
    200
  >
  readonly updateSupportStatus: OperationCall<
    OperationPathParams<"updateEvidenceSupportStatus"> &
      OperationRequestBody<"updateEvidenceSupportStatus">,
    "updateEvidenceSupportStatus",
    200
  >
  readonly updateSupportStatusEffect: OperationEffectCall<
    OperationPathParams<"updateEvidenceSupportStatus"> &
      OperationRequestBody<"updateEvidenceSupportStatus">,
    "updateEvidenceSupportStatus",
    200
  >
}

type ApiOperationRequest = {
  readonly body?: unknown
  readonly method: ApiClientRequestMethod
  readonly path: string
  readonly query?: Record<string, unknown>
}

export function createApiOperationsClient(options: ApiClientOptions): ApiOperationsClient {
  const requestEffect = <T>(request: ApiOperationRequest): ApiOperationEffect<T> =>
    requestApiOperationResultEffect<T>({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      body: request.body,
      fetch: options.fetch,
      method: request.method,
      path: request.path,
      query: toApiClientQuery(request.query),
    })

  const listWorkspacesEffect: WorkspacesApiOperations["listEffect"] = (query = {}) =>
    requestEffect({
      method: "GET",
      path: "/workspaces",
      query,
    })
  const createWorkspaceEffect: WorkspacesApiOperations["createEffect"] = (body) =>
    requestEffect({
      body,
      method: "POST",
      path: "/workspaces",
    })
  const getWorkspaceEffect: WorkspacesApiOperations["getEffect"] = (params) =>
    requestEffect({
      method: "GET",
      path: workspacePath(params.workspaceId),
    })
  const updateWorkspaceEffect: WorkspacesApiOperations["updateEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["workspaceId"]),
      method: "PATCH",
      path: workspacePath(input.workspaceId),
    })
  const deleteWorkspaceEffect: WorkspacesApiOperations["deleteEffect"] = (params) =>
    requestEffect({
      method: "DELETE",
      path: workspacePath(params.workspaceId),
    })

  const createDocumentEffect: DocumentsApiOperations["createEffect"] = (body) =>
    requestEffect({
      body,
      method: "POST",
      path: "/documents",
    })
  const createTextVersionEffect: DocumentsApiOperations["createTextVersionEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["documentId"]),
      method: "POST",
      path: documentTextVersionPath(input.documentId),
    })
  const reserveTextUploadEffect: DocumentsApiOperations["reserveTextUploadEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["documentId"]),
      method: "POST",
      path: documentTextUploadReservePath(input.documentId),
    })
  const createUploadedTextVersionEffect: DocumentsApiOperations["createUploadedTextVersionEffect"] =
    (input) =>
      requestEffect({
        body: withoutKeys(input, ["documentId"]),
        method: "POST",
        path: documentTextUploadPath(input.documentId),
      })
  const finalizeUploadedTextVersionEffect: DocumentsApiOperations["finalizeUploadedTextVersionEffect"] =
    (input) =>
      requestEffect({
        body: withoutKeys(input, ["documentId"]),
        method: "POST",
        path: documentTextUploadFinalizePath(input.documentId),
      })
  const parseTextVersionEffect: DocumentsApiOperations["parseTextVersionEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["documentVersionId"]),
      method: "POST",
      path: textVersionParsePath(input.documentVersionId),
    })
  const parseUploadedTextVersionEffect: DocumentsApiOperations["parseUploadedTextVersionEffect"] = (
    input
  ) =>
    requestEffect({
      body: withoutKeys(input, ["documentVersionId"]),
      method: "POST",
      path: uploadedTextVersionParsePath(input.documentVersionId),
    })
  const listChunksEffect: DocumentsApiOperations["listChunksEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: documentChunksPath(input.documentVersionId),
      query: withoutKeys(input, ["documentVersionId"]),
    })

  const createEvidenceClaimEffect: EvidenceApiOperations["createClaimEffect"] = (body) =>
    requestEffect({
      body,
      method: "POST",
      path: "/evidence/claims",
    })
  const listEvidenceClaimsEffect: EvidenceApiOperations["listClaimsEffect"] = (query) =>
    requestEffect({
      method: "GET",
      path: "/evidence/claims",
      query,
    })
  const getEvidenceClaimEffect: EvidenceApiOperations["getClaimEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: evidenceClaimPath(input.evidenceClaimId),
      query: withoutKeys(input, ["evidenceClaimId"]),
    })
  const getEvidenceClaimBundleEffect: EvidenceApiOperations["getClaimBundleEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/bundle`,
      query: withoutKeys(input, ["evidenceClaimId"]),
    })
  const attachEvidenceCitationEffect: EvidenceApiOperations["attachCitationEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["evidenceClaimId"]),
      method: "POST",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/citations`,
    })
  const listEvidenceCitationsEffect: EvidenceApiOperations["listCitationsEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/citations`,
      query: withoutKeys(input, ["evidenceClaimId"]),
    })
  const updateEvidenceSupportStatusEffect: EvidenceApiOperations["updateSupportStatusEffect"] = (
    input
  ) =>
    requestEffect({
      body: withoutKeys(input, ["evidenceClaimId"]),
      method: "PATCH",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/support-status`,
    })

  return {
    documents: {
      create: (body) => Effect.runPromise(createDocumentEffect(body)),
      createEffect: createDocumentEffect,
      createTextVersion: (input) => Effect.runPromise(createTextVersionEffect(input)),
      createTextVersionEffect,
      createUploadedTextVersion: (input) =>
        Effect.runPromise(createUploadedTextVersionEffect(input)),
      createUploadedTextVersionEffect,
      finalizeUploadedTextVersion: (input) =>
        Effect.runPromise(finalizeUploadedTextVersionEffect(input)),
      finalizeUploadedTextVersionEffect,
      listChunks: (input) => Effect.runPromise(listChunksEffect(input)),
      listChunksEffect,
      parseTextVersion: (input) => Effect.runPromise(parseTextVersionEffect(input)),
      parseTextVersionEffect,
      parseUploadedTextVersion: (input) => Effect.runPromise(parseUploadedTextVersionEffect(input)),
      parseUploadedTextVersionEffect,
      reserveTextUpload: (input) => Effect.runPromise(reserveTextUploadEffect(input)),
      reserveTextUploadEffect,
    },
    evidence: {
      attachCitation: (input) => Effect.runPromise(attachEvidenceCitationEffect(input)),
      attachCitationEffect: attachEvidenceCitationEffect,
      createClaim: (body) => Effect.runPromise(createEvidenceClaimEffect(body)),
      createClaimEffect: createEvidenceClaimEffect,
      getClaim: (input) => Effect.runPromise(getEvidenceClaimEffect(input)),
      getClaimBundle: (input) => Effect.runPromise(getEvidenceClaimBundleEffect(input)),
      getClaimBundleEffect: getEvidenceClaimBundleEffect,
      getClaimEffect: getEvidenceClaimEffect,
      listCitations: (input) => Effect.runPromise(listEvidenceCitationsEffect(input)),
      listCitationsEffect: listEvidenceCitationsEffect,
      listClaims: (query) => Effect.runPromise(listEvidenceClaimsEffect(query)),
      listClaimsEffect: listEvidenceClaimsEffect,
      updateSupportStatus: (input) => Effect.runPromise(updateEvidenceSupportStatusEffect(input)),
      updateSupportStatusEffect: updateEvidenceSupportStatusEffect,
    },
    workspaces: {
      create: (body) => Effect.runPromise(createWorkspaceEffect(body)),
      createEffect: createWorkspaceEffect,
      delete: (params) => Effect.runPromise(deleteWorkspaceEffect(params)),
      deleteEffect: deleteWorkspaceEffect,
      get: (params) => Effect.runPromise(getWorkspaceEffect(params)),
      getEffect: getWorkspaceEffect,
      list: (query) => Effect.runPromise(listWorkspacesEffect(query)),
      listEffect: listWorkspacesEffect,
      update: (input) => Effect.runPromise(updateWorkspaceEffect(input)),
      updateEffect: updateWorkspaceEffect,
    },
  }
}

export function requestApiOperationResult<T>(
  options: ApiClientOptions & ApiOperationRequest
): Promise<ApiClientOperationResult<T>> {
  return Effect.runPromise(requestApiOperationResultEffect(options))
}

export const requestApiOperationResultEffect = Effect.fn("apiClient.operation.requestResult")(
  function* <T>(options: ApiClientOptions & ApiOperationRequest) {
    return yield* Effect.match(
      requestApiClientJsonEffect<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        body: options.body,
        fetch: options.fetch,
        method: options.method,
        path: options.path,
        query: toApiClientQuery(options.query),
      }),
      {
        onFailure: (error): ApiClientOperationResult<T> => {
          const normalized = toApiClientOperationError(error)

          return {
            error: normalized,
            ok: false,
            requestId: normalized.requestId,
            status: normalized.status,
            target: normalized.target,
          }
        },
        onSuccess: (response): ApiClientOperationResult<T> => toApiClientOperationSuccess(response),
      }
    )
  }
)

function toApiClientOperationSuccess<T>(
  response: ApiClientRuntimeJsonResponse<T>
): ApiClientOperationSuccess<T> {
  return {
    data: response.data,
    ok: true,
    requestId: response.requestId,
    status: response.status,
    target: response.target,
  }
}

function toApiClientOperationError(error: ApiClientRuntimeError): ApiClientOperationError {
  switch (error._tag) {
    case "ApiClientRuntimeFetchError":
      return {
        cause: error.cause,
        message: error.message,
        method: error.method,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeInvalidJsonResponseError":
      return {
        body: error.body,
        message: error.message,
        method: error.method,
        requestId: error.requestId,
        status: error.status,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeRequestBodyError":
      return {
        cause: error.cause,
        message: error.message,
        method: error.method,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeResponseReadError":
      return {
        cause: error.cause,
        message: error.message,
        method: error.method,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeResponseStatusError":
      return {
        body: error.body,
        bodyText: error.bodyText,
        message: error.message,
        method: error.method,
        requestId: error.requestId,
        status: error.status,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeUrlError":
      return {
        cause: error.cause,
        message: error.message,
        type: error._tag,
      }
  }
}

function toApiClientQuery(query: Record<string, unknown> | undefined): ApiClientQuery {
  const output: ApiClientQuery = {}

  for (const [key, value] of Object.entries(query ?? {})) {
    if (
      value === undefined ||
      typeof value === "boolean" ||
      typeof value === "number" ||
      typeof value === "string"
    ) {
      output[key] = value
    }
  }

  return output
}

function withoutKeys<const T extends Record<string, unknown>, const K extends keyof T>(
  input: T,
  keys: readonly K[]
): Omit<T, K> {
  const output = {
    ...input,
  }

  for (const key of keys) {
    delete output[key]
  }

  return output
}

function workspacePath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}`
}

function documentTextVersionPath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/text`
}

function documentTextUploadReservePath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text/reserve`
}

function documentTextUploadPath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text`
}

function documentTextUploadFinalizePath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text/finalize`
}

function textVersionParsePath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/parse/text`
}

function uploadedTextVersionParsePath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/parse/uploaded-text`
}

function documentChunksPath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/chunks`
}

function evidenceClaimPath(evidenceClaimId: string): string {
  return `/evidence/claims/${encodeURIComponent(evidenceClaimId)}`
}
